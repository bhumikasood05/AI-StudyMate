"""Semantic search over stored chunks, using FAISS (with a NumPy fallback)."""
from dataclasses import dataclass

import numpy as np
from sqlalchemy.orm import Session

from .. import models
from .embeddings import get_embedder

try:
    import faiss  # type: ignore
except Exception:  # pragma: no cover - only when faiss is not installed
    faiss = None


@dataclass
class Retrieved:
    chunk_id: int
    document_id: int
    filename: str
    page_number: int
    topic: str
    text: str
    score: float


def vector_to_bytes(vec: np.ndarray) -> bytes:
    return np.asarray(vec, dtype="float32").tobytes()


def bytes_to_vector(blob: bytes) -> np.ndarray:
    return np.frombuffer(blob, dtype="float32")


def search(db: Session, query: str, k: int = 5, document_ids: list[int] | None = None) -> list[Retrieved]:
    """Return the k most relevant chunks for `query`, best first.

    The index is built from the chunks saved in the database, so search results
    always come from text that really exists in an uploaded document.
    """
    q = db.query(models.Chunk, models.Document.filename).join(models.Document)
    if document_ids:
        q = q.filter(models.Chunk.document_id.in_(document_ids))
    rows = q.all()
    if not rows:
        return []

    embedder = get_embedder()
    dim = embedder.dim
    # Chunks embedded by a different backend (e.g. after switching) are re-embedded on the fly.
    matrix = np.stack(
        [
            bytes_to_vector(chunk.embedding) if len(chunk.embedding) == dim * 4 else embedder.embed([chunk.text])[0]
            for chunk, _ in rows
        ]
    ).astype("float32")
    query_vec = embedder.embed([query]).astype("float32")

    k = min(k, len(rows))
    if faiss is not None:
        index = faiss.IndexFlatIP(dim)  # inner product == cosine similarity for normalised vectors
        index.add(matrix)
        scores, ids = index.search(query_vec, k)
        pairs = [(int(i), float(s)) for i, s in zip(ids[0], scores[0]) if i >= 0]
    else:
        sims = matrix @ query_vec[0]
        order = np.argsort(-sims)[:k]
        pairs = [(int(i), float(sims[i])) for i in order]

    results = []
    for i, score in pairs:
        chunk, filename = rows[i]
        results.append(
            Retrieved(
                chunk_id=chunk.id,
                document_id=chunk.document_id,
                filename=filename,
                page_number=chunk.page_number,
                topic=chunk.topic,
                text=chunk.text,
                score=score,
            )
        )
    return results
