"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { groupEntities } from "@/lib/highlight";
import { FIELD_NAMES, labelStyle, LABEL_ORDER } from "@/lib/labels";
import type { DocumentDetail as Doc } from "@/lib/types";
import { StatusBadge, TypeBadge } from "./badges";
import { HighlightedText } from "./highlighted-text";

const TYPE_LABEL = { invoice: "Invoice", contract: "Contract", cv: "CV", other: "Other" } as const;

export function DocumentDetail({ initial }: { initial: Doc }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: doc = initial } = useQuery({
    queryKey: ["document", initial.id],
    queryFn: async (): Promise<Doc> => {
      const res = await fetch(`/api/documents/${initial.id}`);
      if (!res.ok) throw new Error("Could not load document");
      return res.json();
    },
    initialData: initial,
    refetchInterval: (q) => (["uploaded", "processing"].includes(q.state.data?.status ?? "") ? 1500 : false),
  });

  const presentLabels = useMemo(
    () => LABEL_ORDER.filter((l) => doc.entities.some((e) => e.label === l)),
    [doc.entities],
  );
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const enabled = useMemo(() => new Set(presentLabels.filter((l) => !hidden.has(l))), [presentLabels, hidden]);
  const groups = useMemo(() => groupEntities(doc.entities), [doc.entities]);
  const [activeId, setActiveId] = useState<number | null>(null);

  const retry = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/documents/${doc.id}/process`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Retry failed");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["document", doc.id] }),
  });
  const remove = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/documents/${doc.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Delete failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      router.push("/");
    },
  });

  const toggle = (label: string) =>
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(label)) n.delete(label);
      else n.add(label);
      return n;
    });

  const jumpTo = (id: number, label: string) => {
    if (hidden.has(label)) toggle(label);
    setActiveId(id);
    requestAnimationFrame(() => document.getElementById(`ent-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  const pending = doc.status === "uploaded" || doc.status === "processing";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <Link href="/" className="text-sm text-stone-500 hover:text-stone-800">← All documents</Link>
          <h1 className="mt-1 truncate text-xl font-semibold tracking-tight text-stone-900">{doc.filename}</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-3 text-sm text-stone-500">
            <StatusBadge status={doc.status} />
            {doc.page_count != null && <span>{doc.page_count} page{doc.page_count === 1 ? "" : "s"}</span>}
            <span>{doc.entities.length} entities</span>
          </div>
        </div>
        <div className="flex gap-2">
          {(doc.status === "failed" || doc.status === "processed") && (
            <button
              onClick={() => retry.mutate()}
              disabled={retry.isPending}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              {doc.status === "failed" ? "Retry" : "Re-run analysis"}
            </button>
          )}
          <a
            href={`/api/documents/${doc.id}/download`}
            className="rounded-lg bg-stone-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-stone-700"
          >
            Download PDF
          </a>
          <button
            onClick={() => confirm("Delete this document and its results?") && remove.mutate()}
            className="rounded-lg px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
          >
            Delete
          </button>
        </div>
      </div>

      {doc.status === "failed" && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="font-medium">Processing failed.</span> {doc.error}
          {retry.error && <span className="block mt-1">{(retry.error as Error).message}</span>}
        </div>
      )}

      {pending ? (
        <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white px-5 py-12 text-sm text-stone-600">
          <span className="size-4 animate-spin rounded-full border-2 border-stone-300 border-t-indigo-600" />
          Extracting text and entities… this page updates automatically.
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section aria-label="Document text" className="rounded-xl border border-stone-200 bg-white">
            <div className="sticky top-0 z-10 flex flex-wrap gap-1.5 rounded-t-xl border-b border-stone-200 bg-white/95 px-4 py-2.5 backdrop-blur">
              {presentLabels.map((l) => (
                <button
                  key={l}
                  onClick={() => toggle(l)}
                  aria-pressed={!hidden.has(l)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset transition-opacity ${labelStyle(l).chip} ${
                    hidden.has(l) ? "opacity-40" : ""
                  }`}
                >
                  <span className={`size-1.5 rounded-full ${labelStyle(l).dot}`} />
                  {labelStyle(l).name}
                </button>
              ))}
              {presentLabels.length === 0 && <span className="text-xs text-stone-500">No entities found</span>}
            </div>
            <div className="max-h-[75vh] overflow-y-auto px-5 py-4">
              {doc.full_text ? (
                <HighlightedText text={doc.full_text} entities={doc.entities} enabled={enabled} activeId={activeId} />
              ) : (
                <p className="text-sm text-stone-500">No text extracted.</p>
              )}
            </div>
          </section>

          <aside className="space-y-4">
            <section className="rounded-xl border border-stone-200 bg-white p-4">
              <h2 className="text-xs font-medium uppercase tracking-wide text-stone-500">Classification</h2>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-lg font-semibold text-stone-900" data-testid="doc-type">
                  {doc.doc_type ? TYPE_LABEL[doc.doc_type] : "—"}
                </span>
                <TypeBadge type={doc.doc_type} confidence={doc.doc_type_conf} />
              </div>
              {doc.doc_type_conf != null && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100" aria-label={`Confidence ${Math.round(doc.doc_type_conf * 100)}%`}>
                  <div className="h-full rounded-full bg-indigo-500" style={{ width: `${doc.doc_type_conf * 100}%` }} />
                </div>
              )}
            </section>

            {Object.keys(doc.fields).length > 0 && (
              <section className="rounded-xl border border-stone-200 bg-white p-4">
                <h2 className="text-xs font-medium uppercase tracking-wide text-stone-500">Extracted fields</h2>
                <dl className="mt-2 divide-y divide-stone-100 text-sm">
                  {Object.entries(doc.fields).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 py-1.5">
                      <dt className="text-stone-500">{FIELD_NAMES[k] ?? k}</dt>
                      <dd className="text-right font-medium tabular-nums text-stone-900" data-testid={`field-${k}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            <section className="rounded-xl border border-stone-200 bg-white p-4">
              <h2 className="text-xs font-medium uppercase tracking-wide text-stone-500">Entities</h2>
              <div className="mt-2 space-y-3">
                {presentLabels.map((label) => {
                  const items = [...(groups.get(label) ?? new Map()).entries()];
                  return (
                    <div key={label}>
                      <h3 className="flex items-center gap-1.5 text-xs font-medium text-stone-700">
                        <span className={`size-1.5 rounded-full ${labelStyle(label).dot}`} />
                        {labelStyle(label).name}
                        <span className="text-stone-400">{items.length}</span>
                      </h3>
                      <ul className="mt-1 flex flex-wrap gap-1">
                        {items.map(([text, { count, firstId }]) => (
                          <li key={text}>
                            <button
                              onClick={() => jumpTo(firstId, label)}
                              className={`max-w-full truncate rounded-md px-1.5 py-0.5 text-left text-xs ring-1 ring-inset hover:brightness-95 ${labelStyle(label).chip}`}
                              title="Show in text"
                            >
                              {text}
                              {count > 1 && <span className="ml-1 opacity-60">×{count}</span>}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
                {presentLabels.length === 0 && <p className="text-sm text-stone-500">None found.</p>}
              </div>
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}
