"""Learning companion, quizzes and flashcards."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db
from ..deps import get_gen
from ..schemas import (FlashcardGenerateRequest, FlashcardStatusUpdate, LearnRequest, QuizGenerateRequest,
                       QuizSubmitRequest)
from ..services import study

router = APIRouter(prefix="/api", tags=["study"])


def _guard(call):
    try:
        return call()
    except study.StudyError as exc:
        raise HTTPException(422, str(exc))


# ------------------------------------------------------------------ learning companion
@router.get("/topics")
def topics(document_id: int | None = None, db: Session = Depends(get_db)):
    return study.list_topics(db, document_id)


@router.post("/learn")
def learn(req: LearnRequest, db: Session = Depends(get_db), gen=Depends(get_gen)):
    return study.learn(db, gen, req.mode, req.topic, req.document_id)


# ------------------------------------------------------------------ quizzes
def _quiz_out(quiz: models.Quiz, reveal: bool = False) -> dict:
    return {
        "id": quiz.id, "title": quiz.title, "topic": quiz.topic, "document_id": quiz.document_id,
        "created_at": quiz.created_at.isoformat(), "question_count": len(quiz.questions),
        "attempts": len(quiz.attempts), "best_score": max((a.percentage for a in quiz.attempts), default=None),
        "questions": [
            {"id": q.id, "qtype": q.qtype, "question": q.question, "options": q.options, "topic": q.topic,
             **({"correct_answer": q.correct_answer, "explanation": q.explanation} if reveal else {})}
            for q in quiz.questions
        ],
    }


@router.post("/quizzes/generate", status_code=201)
def generate_quiz(req: QuizGenerateRequest, db: Session = Depends(get_db), gen=Depends(get_gen)):
    quiz = _guard(lambda: study.generate_quiz(db, gen, req.document_id, req.topic, req.mcq_count, req.short_count))
    return _quiz_out(quiz)


@router.get("/quizzes")
def list_quizzes(db: Session = Depends(get_db)):
    quizzes = db.query(models.Quiz).order_by(models.Quiz.created_at.desc()).all()
    return [{k: v for k, v in _quiz_out(q).items() if k != "questions"} for q in quizzes]


@router.get("/quizzes/{quiz_id}")
def get_quiz(quiz_id: int, db: Session = Depends(get_db)):
    quiz = db.get(models.Quiz, quiz_id)
    if not quiz:
        raise HTTPException(404, "Quiz not found.")
    return _quiz_out(quiz)  # correct answers stay hidden until the quiz is submitted


@router.post("/quizzes/{quiz_id}/submit")
def submit_quiz(quiz_id: int, req: QuizSubmitRequest, db: Session = Depends(get_db)):
    return _guard(lambda: study.submit_quiz(db, quiz_id, req.answers))


@router.delete("/quizzes/{quiz_id}", status_code=204)
def delete_quiz(quiz_id: int, db: Session = Depends(get_db)):
    quiz = db.get(models.Quiz, quiz_id)
    if not quiz:
        raise HTTPException(404, "Quiz not found.")
    db.delete(quiz)
    db.commit()


# ------------------------------------------------------------------ flashcards
def _card_out(c: models.Flashcard) -> dict:
    return {"id": c.id, "document_id": c.document_id, "topic": c.topic, "front": c.front, "back": c.back,
            "source_filename": c.source_filename, "source_page": c.source_page, "status": c.status}


@router.post("/flashcards/generate", status_code=201)
def generate_flashcards(req: FlashcardGenerateRequest, db: Session = Depends(get_db), gen=Depends(get_gen)):
    cards = _guard(lambda: study.generate_flashcards(db, gen, req.document_id, req.topic, req.count))
    return [_card_out(c) for c in cards]


@router.get("/flashcards")
def list_flashcards(document_id: int | None = None, status: str | None = None, topic: str | None = None,
                    db: Session = Depends(get_db)):
    q = db.query(models.Flashcard)
    if document_id:
        q = q.filter(models.Flashcard.document_id == document_id)
    if status:
        q = q.filter(models.Flashcard.status == status)
    if topic:
        q = q.filter(models.Flashcard.topic == topic)
    return [_card_out(c) for c in q.order_by(models.Flashcard.id.asc()).all()]


@router.patch("/flashcards/{card_id}")
def update_flashcard(card_id: int, req: FlashcardStatusUpdate, db: Session = Depends(get_db)):
    card = db.get(models.Flashcard, card_id)
    if not card:
        raise HTTPException(404, "Flashcard not found.")
    card.status = req.status
    db.commit()
    return _card_out(card)


@router.delete("/flashcards/{card_id}", status_code=204)
def delete_flashcard(card_id: int, db: Session = Depends(get_db)):
    card = db.get(models.Flashcard, card_id)
    if not card:
        raise HTTPException(404, "Flashcard not found.")
    db.delete(card)
    db.commit()
