"""Integration: upload to S3 (LocalStack), call /process, assert rows in Postgres.

Requires `docker compose up -d postgres localstack` and `alembic upgrade head`.
"""
import uuid
from pathlib import Path

import pytest
from sqlalchemy import select, text

from app.config import get_settings
from app.db import engine, session_scope
from app.models import Document, Entity, ExtractedField
from app.storage import s3_client

SAMPLES = Path(__file__).resolve().parents[3] / "samples"


def _services_up() -> bool:
    try:
        with engine.connect() as c:
            c.execute(text("SELECT 1 FROM documents LIMIT 1"))
        s3_client().head_bucket(Bucket=get_settings().s3_bucket)
        return True
    except Exception:
        return False


pytestmark = [pytest.mark.integration,
              pytest.mark.skipif(not _services_up(), reason="Postgres/LocalStack not running")]


@pytest.fixture(scope="module")
def client():
    from fastapi.testclient import TestClient

    from app.main import app
    with TestClient(app) as c:
        yield c


def _create(body: bytes, filename: str) -> uuid.UUID:
    key = f"uploads/test/{uuid.uuid4()}.pdf"
    s3_client().put_object(Bucket=get_settings().s3_bucket, Key=key, Body=body)
    with session_scope() as s:
        doc = Document(filename=filename, s3_key=key)
        s.add(doc)
        s.flush()
        return doc.id


def _headers():
    token = get_settings().internal_api_token
    return {"X-Internal-Token": token} if token else {}


def test_process_invoice(client):
    doc_id = _create((SAMPLES / "invoice_001.pdf").read_bytes(), "invoice_001.pdf")
    r = client.post(f"/process/{doc_id}?wait=true", headers=_headers())
    assert r.status_code == 202, r.text
    assert r.json()["status"] == "processed"

    with session_scope() as s:
        doc = s.get(Document, doc_id)
        assert doc.doc_type == "invoice"
        assert doc.page_count == 1 and doc.full_text
        ents = s.scalars(select(Entity).where(Entity.document_id == doc_id)).all()
        assert {"ORG", "MONEY", "INVOICE_NO"} <= {e.label for e in ents}
        fields = {f.key for f in s.scalars(select(ExtractedField).where(ExtractedField.document_id == doc_id))}
        assert {"invoice_number", "total", "due_date"} <= fields
        hit = s.execute(text("SELECT count(*) FROM documents WHERE id = :id AND "
                             "search_vector @@ plainto_tsquery('english', 'invoice')"), {"id": doc_id}).scalar()
        assert hit == 1

    # Re-processing replaces results instead of duplicating them
    client.post(f"/process/{doc_id}?wait=true", headers=_headers())
    with session_scope() as s:
        n = s.execute(text("SELECT count(*) FROM entities WHERE document_id = :id"), {"id": doc_id}).scalar()
        assert n == len(ents)


def test_non_pdf_marks_failed(client):
    doc_id = _create(b"definitely not a pdf", "fake.pdf")
    r = client.post(f"/process/{doc_id}?wait=true", headers=_headers())
    assert r.json()["status"] == "failed"
    assert "not a valid PDF" in r.json()["error"]


def test_unknown_document_404(client):
    assert client.post(f"/process/{uuid.uuid4()}", headers=_headers()).status_code == 404


def test_wrong_token_401(client):
    if not get_settings().internal_api_token:
        pytest.skip("no token configured")
    assert client.post(f"/process/{uuid.uuid4()}", headers={"X-Internal-Token": "nope"}).status_code == 401
