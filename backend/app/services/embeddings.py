"""Turn text into vectors.

Two interchangeable backends:

* ``SentenceTransformerEmbedder`` - real semantic embeddings (best quality).
* ``HashingEmbedder`` - lightweight, offline, no download. It hashes words and
  word pairs into a fixed-size vector. It matches on shared vocabulary rather
  than deep meaning, but it works anywhere, so the app and the tests never
  depend on a big model download.

``get_embedder()`` picks one automatically (``EMBEDDING_BACKEND=auto``).
"""
import hashlib
import logging
import math
from functools import lru_cache

import numpy as np

from ..config import settings
from .text_utils import content_words, stem

log = logging.getLogger(__name__)


class HashingEmbedder:
    name = "hashing"
    dim = 768

    def embed(self, texts: list[str]) -> np.ndarray:
        out = np.zeros((len(texts), self.dim), dtype="float32")
        for row, text in enumerate(texts):
            words = [stem(w) for w in content_words(text)]
            features = words + [f"{a}_{b}" for a, b in zip(words, words[1:])]
            counts: dict[str, int] = {}
            for feat in features:
                counts[feat] = counts.get(feat, 0) + 1
            for feat, count in counts.items():
                digest = hashlib.md5(feat.encode()).digest()
                index = int.from_bytes(digest[:4], "little") % self.dim
                sign = 1.0 if digest[4] % 2 == 0 else -1.0
                weight = 1.0 + math.log(count)
                if "_" in feat:
                    weight *= 0.7  # word pairs help, but count a little less than single words
                out[row, index] += sign * weight
            norm = np.linalg.norm(out[row])
            if norm > 0:
                out[row] /= norm
        return out


class SentenceTransformerEmbedder:
    name = "sentence-transformers"

    def __init__(self, model_name: str):
        from sentence_transformers import SentenceTransformer

        self.model = SentenceTransformer(model_name)
        self.dim = self.model.get_sentence_embedding_dimension()

    def embed(self, texts: list[str]) -> np.ndarray:
        vectors = self.model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
        return np.asarray(vectors, dtype="float32")


@lru_cache(maxsize=1)
def get_embedder():
    backend = settings.embedding_backend.lower()
    if backend in ("auto", "sentence-transformers"):
        try:
            embedder = SentenceTransformerEmbedder(settings.embedding_model)
            log.info("Using sentence-transformers embeddings (%s)", settings.embedding_model)
            return embedder
        except Exception as exc:  # not installed, or model could not be downloaded
            if backend == "sentence-transformers":
                raise
            log.warning("sentence-transformers unavailable (%s). Falling back to hashing embeddings.", exc)
    return HashingEmbedder()
