"""Split page text into overlapping, sentence-aware chunks that keep page numbers."""
import re
from collections import Counter
from dataclasses import dataclass

from .pdf_processor import PageText
from .text_utils import content_words, split_sentences


@dataclass
class ChunkData:
    page_number: int
    text: str
    topic: str


_HEADING = re.compile(r"^(?:chapter|unit|section|topic)?\s*[\d.]*\s*[A-Z][A-Za-z0-9 ,:&'\-]{2,70}$")


_PAGE_MARKER = re.compile(r"^(?:page|slide|p\.)?\s*\d+(?:\s*(?:of|/)\s*\d+)?$", re.IGNORECASE)


def split_heading(text: str) -> tuple[str, str]:
    """Return (topic, body). A heading-like first line becomes the topic and is removed from the body,
    so it is not glued onto the first sentence. Otherwise the topic is the most frequent key words."""
    lines = text.split("\n")
    first = lines[0].strip().rstrip(":") if lines else ""
    if (3 <= len(first) <= 70 and not first.endswith(".") and not _PAGE_MARKER.match(first)
            and _HEADING.match(first) and len(first.split()) <= 8 and len(lines) > 1):
        return (first.title() if first.isupper() else first), "\n".join(lines[1:]).strip()
    words = Counter(content_words(text))
    top = [w for w, _ in words.most_common(2)]
    return (" ".join(top).title() if top else "General"), text


def detect_topic(text: str) -> str:
    return split_heading(text)[0]


def chunk_pages(pages: list[PageText], chunk_size: int = 900, overlap: int = 150) -> list[ChunkData]:
    """Chunks never cross a page boundary, so every chunk has one exact page number."""
    chunks: list[ChunkData] = []
    for page in pages:
        page_topic, body = split_heading(page.text)
        sentences = split_sentences(body)
        current: list[str] = []
        length = 0
        for sentence in sentences:
            # Hard-split very long "sentences" (e.g. tables or code with no punctuation).
            pieces = [sentence[i:i + chunk_size] for i in range(0, len(sentence), chunk_size)] or [sentence]
            for piece in pieces:
                if current and length + len(piece) > chunk_size:
                    chunks.append(_make(page.page_number, current, page_topic))
                    current, length = _carry_overlap(current, overlap)
                current.append(piece)
                length += len(piece) + 1
        if current:
            chunks.append(_make(page.page_number, current, page_topic))
    # Drop chunks that are too tiny to be useful (page numbers, stray words).
    return [c for c in chunks if len(c.text) >= 25]


def _make(page: int, sentences: list[str], topic: str) -> ChunkData:
    text = " ".join(sentences).strip()
    return ChunkData(page_number=page, text=text, topic=topic)


def _carry_overlap(sentences: list[str], overlap: int) -> tuple[list[str], int]:
    kept: list[str] = []
    size = 0
    for sentence in reversed(sentences):
        if size + len(sentence) > overlap:
            break
        kept.insert(0, sentence)
        size += len(sentence) + 1
    return kept, size
