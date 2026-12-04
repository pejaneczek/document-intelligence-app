import type { DocStatus, DocType } from "@/lib/types";

const TYPE_STYLES: Record<DocType, string> = {
  invoice: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  contract: "bg-indigo-50 text-indigo-800 ring-indigo-200",
  cv: "bg-sky-50 text-sky-800 ring-sky-200",
  other: "bg-stone-100 text-stone-700 ring-stone-200",
};

const TYPE_NAMES: Record<DocType, string> = { invoice: "Invoice", contract: "Contract", cv: "CV", other: "Other" };

export function TypeBadge({ type, confidence }: { type: DocType | null; confidence?: number | null }) {
  if (!type) return <span className="text-stone-400">—</span>;
  return (
    <span data-doc-type={type} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${TYPE_STYLES[type]}`}>
      {TYPE_NAMES[type]}
      {confidence != null && <span className="tabular-nums opacity-60">{Math.round(confidence * 100)}%</span>}
    </span>
  );
}

const STATUS_STYLES: Record<DocStatus, { cls: string; label: string }> = {
  uploaded: { cls: "text-stone-600", label: "Uploaded" },
  processing: { cls: "text-amber-700", label: "Processing" },
  processed: { cls: "text-emerald-700", label: "Processed" },
  failed: { cls: "text-red-700", label: "Failed" },
};

export function StatusBadge({ status }: { status: DocStatus }) {
  const s = STATUS_STYLES[status];
  const pending = status === "uploaded" || status === "processing";
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${s.cls}`} data-status={status}>
      <span className="relative flex size-2">
        {pending && <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-50" />}
        <span className="relative inline-flex size-2 rounded-full bg-current" />
      </span>
      {s.label}
    </span>
  );
}
