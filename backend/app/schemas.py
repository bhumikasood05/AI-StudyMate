"""Request and response shapes for the REST API."""
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class DocumentOut(BaseModel):
    id: int
    filename: str
    page_count: int
    chunk_count: int
    word_count: int
    size_bytes: int
    uploaded_at: datetime

    model_config = {"from_attributes": True}


class ChatRequest(BaseModel):
    question: str = Field(min_length=2, max_length=1000)
    document_ids: list[int] | None = None

    @field_validator("question")
    @classmethod
    def not_blank(cls, v: str) -> str:
        if not v.strip():
            raise ValueError("Question cannot be empty.")
        return v


class LearnRequest(BaseModel):
    mode: Literal["explain", "summary", "definitions", "revision", "exam"]
    topic: str = Field(default="", max_length=200)
    document_id: int | None = None


class QuizGenerateRequest(BaseModel):
    document_id: int | None = None
    topic: str | None = Field(default=None, max_length=200)
    mcq_count: int = Field(default=5, ge=0, le=15)
    short_count: int = Field(default=2, ge=0, le=10)

    @field_validator("short_count")
    @classmethod
    def need_questions(cls, v, info):
        if v == 0 and info.data.get("mcq_count", 0) == 0:
            raise ValueError("Ask for at least one question.")
        return v


class QuizSubmitRequest(BaseModel):
    answers: dict[int, str] = {}


class FlashcardGenerateRequest(BaseModel):
    document_id: int | None = None
    topic: str | None = Field(default=None, max_length=200)
    count: int = Field(default=10, ge=1, le=30)


class FlashcardStatusUpdate(BaseModel):
    status: Literal["new", "learned", "revise"]
