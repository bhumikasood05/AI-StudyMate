"""Document Q&A with retrieval, grounding checks and citations."""
import re

from sqlalchemy.orm import Session

from .. import models
from ..config import settings
from .generation import NOT_ENOUGH_INFO, AnswerDraft
from .text_utils import overlap_ratio
from .vector_store import Retrieved, search

_CITE = re.compile(r"\[\d+(?:\s*,\s*\d+)*\]")


def source_dict(chunk: Retrieved) -> dict:
    return {
        "chunk_id": chunk.chunk_id,
        "document_id": chunk.document_id,
        "filename": chunk.filename,
        "page": chunk.page_number,
        "topic": chunk.topic,
        "excerpt": chunk.text if len(chunk.text) <= 600 else chunk.text[:600].rsplit(" ", 1)[0] + "…",
        "score": round(chunk.score, 3),
    }


def is_grounded(answer_text: str, chunks: list[Retrieved], threshold: float = 0.5) -> bool:
    """Final safety net: most of the answer's content words must exist in the retrieved text."""
    body = _CITE.sub("", answer_text)
    context = " ".join(c.text for c in chunks)
    return overlap_ratio(body, context) >= threshold


def sources_for(draft: AnswerDraft, chunks: list[Retrieved]) -> list[dict]:
    """Only chunks that were really retrieved can ever be cited."""
    cited = [chunks[n - 1] for n in draft.cited if 1 <= n <= len(chunks)]
    if not cited:  # the model forgot to cite: fall back to the best retrieved passages
        cited = chunks[:2]
    return [source_dict(c) for c in cited]


def ask(db: Session, question: str, generator, document_ids: list[int] | None = None) -> dict:
    question = question.strip()
    has_docs = db.query(models.Document.id).first() is not None
    if not has_docs:
        return _result("You haven't uploaded any documents yet. Upload a PDF first, then ask me about it.", [], False)

    retrieved = search(db, question, k=settings.top_k, document_ids=document_ids)
    relevant = [c for c in retrieved if c.score >= settings.min_relevance]
    if not relevant:
        return _result(NOT_ENOUGH_INFO, [], False)

    draft = generator.answer(question, relevant)
    if draft.answerable and not is_grounded(draft.text, relevant):
        draft = AnswerDraft(NOT_ENOUGH_INFO, [], False)
    if not draft.answerable:
        return _result(NOT_ENOUGH_INFO, [], False)
    return _result(draft.text, sources_for(draft, relevant), True)


def _result(answer: str, sources: list[dict], answerable: bool) -> dict:
    return {"answer": answer, "sources": sources, "answerable": answerable}
