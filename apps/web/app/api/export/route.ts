import { exportDocuments } from "@/lib/documents";
import { parseListFilters } from "@/lib/validation";

function csvCell(v: unknown): string {
  const s = v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v);
  // Quote everything; neutralise spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Export documents matching the dashboard filters as CSV (default) or JSON. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const { type, status, q } = parseListFilters(url.searchParams);
  const rows = await exportDocuments({ type, status, q });
  const stamp = new Date().toISOString().slice(0, 10);

  if (url.searchParams.get("format") === "json") {
    return new Response(JSON.stringify(rows, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="documents-${stamp}.json"`,
      },
    });
  }

  const fieldKeys = ["invoice_number", "total", "due_date"];
  const entLabels = ["PERSON", "ORG", "DATE", "MONEY", "EMAIL", "IBAN"];
  const header = ["id", "filename", "status", "doc_type", "doc_type_conf", "page_count", "created_at", ...fieldKeys, ...entLabels];
  const lines = rows.map((r) =>
    [
      r.id, r.filename, r.status, r.doc_type, r.doc_type_conf, r.page_count, r.created_at,
      ...fieldKeys.map((k) => r.fields[k]),
      ...entLabels.map((l) => (r.entities[l] ?? []).join("; ")),
    ].map(csvCell).join(","),
  );
  return new Response([header.join(","), ...lines].join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="documents-${stamp}.csv"`,
    },
  });
}
