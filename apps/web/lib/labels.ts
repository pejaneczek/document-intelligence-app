/** Display config per entity label. Class names are literal so Tailwind can see them. */
export const LABELS: Record<string, { name: string; mark: string; chip: string; dot: string }> = {
  PERSON: { name: "Person", mark: "bg-sky-100 ring-sky-300 text-sky-950", chip: "bg-sky-50 text-sky-800 ring-sky-200", dot: "bg-sky-500" },
  ORG: { name: "Organization", mark: "bg-violet-100 ring-violet-300 text-violet-950", chip: "bg-violet-50 text-violet-800 ring-violet-200", dot: "bg-violet-500" },
  DATE: { name: "Date", mark: "bg-amber-100 ring-amber-300 text-amber-950", chip: "bg-amber-50 text-amber-800 ring-amber-200", dot: "bg-amber-500" },
  MONEY: { name: "Money", mark: "bg-emerald-100 ring-emerald-300 text-emerald-950", chip: "bg-emerald-50 text-emerald-800 ring-emerald-200", dot: "bg-emerald-500" },
  INVOICE_NO: { name: "Invoice no.", mark: "bg-rose-100 ring-rose-300 text-rose-950", chip: "bg-rose-50 text-rose-800 ring-rose-200", dot: "bg-rose-500" },
  IBAN: { name: "IBAN", mark: "bg-cyan-100 ring-cyan-300 text-cyan-950", chip: "bg-cyan-50 text-cyan-800 ring-cyan-200", dot: "bg-cyan-500" },
  EMAIL: { name: "Email", mark: "bg-orange-100 ring-orange-300 text-orange-950", chip: "bg-orange-50 text-orange-800 ring-orange-200", dot: "bg-orange-500" },
};

export const LABEL_ORDER = ["PERSON", "ORG", "DATE", "MONEY", "INVOICE_NO", "IBAN", "EMAIL"];

const FALLBACK = { name: "Other", mark: "bg-stone-100 ring-stone-300", chip: "bg-stone-50 text-stone-700 ring-stone-200", dot: "bg-stone-400" };

export function labelStyle(label: string) {
  return LABELS[label] ?? { ...FALLBACK, name: label };
}

export const FIELD_NAMES: Record<string, string> = {
  invoice_number: "Invoice number",
  total: "Total",
  due_date: "Due date",
};
