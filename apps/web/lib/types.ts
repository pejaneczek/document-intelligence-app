export const DOC_TYPES = ["invoice", "contract", "cv", "other"] as const;
export const STATUSES = ["uploaded", "processing", "processed", "failed"] as const;

export type DocType = (typeof DOC_TYPES)[number];
export type DocStatus = (typeof STATUSES)[number];

export type DocumentListItem = {
  id: string;
  filename: string;
  status: DocStatus;
  doc_type: DocType | null;
  doc_type_conf: number | null;
  page_count: number | null;
  error: string | null;
  created_at: string;
  processed_at: string | null;
  entity_counts: Record<string, number>;
  /** Search snippet with matches wrapped in \u0001 ... \u0002 (only when searching) */
  snippet: string | null;
};

export type DocumentList = {
  items: DocumentListItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type Entity = {
  id: number;
  label: string;
  text: string;
  start_char: number;
  end_char: number;
  source: "model" | "rule";
};

export type DocumentDetail = Omit<DocumentListItem, "snippet"> & {
  full_text: string | null;
  attempts: number;
  entities: Entity[];
  fields: Record<string, string>;
};

export type ListFilters = {
  type?: DocType;
  status?: DocStatus;
  q?: string;
  page: number;
  pageSize: number;
};

export const SNIPPET_START = "\u0001";
export const SNIPPET_STOP = "\u0002";
