import hashlib
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from .. import models
from ..config import settings
from ..database import get_db
from ..schemas import DocumentOut
from ..services import pdf_processor
from ..services.chunker import chunk_pages
from ..services.embeddings import get_embedder
from ..services.vector_store import vector_to_bytes

router = APIRouter(prefix="/api/documents", tags=["documents"])


@router.post("", response_model=DocumentOut, status_code=201)
async def upload_document(file: UploadFile = File(...), db: Session = Depends(get_db)):
    name = Path(file.filename or "").name
    if not name.lower().endswith(".pdf"):
        raise HTTPException(415, "Only PDF files are supported. Please upload a .pdf file.")

    data = await file.read()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"File is too large. The limit is {settings.max_upload_mb} MB.")

    digest = hashlib.sha256(data).hexdigest()
    if data and db.query(models.Document).filter_by(content_hash=digest).first():
        raise HTTPException(409, "You have already uploaded this document.")

    try:
        pages = pdf_processor.extract_pages(data)
        total_pages = pdf_processor.page_total(data)
    except pdf_processor.PDFError as exc:
        raise HTTPException(422, str(exc))

    chunks = chunk_pages(pages, settings.chunk_size, settings.chunk_overlap)
    if not chunks:
        raise HTTPException(422, "The PDF has too little text to study from.")

    vectors = get_embedder().embed([c.text for c in chunks])

    stored = settings.upload_dir / f"{uuid.uuid4().hex}.pdf"
    stored.write_bytes(data)

    doc = models.Document(
        filename=name, stored_path=str(stored), page_count=total_pages, chunk_count=len(chunks),
        word_count=sum(len(p.text.split()) for p in pages), size_bytes=len(data), content_hash=digest,
    )
    for i, (chunk, vec) in enumerate(zip(chunks, vectors)):
        doc.chunks.append(models.Chunk(
            chunk_index=i, page_number=chunk.page_number, topic=chunk.topic, text=chunk.text, embedding=vector_to_bytes(vec)))
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


@router.get("", response_model=list[DocumentOut])
def list_documents(db: Session = Depends(get_db)):
    return db.query(models.Document).order_by(models.Document.uploaded_at.desc()).all()


@router.get("/{doc_id}", response_model=DocumentOut)
def get_document(doc_id: int, db: Session = Depends(get_db)):
    doc = db.get(models.Document, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    return doc


@router.delete("/{doc_id}", status_code=204)
def delete_document(doc_id: int, db: Session = Depends(get_db)):
    doc = db.get(models.Document, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    Path(doc.stored_path).unlink(missing_ok=True)
    db.delete(doc)
    db.commit()
