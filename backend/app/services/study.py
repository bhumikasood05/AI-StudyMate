"""Learning companion, quizzes and flashcards, all grounded in uploaded documents."""
from sqlalchemy import func
from sqlalchemy.orm import Session

from .. import models
from ..config import settings
from .generation import NOT_ENOUGH_INFO
from .rag import is_grounded, sources_for
from .text_utils import is_supported, normalize, overlap_ratio, stemmed_set
from .vector_store import Retrieved, search


class StudyError(Exception):
    """A problem the student should be told about (HTTP 4xx)."""


# --------------------------------------------------------------------------- selecting material


def _chunks_as_retrieved(rows) -> list[Retrieved]:
    return [
        Retrieved(c.id, c.document_id, fname, c.page_number, c.topic, c.text, 1.0)
        for c, fname in rows
    ]


def select_material(db: Session, document_id: int | None, topic: str | None, limit: int = 10) -> list[Retrieved]:
    """Pick the passages to study: the best matches for a topic, or an even spread of the document."""
    if topic and topic.strip():
        found = search(db, topic.strip(), k=limit, document_ids=[document_id] if document_id else None)
        return [c for c in found if c.score >= settings.min_relevance * 0.6]

    q = db.query(models.Chunk, models.Document.filename).join(models.Document)
    if document_id:
        q = q.filter(models.Chunk.document_id == document_id)
    rows = q.order_by(models.Chunk.document_id, models.Chunk.chunk_index).all()
    if len(rows) > limit:
        step = len(rows) / limit
        rows = [rows[int(i * step)] for i in range(limit)]
    return _chunks_as_retrieved(rows)


def list_topics(db: Session, document_id: int | None = None) -> list[dict]:
    q = db.query(models.Chunk.topic, func.count(models.Chunk.id)).group_by(models.Chunk.topic)
    if document_id:
        q = q.filter(models.Chunk.document_id == document_id)
    return [{"topic": t, "chunks": n} for t, n in q.order_by(func.count(models.Chunk.id).desc()).all() if t]


# --------------------------------------------------------------------------- learning companion


def learn(db: Session, generator, mode: str, topic: str, document_id: int | None) -> dict:
    chunks = select_material(db, document_id, topic, limit=8)
    if not chunks:
        return {"content": NOT_ENOUGH_INFO, "sources": [], "answerable": False}
    draft = generator.learn(mode, topic, chunks)
    if draft.answerable and not is_grounded(draft.text, chunks, threshold=0.45):
        return {"content": NOT_ENOUGH_INFO, "sources": [], "answerable": False}
    if not draft.answerable:
        return {"content": draft.text, "sources": [], "answerable": False}
    return {"content": draft.text, "sources": sources_for(draft, chunks), "answerable": True}


# --------------------------------------------------------------------------- quizzes


def _valid_question(d, chunks: list[Retrieved]) -> bool:
    if not (0 <= d.chunk_index < len(chunks)) or not d.question or not d.answer:
        return False
    source_text = chunks[d.chunk_index].text
    # 1. The evidence sentence must really come from the cited passage.
    if not d.evidence or not is_supported(d.evidence, source_text, threshold=0.85):
        return False
    # 2. The correct answer must be backed by that passage.
    if not is_supported(d.answer, source_text, threshold=0.6) and not is_supported(d.answer, d.evidence, 0.6):
        return False
    if d.qtype == "mcq":
        opts = [o for o in d.options if o]
        if len(opts) != 4 or len({normalize(o) for o in opts}) != 4:
            return False
        if normalize(d.answer) not in {normalize(o) for o in opts}:
            return False
    return True


def generate_quiz(db: Session, generator, document_id: int | None, topic: str | None, n_mcq: int, n_short: int) -> models.Quiz:
    chunks = select_material(db, document_id, topic, limit=12)
    if not chunks:
        raise StudyError("No matching study material was found. Upload a document or choose a different topic.")

    drafts = generator.quiz(chunks, n_mcq, n_short)
    valid, seen = [], set()
    for d in drafts:
        if d.qtype == "mcq":
            # Use the exact option text as the stored answer.
            for o in d.options:
                if normalize(o) == normalize(d.answer):
                    d.answer = o
        key = normalize(d.question)
        if key in seen or not _valid_question(d, chunks):
            continue
        seen.add(key)
        valid.append(d)
    if not valid:
        raise StudyError("I couldn't create trustworthy questions from this material. Try a larger document or another topic.")

    doc = db.get(models.Document, document_id) if document_id else None
    title = f"{doc.filename if doc else 'All documents'}" + (f" - {topic.strip()}" if topic and topic.strip() else "")
    quiz = models.Quiz(title=f"Quiz: {title}", document_id=document_id, topic=(topic or "").strip() or None)
    for d in valid:
        src = chunks[d.chunk_index]
        quiz.questions.append(models.QuizQuestion(
            qtype=d.qtype, question=d.question, options=d.options, correct_answer=d.answer, explanation=d.explanation,
            topic=src.topic, source_filename=src.filename, source_page=src.page_number, source_excerpt=d.evidence))
    db.add(quiz)
    db.commit()
    db.refresh(quiz)
    return quiz


def grade_answer(question: models.QuizQuestion, user_answer: str) -> bool:
    user_answer = (user_answer or "").strip()
    if not user_answer:
        return False
    if question.qtype == "mcq":
        return normalize(user_answer) == normalize(question.correct_answer)
    # Short answer: the student's answer must contain most of the key words of the correct answer.
    needed = stemmed_set(question.correct_answer)
    if not needed:
        return normalize(user_answer) == normalize(question.correct_answer)
    return len(needed & stemmed_set(user_answer)) / len(needed) >= 0.5


def submit_quiz(db: Session, quiz_id: int, answers: dict[int, str]) -> dict:
    quiz = db.get(models.Quiz, quiz_id)
    if not quiz:
        raise StudyError("Quiz not found.")
    attempt = models.QuizAttempt(quiz_id=quiz.id, score=0, total=len(quiz.questions), percentage=0.0)
    results, score = [], 0
    for q in quiz.questions:
        given = answers.get(q.id, "")
        ok = grade_answer(q, given)
        score += int(ok)
        attempt.answers.append(models.AttemptAnswer(
            question_id=q.id, question=q.question, topic=q.topic, user_answer=given, correct_answer=q.correct_answer, is_correct=ok))
        results.append({
            "question_id": q.id, "question": q.question, "qtype": q.qtype, "topic": q.topic, "your_answer": given,
            "correct_answer": q.correct_answer, "is_correct": ok, "explanation": q.explanation,
            "source": {"filename": q.source_filename, "page": q.source_page, "excerpt": q.source_excerpt},
        })
    attempt.score = score
    attempt.percentage = round(100 * score / attempt.total, 1) if attempt.total else 0.0
    db.add(attempt)
    db.commit()
    db.refresh(attempt)
    return {"attempt_id": attempt.id, "quiz_id": quiz.id, "score": score, "total": attempt.total,
            "percentage": attempt.percentage, "results": results}


# --------------------------------------------------------------------------- flashcards


def generate_flashcards(db: Session, generator, document_id: int | None, topic: str | None, count: int) -> list[models.Flashcard]:
    chunks = select_material(db, document_id, topic, limit=12)
    if not chunks:
        raise StudyError("No matching study material was found. Upload a document or choose a different topic.")
    drafts = generator.flashcards(chunks, count)
    existing = {normalize(row[0]) for row in db.query(models.Flashcard.front).all()}
    created = []
    for d in drafts:
        if not (0 <= d.chunk_index < len(chunks)) or not d.front or not d.back:
            continue
        src = chunks[d.chunk_index]
        if not is_supported(d.evidence, src.text, 0.85) or not (
            is_supported(d.back, src.text, 0.6) or overlap_ratio(d.back, d.evidence) >= 0.6
        ):
            continue
        if normalize(d.front) in existing:
            continue
        existing.add(normalize(d.front))
        card = models.Flashcard(document_id=src.document_id, topic=src.topic, front=d.front, back=d.back,
                                source_filename=src.filename, source_page=src.page_number)
        db.add(card)
        created.append(card)
    if not created:
        raise StudyError("No new flashcards could be created from this material.")
    db.commit()
    for c in created:
        db.refresh(c)
    return created
