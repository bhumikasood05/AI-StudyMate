"""Small text helpers shared by several services."""
import re

STOPWORDS = set(
    """a an the and or but if then else of to in on at by for with about against between into through during
    before after above below from up down out off over under again further once here there when where why how
    all any both each few more most other some such no nor not only own same so than too very can will just
    should now is are was were be been being have has had having do does did doing this that these those i me
    my we our you your he him his she her it its they them their what which who whom would could also may might
    must shall as""".split()
)

_WORD = re.compile(r"[A-Za-z][A-Za-z\-']+|\d+")
_SENT_SPLIT = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9\"'(])")


def tokenize(text: str) -> list[str]:
    return [w.lower() for w in _WORD.findall(text)]


def content_words(text: str) -> list[str]:
    return [w for w in tokenize(text) if w not in STOPWORDS and len(w) > 2]


def stem(word: str) -> str:
    for suffix in ("ing", "ed", "es", "s", "ly"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 4:
            return word[: -len(suffix)]
    return word


def stemmed_set(text: str) -> set[str]:
    return {stem(w) for w in content_words(text)}


def split_sentences(text: str) -> list[str]:
    flat = re.sub(r"\s*\n\s*", " ", text).strip()
    sentences = [s.strip() for s in _SENT_SPLIT.split(flat) if s.strip()]
    return sentences


def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", text.lower())).strip()


def overlap_ratio(needle: str, haystack: str) -> float:
    """Share of the needle's content words that also appear in the haystack."""
    n = stemmed_set(needle)
    if not n:
        return 0.0
    return len(n & stemmed_set(haystack)) / len(n)


def is_supported(claim: str, source: str, threshold: float = 0.6) -> bool:
    """True if `claim` is (mostly) backed by the words of `source`."""
    if normalize(claim) and normalize(claim) in normalize(source):
        return True
    return overlap_ratio(claim, source) >= threshold
