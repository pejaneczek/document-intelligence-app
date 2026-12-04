import "server-only";
import { pool } from "./db";
import {
  SNIPPET_START,
  SNIPPET_STOP,
  type DocumentDetail,
  type DocumentList,
  type DocumentListItem,
  type Entity,
  type ListFilters,
} from "./types";

const HEADLINE_OPTS = `StartSel=${SNIPPET_START},StopSel=${SNIPPET_STOP},MaxFragments=2,MaxWords=20,MinWords=8,FragmentDelimiter=" … "`;

const ENTITY_COUNTS = `COALESCE((
  SELECT jsonb_object_agg(label, n)
  FROM (SELECT label, count(*)::int AS n FROM entities e WHERE e.document_id = d.id GROUP BY label) x
), '{}'::jsonb) AS entity_counts`;

type Row = DocumentListItem & { total?: string };

function toItem(r: Row): DocumentListItem {
  const rest: Partial<Row> = { ...r };
  delete rest.total;
  return {
    ...(rest as DocumentListItem),
    created_at: new Date(r.created_at).toISOString(),
    processed_at: r.processed_at ? new Date(r.processed_at).toISOString() : null,
  };
}

export async function listDocuments(f: ListFilters): Promise<DocumentList> {
  const q = f.q?.trim() || null;
  // websearch_to_tsquery supports "quoted phrases", OR and -exclusions, and never throws on user input.
  // Unprocessed documents have no search vector yet, so the filename is also matched with ILIKE.
  const { rows } = await pool().query<Row>(
    `WITH q AS (SELECT CASE WHEN $1::text IS NULL THEN NULL ELSE websearch_to_tsquery('english', $1) END AS tsq)
     SELECT d.id, d.filename, d.status, d.doc_type, d.doc_type_conf, d.page_count, d.error,
            d.created_at, d.processed_at, ${ENTITY_COUNTS},
            CASE WHEN q.tsq IS NULL OR d.full_text IS NULL THEN NULL
                 ELSE ts_headline('english', d.full_text, q.tsq, $6) END AS snippet,
            count(*) OVER () AS total
     FROM documents d, q
     WHERE ($2::text IS NULL OR d.doc_type = $2)
       AND ($3::text IS NULL OR d.status = $3)
       AND (q.tsq IS NULL OR d.search_vector @@ q.tsq OR d.filename ILIKE '%' || $1 || '%')
     ORDER BY CASE WHEN q.tsq IS NULL THEN 0 ELSE ts_rank(d.search_vector, q.tsq) END DESC,
              d.created_at DESC
     LIMIT $4 OFFSET $5`,
    [q, f.type ?? null, f.status ?? null, f.pageSize, (f.page - 1) * f.pageSize, HEADLINE_OPTS],
  );
  return {
    items: rows.map(toItem),
    total: rows.length ? Number(rows[0].total) : 0,
    page: f.page,
    pageSize: f.pageSize,
  };
}

export async function getDocument(id: string): Promise<DocumentDetail | null> {
  const db = pool();
  const [doc, ents, fields] = await Promise.all([
    db.query(
      `SELECT d.id, d.filename, d.status, d.doc_type, d.doc_type_conf, d.page_count, d.error,
              d.created_at, d.processed_at, d.full_text, d.attempts, ${ENTITY_COUNTS}
       FROM documents d WHERE d.id = $1`,
      [id],
    ),
    db.query<Entity>(
      `SELECT id::int, label, text, start_char, end_char, source
       FROM entities WHERE document_id = $1 ORDER BY start_char`,
      [id],
    ),
    db.query<{ key: string; value: string }>(
      `SELECT key, value FROM extracted_fields WHERE document_id = $1 ORDER BY id`,
      [id],
    ),
  ]);
  if (!doc.rows[0]) return null;
  const base: Partial<DocumentListItem> = toItem({ ...doc.rows[0], snippet: null });
  delete base.snippet;
  return {
    ...(base as Omit<DocumentListItem, "snippet">),
    full_text: doc.rows[0].full_text,
    attempts: doc.rows[0].attempts,
    entities: ents.rows,
    fields: Object.fromEntries(fields.rows.map((r) => [r.key, r.value])),
  };
}

export async function getS3Key(id: string): Promise<{ s3_key: string; filename: string; status: string } | null> {
  const { rows } = await pool().query(`SELECT s3_key, filename, status FROM documents WHERE id = $1`, [id]);
  return rows[0] ?? null;
}

export async function createDocument(id: string, filename: string, s3Key: string): Promise<void> {
  await pool().query(`INSERT INTO documents (id, filename, s3_key) VALUES ($1, $2, $3)`, [id, filename, s3Key]);
}

export async function markFailed(id: string, error: string): Promise<void> {
  await pool().query(
    `UPDATE documents SET status = 'failed', error = $2, processed_at = now() WHERE id = $1`,
    [id, error],
  );
}

export async function deleteDocument(id: string): Promise<void> {
  await pool().query(`DELETE FROM documents WHERE id = $1`, [id]);
}

/** Flat rows for CSV/JSON export, honouring the same filters (no pagination cap beyond 5000). */
export async function exportDocuments(f: Omit<ListFilters, "page" | "pageSize">) {
  const list = await listDocuments({ ...f, page: 1, pageSize: 5000 });
  if (!list.items.length) return [];
  const ids = list.items.map((d) => d.id);
  const { rows } = await pool().query<{ document_id: string; key: string; value: string }>(
    `SELECT document_id, key, value FROM extracted_fields WHERE document_id = ANY($1::uuid[])`,
    [ids],
  );
  const { rows: ents } = await pool().query<{ document_id: string; label: string; texts: string[] }>(
    `SELECT document_id, label, array_agg(DISTINCT text) AS texts
     FROM entities WHERE document_id = ANY($1::uuid[]) GROUP BY document_id, label`,
    [ids],
  );
  return list.items.map((d) => ({
    id: d.id,
    filename: d.filename,
    status: d.status,
    doc_type: d.doc_type,
    doc_type_conf: d.doc_type_conf,
    page_count: d.page_count,
    created_at: d.created_at,
    fields: Object.fromEntries(rows.filter((r) => r.document_id === d.id).map((r) => [r.key, r.value])),
    entities: Object.fromEntries(ents.filter((r) => r.document_id === d.id).map((r) => [r.label, r.texts])),
  }));
}
