from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from .. import models
from ..database import get_db
from ..deps import get_gen
from ..schemas import ChatRequest
from ..services import rag

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("")
def ask_question(req: ChatRequest, db: Session = Depends(get_db), gen=Depends(get_gen)):
    result = rag.ask(db, req.question, gen, req.document_ids)
    db.add(models.ChatMessage(role="user", content=req.question))
    db.add(models.ChatMessage(role="assistant", content=result["answer"], sources=result["sources"], answerable=result["answerable"]))
    db.commit()
    return result


@router.get("/history")
def chat_history(db: Session = Depends(get_db)):
    rows = db.query(models.ChatMessage).order_by(models.ChatMessage.id.asc()).limit(200).all()
    return [
        {"id": m.id, "role": m.role, "content": m.content, "sources": m.sources or [], "answerable": m.answerable,
         "created_at": m.created_at.isoformat()}
        for m in rows
    ]


@router.delete("/history", status_code=204)
def clear_history(db: Session = Depends(get_db)):
    db.query(models.ChatMessage).delete()
    db.commit()
