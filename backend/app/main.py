"""AI StudyMate API entry point.  Run with:  uvicorn app.main:app --reload"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings
from .database import init_db
from .routers import chat, documents, progress, study
from .services.embeddings import get_embedder
from .services.generation import get_generator
from .services.llm.base import LLMError

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="AI StudyMate API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(LLMError)
async def llm_error_handler(request: Request, exc: LLMError):
    return JSONResponse(status_code=502, content={"detail": f"The AI provider had a problem: {exc}"})


@app.get("/api/health", tags=["system"])
def health():
    generator = get_generator()
    return {
        "status": "ok",
        "ai_provider": generator.name,
        "demo_mode": generator.name == "mock",
        "embeddings": get_embedder().name,
    }


for r in (documents.router, chat.router, study.router, progress.router):
    app.include_router(r)
