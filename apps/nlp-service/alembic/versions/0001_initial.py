"""initial schema

Revision ID: 0001
Revises:
Create Date: 2026-12-04
"""
from alembic import op

revision = "0001"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
    op.execute("""
    CREATE TABLE documents (
      id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      filename      TEXT NOT NULL,
      s3_key        TEXT NOT NULL,
      status        TEXT NOT NULL DEFAULT 'uploaded'
                    CHECK (status IN ('uploaded', 'processing', 'processed', 'failed')),
      doc_type      TEXT CHECK (doc_type IN ('invoice', 'contract', 'cv', 'other')),
      doc_type_conf REAL,
      page_count    INT,
      full_text     TEXT,
      search_vector TSVECTOR,
      error         TEXT,
      attempts      INT NOT NULL DEFAULT 0,
      created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
      processed_at  TIMESTAMPTZ
    )""")
    op.execute("""
    CREATE TABLE entities (
      id           BIGSERIAL PRIMARY KEY,
      document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      label        TEXT NOT NULL,
      text         TEXT NOT NULL,
      start_char   INT NOT NULL,
      end_char     INT NOT NULL,
      source       TEXT NOT NULL CHECK (source IN ('model', 'rule'))
    )""")
    op.execute("""
    CREATE TABLE extracted_fields (
      id           BIGSERIAL PRIMARY KEY,
      document_id  UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      key          TEXT NOT NULL,
      value        TEXT NOT NULL
    )""")
    op.execute("CREATE INDEX documents_search_idx ON documents USING GIN (search_vector)")
    op.execute("CREATE INDEX documents_created_idx ON documents (created_at DESC)")
    op.execute("CREATE INDEX entities_doc_idx ON entities (document_id)")
    op.execute("CREATE INDEX entities_label_idx ON entities (label, text)")
    op.execute("CREATE INDEX fields_doc_idx ON extracted_fields (document_id)")


def downgrade() -> None:
    op.execute("DROP TABLE extracted_fields")
    op.execute("DROP TABLE entities")
    op.execute("DROP TABLE documents")
