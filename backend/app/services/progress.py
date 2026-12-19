"""Learning progress: scores, history, weak topics and practice recommendations."""
from sqlalchemy import case, func
from sqlalchemy.orm import Session

from .. import models

WEAK_BELOW = 60.0  # topics under this accuracy (%) are "weak"


def topic_performance(db: Session) -> list[dict]:
    rows = (
        db.query(
            models.AttemptAnswer.topic,
            func.count(models.AttemptAnswer.id),
            func.sum(case((models.AttemptAnswer.is_correct.is_(True), 1), else_=0)),
        )
        .group_by(models.AttemptAnswer.topic)
        .all()
    )
    out = []
    for topic, total, correct in rows:
        correct = int(correct or 0)
        accuracy = round(100 * correct / total, 1) if total else 0.0
        out.append({"topic": topic, "correct": correct, "total": total, "accuracy": accuracy,
                    "status": "weak" if accuracy < WEAK_BELOW else ("strong" if accuracy >= 85 else "improving")})
    return sorted(out, key=lambda r: r["accuracy"])


def get_progress(db: Session) -> dict:
    attempts = db.query(models.QuizAttempt).order_by(models.QuizAttempt.created_at.asc()).all()
    history = [
        {"attempt_id": a.id, "quiz_id": a.quiz_id, "quiz_title": a.quiz.title if a.quiz else "Deleted quiz",
         "score": a.score, "total": a.total, "percentage": a.percentage, "date": a.created_at.isoformat()}
        for a in attempts
    ]
    topics = topic_performance(db)
    weak = [t for t in topics if t["status"] == "weak"]

    mistakes = (
        db.query(models.AttemptAnswer)
        .filter(models.AttemptAnswer.is_correct.is_(False))
        .order_by(models.AttemptAnswer.id.desc())
        .limit(10)
        .all()
    )

    cards = dict(db.query(models.Flashcard.status, func.count(models.Flashcard.id)).group_by(models.Flashcard.status).all())
    flash = {"new": cards.get("new", 0), "learned": cards.get("learned", 0), "revise": cards.get("revise", 0)}
    flash["total"] = sum(flash.values())

    recommendations = []
    for t in weak[:3]:
        recommendations.append(f"Practice \"{t['topic']}\" again: you got {t['correct']} of {t['total']} correct ({t['accuracy']}%).")
    if flash["revise"]:
        recommendations.append(f"Review your {flash['revise']} flashcard(s) marked \"needs revision\".")
    if not attempts:
        recommendations.append("Take your first quiz to start tracking your progress.")
    elif not weak and attempts:
        recommendations.append("Great work! No weak topics right now. Try a new quiz on a different topic to keep growing.")

    percentages = [a.percentage for a in attempts]
    return {
        "quizzes_taken": len(attempts),
        "average_score": round(sum(percentages) / len(percentages), 1) if percentages else 0.0,
        "best_score": max(percentages) if percentages else 0.0,
        "latest_score": percentages[-1] if percentages else None,
        "history": history,
        "topics": topics,
        "weak_topics": weak,
        "recent_mistakes": [
            {"question": m.question, "your_answer": m.user_answer, "correct_answer": m.correct_answer, "topic": m.topic}
            for m in mistakes
        ],
        "flashcards": flash,
        "recommendations": recommendations,
    }


def get_dashboard(db: Session) -> dict:
    progress = get_progress(db)
    documents = db.query(models.Document).count()
    pages = db.query(func.coalesce(func.sum(models.Document.page_count), 0)).scalar()
    recent_docs = db.query(models.Document).order_by(models.Document.uploaded_at.desc()).limit(4).all()
    return {
        "documents": documents,
        "pages": int(pages or 0),
        "quizzes_taken": progress["quizzes_taken"],
        "average_score": progress["average_score"],
        "flashcards": progress["flashcards"],
        "weak_topics": progress["weak_topics"][:3],
        "recommendations": progress["recommendations"][:3],
        "history": progress["history"][-8:],
        "recent_documents": [
            {"id": d.id, "filename": d.filename, "page_count": d.page_count, "uploaded_at": d.uploaded_at.isoformat()}
            for d in recent_docs
        ],
    }
