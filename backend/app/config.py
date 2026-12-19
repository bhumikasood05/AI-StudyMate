"""Application settings.

All settings can be overridden with environment variables or a `.env` file
(see `.env.example`). API keys are never hard-coded.
"""
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", extra="ignore")

    # --- Storage ---
    database_url: str = f"sqlite:///{BASE_DIR / 'data' / 'studymate.db'}"
    upload_dir: Path = BASE_DIR / "data" / "uploads"
    max_upload_mb: int = 25

    # --- AI provider: "mock" (no key needed), "gemini" or "groq" ---
    ai_provider: str = "mock"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-1.5-flash"
    groq_api_key: str = ""
    groq_model: str = "llama-3.1-8b-instant"

    # --- Embeddings: "auto", "sentence-transformers" or "hashing" ---
    embedding_backend: str = "auto"
    embedding_model: str = "sentence-transformers/all-MiniLM-L6-v2"

    # --- RAG tuning ---
    chunk_size: int = 900          # characters per chunk
    chunk_overlap: int = 150       # characters shared between neighbouring chunks
    top_k: int = 5                 # chunks retrieved per question
    min_relevance: float = 0.12    # below this score we say "not enough information"

    # --- CORS ---
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"


settings = Settings()
settings.upload_dir.mkdir(parents=True, exist_ok=True)
(BASE_DIR / "data").mkdir(parents=True, exist_ok=True)
