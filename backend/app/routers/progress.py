from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from ..database import get_db
from ..services import progress

router = APIRouter(prefix="/api", tags=["progress"])


@router.get("/progress")
def learning_progress(db: Session = Depends(get_db)):
    return progress.get_progress(db)


@router.get("/dashboard")
def dashboard(db: Session = Depends(get_db)):
    return progress.get_dashboard(db)
