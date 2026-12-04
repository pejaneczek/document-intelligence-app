import { z } from "zod";
import { DOC_TYPES, STATUSES, type ListFilters } from "./types";

export const uuidSchema = z.uuid();

export const uploadRequestSchema = z.object({
  filename: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine((n) => n.toLowerCase().endsWith(".pdf"), "Only .pdf files are accepted"),
  size: z.number().int().positive(),
  contentType: z.literal("application/pdf", { error: "Only application/pdf is accepted" }),
});

const listSchema = z.object({
  type: z.enum(DOC_TYPES).optional().catch(undefined),
  status: z.enum(STATUSES).optional().catch(undefined),
  q: z.string().trim().max(200).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10_000).catch(1),
  pageSize: z.coerce.number().int().min(1).max(100).catch(20),
});

type RawParams = Record<string, string | string[] | undefined> | URLSearchParams;

/** Parses list filters from URL params; invalid values fall back to defaults instead of erroring. */
export function parseListFilters(params: RawParams): ListFilters {
  const get = (k: string) => {
    const v = params instanceof URLSearchParams ? params.get(k) : params[k];
    const s = Array.isArray(v) ? v[0] : v;
    return s === "" || s === null ? undefined : s;
  };
  const parsed = listSchema.parse({
    type: get("type"),
    status: get("status"),
    q: get("q"),
    page: get("page") ?? 1,
    pageSize: get("pageSize") ?? 20,
  });
  return { ...parsed, q: parsed.q || undefined };
}

export function filtersToSearchParams(f: Partial<ListFilters>): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.type) sp.set("type", f.type);
  if (f.status) sp.set("status", f.status);
  if (f.q) sp.set("q", f.q);
  if (f.page && f.page > 1) sp.set("page", String(f.page));
  if (f.pageSize && f.pageSize !== 20) sp.set("pageSize", String(f.pageSize));
  return sp;
}

/** Keeps a safe, readable filename for the S3 key. */
export function sanitizeFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "document.pdf";
  const cleaned = base.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/_+/g, "_").slice(-120);
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned}.pdf`;
}

export function isPdfSignature(head: Uint8Array): boolean {
  const sig = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
  outer: for (let i = 0; i <= head.length - sig.length; i++) {
    for (let j = 0; j < sig.length; j++) if (head[i + j] !== sig[j]) continue outer;
    return true;
  }
  return false;
}
