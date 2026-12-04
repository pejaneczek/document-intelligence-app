import logging
import tempfile
import uuid
from pathlib import Path

from fastapi import APIRouter, BackgroundTasks, Depends, Header, HTTPException
from sqlalchemy import delete, func, text, update

from app.config import get_settings
from app.db import session_scope
from app.models import Document, Entity, ExtractedField
from app.pipeline.process import process_document
from app.storage import download

log = logging.getLogger(__name__)
router = APIRouter()


def require_token(x_internal_token: str | None = Header(default=None)) -> None:
    expected = get_settings().internal_api_token
    if expected and x_internal_token != expected:
        raise HTTPException(status_code=401, detail="Invalid internal token")


def run_processing(document_id: uuid.UUID) -> None:
    with session_scope() as s:
        doc = s.get(Document, document_id)
        if doc is None:
            return
        s3_key = doc.s3_key

    try:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "doc.pdf"
            download(s3_key, path)
            result = process_document(path)
    except Exception as e:
        log.exception("processing failed for %s", document_id)
        with session_scope() as s:
            s.execute(update(Document).where(Document.id == document_id)
                      .values(status="failed", error=str(e)[:1000], processed_at=func.now()))
        return

    with session_scope() as s:
        # Idempotent: clear results from an earlier attempt
        s.execute(delete(Entity).where(Entity.document_id == document_id))
        s.execute(delete(ExtractedField).where(ExtractedField.document_id == document_id))
        s.add_all(Entity(document_id=document_id, label=e["label"], text=e["text"],
                         start_char=e["start"], end_char=e["end"], source=e["source"])
                  for e in result["entities"])
        s.add_all(ExtractedField(document_id=document_id, key=k, value=v)
                  for k, v in result["fields"].items())
        s.execute(update(Document).where(Document.id == document_id).values(
            status="processed", error=None, doc_type=result["doc_type"],
            doc_type_conf=result["confidence"], page_count=result["pages"],
            full_text=result["text"], processed_at=func.now(),
            search_vector=text(
                "setweight(to_tsvector('english', coalesce(filename, '')), 'A') || "
                "setweight(to_tsvector('english', :tsv_text), 'B')"
            ).bindparams(tsv_text=result["text"]),
        ))


@router.post("/process/{document_id}", status_code=202, dependencies=[Depends(require_token)])
def process(document_id: uuid.UUID, background: BackgroundTasks, wait: bool = False) -> dict:
    """Start processing. `wait=true` runs synchronously (used by tests and scripts)."""
    with session_scope() as s:
        doc = s.get(Document, document_id, with_for_update=True)
        if doc is None:
            raise HTTPException(status_code=404, detail="Document not found")
        if doc.status == "processing":
            raise HTTPException(status_code=409, detail="Document is already being processed")
        doc.status = "processing"
        doc.error = None
        doc.attempts += 1

    if wait:
        run_processing(document_id)
        with session_scope() as s:
            doc = s.get(Document, document_id)
            return {"id": str(document_id), "status": doc.status, "error": doc.error}

    background.add_task(run_processing, document_id)
    return {"id": str(document_id), "status": "processing"}
