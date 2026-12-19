"""Content generation: answers, study notes, quiz questions and flashcards.

Two interchangeable generators share one interface:

* ``MockGenerator`` - works offline with no API key. It builds everything
  directly from sentences in the retrieved text ("extractive"), so it cannot
  make anything up. Great for demos and tests.
* ``LLMGenerator`` - sends the retrieved text to Gemini/Groq with strict
  "use only this context" instructions, then every result is validated against
  the source text by ``grounding`` checks before it is shown to the student.
"""
import hashlib
import json
import random
import re
from dataclasses import dataclass, field

from ..config import settings
from .llm.base import LLMError, LLMProvider
from .text_utils import content_words, overlap_ratio, split_sentences, stem, stemmed_set
from .vector_store import Retrieved

# --------------------------------------------------------------------------- types


@dataclass
class AnswerDraft:
    text: str
    cited: list[int] = field(default_factory=list)  # 1-based indexes into the context list
    answerable: bool = True


@dataclass
class QuestionDraft:
    qtype: str  # "mcq" | "short"
    question: str
    answer: str
    options: list[str]
    explanation: str
    chunk_index: int  # 0-based index into the context list
    evidence: str  # sentence copied from the source that supports the answer


@dataclass
class CardDraft:
    front: str
    back: str
    chunk_index: int
    evidence: str


NOT_ENOUGH_INFO = (
    "I couldn't find enough information about that in your uploaded material, so I won't guess. "
    "Try rephrasing the question, or upload a document that covers this topic."
)

# --------------------------------------------------------------------------- shared helpers

_DEFINITION = re.compile(
    r"^(?P<term>[A-Z][A-Za-z0-9\-' ]{2,50}?)\s+(?:is|are|refers to|is defined as|means|is known as|can be defined as)\s+(?P<rest>.{15,})$"
)
_EXAMPLE_MARKERS = ("for example", "for instance", "e.g.", "such as", "consider ")
_EXAM_MARKERS = ("important", "key", "must", "always", "never", "essential", "significant", "main", "primary", "law", "rule", "formula")


_ARTICLES = ("the ", "a ", "an ")
_NOT_NOUN_ENDINGS = ("ed", "ing", "ly", "ward", "wards", "ful", "ous", "ive", "able", "ible", "ize", "ise", "ate")


def _definition(sentence: str) -> tuple[str, str] | None:
    m = _DEFINITION.match(sentence.strip())
    if not m:
        return None
    term = m.group("term").strip()
    for article in _ARTICLES:  # "A gene is..." -> term "gene"
        if term.lower().startswith(article):
            term = term[len(article):].strip()
    if not term or len(term.split()) > 4 or term.lower().split()[0] in (
            "it", "this", "that", "there", "these", "those", "he", "she", "they", "we", "you", "which", "who"):
        return None
    rest = m.group("rest").strip().rstrip(".")
    first_word = rest.split()[0].lower()
    # "X is stored in..." / "X is released as..." are passive sentences, not definitions.
    if first_word.endswith("ed") or first_word in ("not", "also", "often", "usually", "found"):
        return None
    return term, rest


def _all_sentences(chunks: list[Retrieved]) -> list[tuple[int, str]]:
    out = []
    for ci, chunk in enumerate(chunks):
        for s in split_sentences(chunk.text):
            if 35 <= len(s) <= 260:
                out.append((ci, s))
    return out


def _rank_sentences(query: str, chunks: list[Retrieved]) -> list[tuple[float, int, str]]:
    q = stemmed_set(query)
    if not q:
        return []
    scored = []
    for ci, chunk in enumerate(chunks):
        for s in split_sentences(chunk.text):
            if len(s) < 25:
                continue
            ratio = len(q & stemmed_set(s)) / len(q)
            if ratio > 0:
                scored.append((ratio + 0.05 * chunk.score, ci, s))
    scored.sort(key=lambda t: -t[0])
    return scored


def _rng(seed_text: str) -> random.Random:
    return random.Random(int(hashlib.md5(seed_text.encode()).hexdigest()[:8], 16))


def _blank(sentence: str, word: str) -> str:
    return re.sub(rf"\b{re.escape(word)}\b", "_____", sentence, count=1, flags=re.IGNORECASE)


# --------------------------------------------------------------------------- mock generator


class MockGenerator:
    """Offline, extractive generator. Every word it outputs comes from your documents."""

    name = "mock"

    # ---- Q&A
    def answer(self, question: str, chunks: list[Retrieved]) -> AnswerDraft:
        ranked = _rank_sentences(question, chunks)
        q_words = stemmed_set(question)
        needed = 0.5 if len(q_words) <= 2 else 0.34
        good = [r for r in ranked if r[0] >= needed][:3]
        if not good:
            return AnswerDraft(NOT_ENOUGH_INFO, [], answerable=False)
        ordered = sorted(good, key=lambda r: (r[1], chunks[r[1]].text.find(r[2])))
        parts, cited = [], []
        for _, ci, sentence in ordered:
            parts.append(f"{sentence} [{ci + 1}]")
            if ci + 1 not in cited:
                cited.append(ci + 1)
        intro = "Based on your uploaded material:\n\n"
        return AnswerDraft(intro + " ".join(parts), cited, True)

    # ---- Learning companion
    def learn(self, mode: str, topic: str, chunks: list[Retrieved]) -> AnswerDraft:
        ranked = _rank_sentences(topic, chunks) if topic else []
        pool = [(ci, s) for _, ci, s in ranked] or _all_sentences(chunks)
        if not pool:
            return AnswerDraft(NOT_ENOUGH_INFO, [], False)
        cited: list[int] = []

        def tag(ci: int) -> str:
            if ci + 1 not in cited:
                cited.append(ci + 1)
            return f"[{ci + 1}]"

        label = topic or "this material"
        if mode == "explain":
            lead = pool[:3]
            examples = [(ci, s) for ci, s in _all_sentences(chunks) if any(m in s.lower() for m in _EXAMPLE_MARKERS)][:2]
            md = f"### Simple explanation of {label}\n\n" + " ".join(f"{s} {tag(ci)}" for ci, s in lead)
            if examples:
                md += "\n\n**Examples from your material**\n" + "\n".join(f"- {s} {tag(ci)}" for ci, s in examples)
            else:
                md += "\n\n*Your material does not give a worked example for this topic.*"
        elif mode == "summary":
            ordered = sorted(pool[:6], key=lambda t: (t[0], chunks[t[0]].text.find(t[1])))
            md = f"### Summary: {label}\n\n" + "\n".join(f"- {s} {tag(ci)}" for ci, s in ordered)
        elif mode == "definitions":
            defs = []
            for ci, s in _all_sentences(chunks):
                d = _definition(s)
                if d and (not topic or overlap_ratio(topic, s) > 0 or len(chunks) <= 3):
                    defs.append((ci, d))
            if not defs:
                return AnswerDraft("No clear definitions were found in the relevant part of your material.", [], False)
            md = f"### Key definitions: {label}\n\n" + "\n".join(f"- **{t}**: {r}. {tag(ci)}" for ci, (t, r) in defs[:8])
        elif mode == "revision":
            md = f"### Quick revision notes: {label}\n\n" + "\n".join(f"- {_shorten(s, 140)} {tag(ci)}" for ci, s in pool[:7])
        elif mode == "exam":
            marked = [(ci, s) for ci, s in pool if any(m in s.lower() for m in _EXAM_MARKERS) or _definition(s) or re.search(r"\d", s)]
            picks = (marked or pool)[:6]
            md = f"### Important exam points: {label}\n\n" + "\n".join(f"{i}. {s} {tag(ci)}" for i, (ci, s) in enumerate(picks, 1))
        else:
            return AnswerDraft("Unknown learning mode.", [], False)
        return AnswerDraft(md, cited, True)

    # ---- Quiz
    def quiz(self, chunks: list[Retrieved], n_mcq: int, n_short: int) -> list[QuestionDraft]:
        sentences = _all_sentences(chunks)
        if not sentences:
            return []
        rng = _rng("".join(c.text[:40] for c in chunks))
        rng.shuffle(sentences)
        terms = self._term_pool(chunks)
        defined_terms: list[str] = []
        for _, sent in sentences:
            dd = _definition(sent)
            if dd and dd[0] not in defined_terms:
                defined_terms.append(dd[0])
        drafts: list[QuestionDraft] = []
        used: set[str] = set()

        def citation(ci: int, s: str) -> str:
            return f"According to {chunks[ci].filename}, page {chunks[ci].page_number}: \"{s}\""

        # Definition sentences make the best questions, so try those first.
        defs = [(ci, s, _definition(s)) for ci, s in sentences if _definition(s)]
        others = [(ci, s) for ci, s in sentences if not _definition(s)]

        mcq_made = 0
        for ci, s, d in defs:
            if mcq_made >= n_mcq:
                break
            term, rest = d  # type: ignore[misc]
            # Best distractors are the document's OTHER defined terms (same kind of thing as the answer).
            distract = [t for t in defined_terms if stem(t.lower()) != stem(term.lower())]
            if len(distract) < 3:
                distract += [t for t in terms if t not in distract and stem(t.lower()) != stem(term.lower())]
            if len(distract) < 3:
                continue
            options = rng.sample(distract, 3) + [term]
            rng.shuffle(options)
            drafts.append(QuestionDraft("mcq", f"Which term is described by this statement: \"{_shorten(rest, 170)}\"?",
                                        term, options, citation(ci, s), ci, s))
            used.add(s)
            mcq_made += 1

        for ci, s in others:
            if mcq_made >= n_mcq:
                break
            if s in used:
                continue
            target = self._pick_blank_word(s, chunks)
            if not target:
                continue
            distract = self._distractors(target, terms, rng)
            if len(distract) < 3:
                continue
            options = distract[:3] + [target]
            rng.shuffle(options)
            drafts.append(QuestionDraft("mcq", f"Fill in the blank: {_blank(s, target)}", target, options,
                                        citation(ci, s), ci, s))
            used.add(s)
            mcq_made += 1

        short_made = 0
        for ci, s, d in defs:
            if short_made >= n_short:
                break
            if s in used:
                continue
            term, rest = d  # type: ignore[misc]
            drafts.append(QuestionDraft("short", f"What is {term}? Answer in one or two sentences.", rest, [],
                                        citation(ci, s), ci, s))
            used.add(s)
            short_made += 1
        for ci, s in others:
            if short_made >= n_short:
                break
            if s in used:
                continue
            target = self._pick_blank_word(s, chunks)
            if not target:
                continue
            drafts.append(QuestionDraft("short", f"Complete the statement with the missing key term: {_blank(s, target)}",
                                        target, [], citation(ci, s), ci, s))
            used.add(s)
            short_made += 1
        return drafts

    # ---- Flashcards
    def flashcards(self, chunks: list[Retrieved], n: int) -> list[CardDraft]:
        sentences = _all_sentences(chunks)
        cards: list[CardDraft] = []
        seen: set[str] = set()
        for ci, s in sentences:
            d = _definition(s)
            if d and d[0].lower() not in seen:
                seen.add(d[0].lower())
                cards.append(CardDraft(f"What is {d[0]}?", d[1] + ".", ci, s))
        for ci, s in sentences:
            if len(cards) >= n:
                break
            if s in {c.evidence for c in cards}:
                continue
            target = self._pick_blank_word(s, chunks)
            if target:
                cards.append(CardDraft(f"Fill in the blank: {_blank(s, target)}", f"{target}", ci, s))
        return cards[:n]

    # ---- helpers
    @staticmethod
    def _term_pool(chunks: list[Retrieved]) -> list[str]:
        pool: list[str] = []
        for _, s in _all_sentences(chunks):
            d = _definition(s)
            if d and d[0] not in pool:
                pool.append(d[0])
        freq: dict[str, int] = {}
        for c in chunks:
            for w in content_words(c.text):
                if w.isalpha() and len(w) >= 6 and not w.endswith(_NOT_NOUN_ENDINGS):
                    freq[w] = freq.get(w, 0) + 1
        common = sorted(freq, key=lambda w: -freq[w])[:60]
        for w in common:
            if all(stem(w) != stem(p.lower()) for p in pool):
                pool.append(w)
        return pool

    @staticmethod
    def _pick_blank_word(sentence: str, chunks: list[Retrieved]) -> str | None:
        freq: dict[str, int] = {}
        for c in chunks:
            for w in content_words(c.text):
                freq[w] = freq.get(w, 0) + 1
        words = sentence.split()
        candidates = []
        for pos, raw in enumerate(words):
            w = re.sub(r"[^A-Za-z\-]", "", raw)
            if pos == 0 or len(w) < 5 or w.lower() not in freq:
                continue
            candidates.append((len(w) + freq[w.lower()], w))
        if not candidates:
            return None
        candidates.sort(reverse=True)
        return candidates[0][1]

    @staticmethod
    def _distractors(target: str, terms: list[str], rng: random.Random) -> list[str]:
        pool = [t for t in terms if stem(t.lower()) != stem(target.lower()) and " " not in t]
        pool.sort(key=lambda t: abs(len(t) - len(target)))
        close = pool[:12]
        rng.shuffle(close)
        match_case = (lambda t: t.capitalize()) if target[:1].isupper() else (lambda t: t.lower())
        return [match_case(t) for t in close]


def _shorten(text: str, limit: int) -> str:
    text = text.strip()
    return text if len(text) <= limit else text[: limit - 1].rsplit(" ", 1)[0] + "…"


# --------------------------------------------------------------------------- LLM generator

SYSTEM_RULES = (
    "You are AI StudyMate, a careful study assistant. You may ONLY use facts from the numbered CONTEXT passages. "
    "Never use outside knowledge. If the context does not contain the answer, say exactly: NOT_ENOUGH_INFO. "
    "Cite the passages you used with their numbers in square brackets, like [1] or [2]."
)


def _numbered(chunks: list[Retrieved]) -> str:
    return "\n\n".join(f"[{i + 1}] (file: {c.filename}, page {c.page_number})\n{c.text}" for i, c in enumerate(chunks))


def _parse_json(raw: str):
    raw = raw.strip()
    raw = re.sub(r"^```(?:json)?|```$", "", raw, flags=re.MULTILINE).strip()
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        start, end = raw.find("["), raw.rfind("]")
        if start != -1 and end > start:
            return json.loads(raw[start:end + 1])
        start, end = raw.find("{"), raw.rfind("}")
        if start != -1 and end > start:
            return json.loads(raw[start:end + 1])
        raise


class LLMGenerator:
    def __init__(self, provider: LLMProvider):
        self.provider = provider
        self.name = provider.name

    def answer(self, question: str, chunks: list[Retrieved]) -> AnswerDraft:
        prompt = f"CONTEXT:\n{_numbered(chunks)}\n\nQUESTION: {question}\n\nAnswer clearly using only the context, with [n] citations."
        text = self.provider.complete(SYSTEM_RULES, prompt).strip()
        if "NOT_ENOUGH_INFO" in text:
            return AnswerDraft(NOT_ENOUGH_INFO, [], False)
        return AnswerDraft(text, _cited_numbers(text, len(chunks)), True)

    _MODE_TASKS = {
        "explain": "Explain the topic in very simple language for a beginner student, then give one or two examples that appear in the context.",
        "summary": "Write a concise bullet-point summary of the topic.",
        "definitions": "List the key terms and their definitions as bullet points: - **Term**: definition.",
        "revision": "Write short quick-revision notes as bullet points a student can read the night before an exam.",
        "exam": "List the most important exam points as a numbered list.",
    }

    def learn(self, mode: str, topic: str, chunks: list[Retrieved]) -> AnswerDraft:
        task = self._MODE_TASKS.get(mode)
        if not task:
            return AnswerDraft("Unknown learning mode.", [], False)
        prompt = (f"CONTEXT:\n{_numbered(chunks)}\n\nTOPIC: {topic or 'the whole material'}\n\nTASK: {task} "
                  "Use markdown, only facts from the context, and [n] citations after each point.")
        text = self.provider.complete(SYSTEM_RULES, prompt).strip()
        if "NOT_ENOUGH_INFO" in text:
            return AnswerDraft(NOT_ENOUGH_INFO, [], False)
        return AnswerDraft(text, _cited_numbers(text, len(chunks)), True)

    def quiz(self, chunks: list[Retrieved], n_mcq: int, n_short: int) -> list[QuestionDraft]:
        prompt = (
            f"CONTEXT:\n{_numbered(chunks)}\n\nCreate {n_mcq} multiple-choice questions (exactly 4 options each) and "
            f"{n_short} short-answer questions. Every question must be answerable from the context alone. Return ONLY a JSON "
            'array. Each item: {"type": "mcq" or "short", "question": str, "options": [str] (empty for short), '
            '"answer": str (for mcq it must equal one option exactly), "explanation": str, '
            '"source": int (the [n] passage number), "evidence": str (a sentence copied word-for-word from that passage)}.'
        )
        items = _parse_json(self.provider.complete(SYSTEM_RULES, prompt, json_mode=True))
        if isinstance(items, dict):
            items = items.get("questions", [])
        drafts = []
        for it in items:
            try:
                ci = int(it["source"]) - 1
                drafts.append(QuestionDraft(
                    "mcq" if it.get("type") == "mcq" else "short", str(it["question"]).strip(), str(it["answer"]).strip(),
                    [str(o).strip() for o in it.get("options", [])], str(it.get("explanation", "")).strip(), ci,
                    str(it.get("evidence", "")).strip()))
            except (KeyError, ValueError, TypeError):
                continue
        return drafts

    def flashcards(self, chunks: list[Retrieved], n: int) -> list[CardDraft]:
        prompt = (
            f"CONTEXT:\n{_numbered(chunks)}\n\nCreate {n} flashcards for revision. Return ONLY a JSON array of "
            '{"front": str, "back": str, "source": int, "evidence": str (sentence copied word-for-word from that passage)}.'
        )
        items = _parse_json(self.provider.complete(SYSTEM_RULES, prompt, json_mode=True))
        if isinstance(items, dict):
            items = items.get("flashcards", [])
        cards = []
        for it in items:
            try:
                cards.append(CardDraft(str(it["front"]).strip(), str(it["back"]).strip(), int(it["source"]) - 1,
                                       str(it.get("evidence", "")).strip()))
            except (KeyError, ValueError, TypeError):
                continue
        return cards


def _cited_numbers(text: str, limit: int) -> list[int]:
    found = []
    for m in re.finditer(r"\[(\d+)(?:\s*,\s*(\d+))*\]", text):
        for num in re.findall(r"\d+", m.group(0)):
            n = int(num)
            if 1 <= n <= limit and n not in found:
                found.append(n)
    return found


# --------------------------------------------------------------------------- factory


def get_generator(provider_name: str | None = None):
    """Pick the generator from settings. Falls back to mock mode if no key is set."""
    from .llm.providers import GeminiProvider, GroqProvider

    name = (provider_name or settings.ai_provider).lower()
    try:
        if name == "gemini":
            return LLMGenerator(GeminiProvider(settings.gemini_api_key, settings.gemini_model))
        if name == "groq":
            return LLMGenerator(GroqProvider(settings.groq_api_key, settings.groq_model))
    except LLMError:
        pass  # missing key -> demo mode
    return MockGenerator()
