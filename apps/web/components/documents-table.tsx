"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { labelStyle, LABEL_ORDER } from "@/lib/labels";
import { DOC_TYPES, STATUSES, type DocumentList, type ListFilters } from "@/lib/types";
import { filtersToSearchParams } from "@/lib/validation";
import { StatusBadge, TypeBadge } from "./badges";
import { Snippet } from "./snippet";

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

async function fetchDocuments(filters: ListFilters): Promise<DocumentList> {
  const res = await fetch(`/api/documents?${filtersToSearchParams(filters)}`);
  if (!res.ok) throw new Error("Could not load documents");
  return res.json();
}

export function DocumentsTable({ initial, filters }: { initial: DocumentList; filters: ListFilters }) {
  const router = useRouter();
  const pathname = usePathname();
  const [isNavigating, startTransition] = useTransition();
  const [q, setQ] = useState(filters.q ?? "");

  const query = useQuery({
    queryKey: ["documents", filters],
    queryFn: () => fetchDocuments(filters),
    initialData: initial,
    placeholderData: keepPreviousData,
    // Poll while anything is still being analysed
    refetchInterval: (qr) =>
      qr.state.data?.items.some((d) => d.status === "uploaded" || d.status === "processing") ? 1500 : false,
  });
  const data = query.data ?? initial;

  const navigate = (patch: Partial<ListFilters>) => {
    const next = { ...filters, page: 1, ...patch };
    const sp = filtersToSearchParams(next).toString();
    startTransition(() => router.replace(sp ? `${pathname}?${sp}` : pathname, { scroll: false }));
  };

  // Debounced search-as-you-type
  useEffect(() => {
    if ((filters.q ?? "") === q.trim()) return;
    const t = setTimeout(() => navigate({ q: q.trim() || undefined }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
  const exportQs = filtersToSearchParams({ type: filters.type, status: filters.status, q: filters.q }).toString();

  return (
    <section aria-label="Documents" className="rounded-xl border border-stone-200 bg-white">
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 p-3">
        <div className="relative min-w-56 flex-1">
          <svg aria-hidden className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-stone-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z" />
          </svg>
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder='Search text, e.g. "payment terms" or acme -draft'
            aria-label="Search documents"
            className="w-full rounded-lg border border-stone-300 py-2 pl-8 pr-3 text-sm placeholder:text-stone-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>
        <select
          aria-label="Filter by type"
          value={filters.type ?? ""}
          onChange={(e) => navigate({ type: (e.target.value || undefined) as ListFilters["type"] })}
          className="rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">All types</option>
          {DOC_TYPES.map((t) => (
            <option key={t} value={t}>{t === "cv" ? "CV" : t[0].toUpperCase() + t.slice(1)}</option>
          ))}
        </select>
        <select
          aria-label="Filter by status"
          value={filters.status ?? ""}
          onChange={(e) => navigate({ status: (e.target.value || undefined) as ListFilters["status"] })}
          className="rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
        >
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>
          ))}
        </select>
        <div className="ml-auto flex items-center gap-1 text-sm">
          <span className="mr-1 text-stone-500">Export</span>
          <a className="rounded-md px-2 py-1 font-medium text-indigo-700 hover:bg-indigo-50" href={`/api/export?${exportQs}`}>CSV</a>
          <a className="rounded-md px-2 py-1 font-medium text-indigo-700 hover:bg-indigo-50" href={`/api/export?${exportQs}${exportQs ? "&" : ""}format=json`}>JSON</a>
        </div>
      </div>

      <div className={`overflow-x-auto transition-opacity ${isNavigating || query.isFetching && query.isPlaceholderData ? "opacity-60" : ""}`}>
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-stone-500">
            <tr className="border-b border-stone-200">
              <th className="px-4 py-2.5 font-medium">Document</th>
              <th className="px-4 py-2.5 font-medium">Type</th>
              <th className="px-4 py-2.5 font-medium">Status</th>
              <th className="px-4 py-2.5 font-medium">Entities</th>
              <th className="px-4 py-2.5 text-right font-medium">Uploaded</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {data.items.map((d) => (
              <tr key={d.id} className="group hover:bg-stone-50" data-testid="document-row">
                <td className="max-w-md px-4 py-3">
                  <Link href={`/documents/${d.id}`} className="font-medium text-stone-900 group-hover:text-indigo-700">
                    {d.filename}
                  </Link>
                  {d.page_count != null && <span className="ml-2 text-xs text-stone-400">{d.page_count} p.</span>}
                  {d.snippet && <Snippet value={d.snippet} />}
                  {d.status === "failed" && d.error && <p className="mt-1 truncate text-xs text-red-600" title={d.error}>{d.error}</p>}
                </td>
                <td className="px-4 py-3"><TypeBadge type={d.doc_type} confidence={d.doc_type_conf} /></td>
                <td className="px-4 py-3"><StatusBadge status={d.status} /></td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    {LABEL_ORDER.filter((l) => d.entity_counts[l]).map((l) => (
                      <span key={l} className="inline-flex items-center gap-1 text-xs text-stone-600" title={labelStyle(l).name}>
                        <span className={`size-1.5 rounded-full ${labelStyle(l).dot}`} />
                        {labelStyle(l).name} <span className="tabular-nums text-stone-900">{d.entity_counts[l]}</span>
                      </span>
                    ))}
                    {Object.keys(d.entity_counts).length === 0 && <span className="text-xs text-stone-400">—</span>}
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right text-xs tabular-nums text-stone-500">
                  {dateFmt.format(new Date(d.created_at))}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.items.length === 0 && (
          <div className="px-4 py-14 text-center text-sm text-stone-500">
            {filters.q || filters.type || filters.status ? "No documents match these filters." : "No documents yet. Upload a PDF to get started."}
          </div>
        )}
      </div>

      {data.total > 0 && (
        <div className="flex items-center justify-between border-t border-stone-200 px-4 py-2.5 text-xs text-stone-500">
          <span className="tabular-nums">
            {(data.page - 1) * data.pageSize + 1}–{Math.min(data.page * data.pageSize, data.total)} of {data.total}
          </span>
          <div className="flex gap-1">
            <button disabled={data.page <= 1} onClick={() => navigate({ page: data.page - 1 })} className="rounded-md px-2.5 py-1 font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-40">
              Previous
            </button>
            <button disabled={data.page >= pages} onClick={() => navigate({ page: data.page + 1 })} className="rounded-md px-2.5 py-1 font-medium text-stone-700 hover:bg-stone-100 disabled:opacity-40">
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
