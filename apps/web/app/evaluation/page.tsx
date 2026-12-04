import type { Metadata } from "next";
import report from "@/data/evaluation.json";

export const metadata: Metadata = { title: "Evaluation" };

type PRF = { precision: number; recall: number; f1: number; support: number };
type ClfReport = {
  accuracy: number;
  ms_per_doc: number;
  per_class: Record<string, PRF>;
  confusion_matrix: Record<string, Record<string, number>>;
  labels: string[];
};

const pct = (v: number) => `${(v * 100).toFixed(1)}%`;
const NAMES: Record<string, string> = { invoice: "Invoice", contract: "Contract", cv: "CV", other: "Other", keywords: "Keyword baseline", textcat: "spaCy textcat" };

// Sequential single-hue ramp (indigo, light -> dark) for the confusion matrix
const SEQ = ["bg-white", "bg-indigo-50", "bg-indigo-100", "bg-indigo-200", "bg-indigo-300", "bg-indigo-400", "bg-indigo-500", "bg-indigo-600"];

function Card({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="rounded-xl border border-stone-200 bg-white p-5">
      <h2 className="text-sm font-semibold text-stone-900">{title}</h2>
      {note && <p className="mt-1 text-xs text-stone-500">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Confusion({ r }: { r: ClfReport }) {
  const max = Math.max(1, ...r.labels.flatMap((g) => r.labels.map((p) => r.confusion_matrix[g][p])));
  return (
    <table className="text-xs">
      <caption className="mb-2 text-left text-stone-500">Rows: true class · Columns: predicted class</caption>
      <thead>
        <tr>
          <th />
          {r.labels.map((l) => (
            <th key={l} scope="col" className="px-1 pb-1 font-medium text-stone-600">{NAMES[l]}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {r.labels.map((g) => (
          <tr key={g}>
            <th scope="row" className="pr-2 text-right font-medium text-stone-600">{NAMES[g]}</th>
            {r.labels.map((p) => {
              const v = r.confusion_matrix[g][p];
              const step = v === 0 ? 0 : Math.max(1, Math.round((v / max) * (SEQ.length - 1)));
              return (
                <td key={p} className="p-[1px]">
                  <div
                    title={`True ${NAMES[g]}, predicted ${NAMES[p]}: ${v}`}
                    className={`grid size-14 place-items-center rounded tabular-nums ring-1 ring-inset ring-stone-200 ${SEQ[step]} ${step >= 5 ? "text-white" : "text-stone-800"}`}
                  >
                    {v}
                  </div>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PrfTable({ rows }: { rows: [string, PRF & Record<string, number>][] }) {
  return (
    <table className="w-full text-sm">
      <thead className="text-xs text-stone-500">
        <tr className="border-b border-stone-200">
          <th className="py-2 text-left font-medium" />
          <th className="py-2 text-right font-medium">Precision</th>
          <th className="py-2 text-right font-medium">Recall</th>
          <th className="py-2 text-right font-medium">F1</th>
          <th className="py-2 text-right font-medium">Support</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-stone-100 tabular-nums">
        {rows.map(([name, m]) => (
          <tr key={name}>
            <td className="py-2 font-medium text-stone-800">{name}</td>
            <td className="py-2 text-right">{pct(m.precision)}</td>
            <td className="py-2 text-right">{pct(m.recall)}</td>
            <td className="py-2 text-right font-medium">{pct(m.f1)}</td>
            <td className="py-2 text-right text-stone-500">{m.support}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function EvaluationPage() {
  const clf = report.classification as Record<string, ClfReport>;
  const ents = report.entities as Record<string, PRF & Record<string, number>>;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Model evaluation</h1>
        <p className="mt-1 max-w-3xl text-sm text-stone-500">
          {report.dataset.documents} held-out documents ({Object.entries(report.dataset.per_class).map(([k, v]) => `${v} ${NAMES[k] ?? k}`).join(", ")}).{" "}
          {report.dataset.note} NER model: <code className="text-xs">{report.spacy_model}</code>. Regenerate with{" "}
          <code className="text-xs">python -m training.evaluate</code>.
        </p>
      </div>

      <Card title="Document classification" note="Accuracy and latency per classifier. The service uses textcat when a trained model is present, keywords otherwise.">
        <table className="w-full max-w-xl text-sm">
          <thead className="text-xs text-stone-500">
            <tr className="border-b border-stone-200">
              <th className="py-2 text-left font-medium">Classifier</th>
              <th className="py-2 text-right font-medium">Accuracy</th>
              <th className="py-2 text-right font-medium">Macro F1</th>
              <th className="py-2 text-right font-medium">ms / doc</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100 tabular-nums">
            {Object.entries(clf).map(([name, r]) => {
              const macro = Object.values(r.per_class).reduce((s, m) => s + m.f1, 0) / r.labels.length;
              return (
                <tr key={name}>
                  <td className="py-2 font-medium text-stone-800">{NAMES[name] ?? name}</td>
                  <td className="py-2 text-right">{pct(r.accuracy)}</td>
                  <td className="py-2 text-right">{pct(macro)}</td>
                  <td className="py-2 text-right text-stone-500">{r.ms_per_doc.toFixed(2)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="mt-6 flex flex-wrap gap-10">
          {Object.entries(clf).map(([name, r]) => (
            <div key={name}>
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-stone-500">{NAMES[name] ?? name}</h3>
              <Confusion r={r} />
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Named entities (exact span match)"
          note="Gold spans are the names the generator inserted. Precision is a lower bound: real-looking names it did not record count as false positives."
        >
          <PrfTable rows={Object.entries(ents)} />
          <h3 className="mt-5 text-xs font-medium uppercase tracking-wide text-stone-500">Partial overlap</h3>
          <PrfTable
            rows={Object.entries(ents).map(([k, m]) => [k, { precision: m.partial_precision, recall: m.partial_recall, f1: m.partial_f1, support: m.support }])}
          />
          <p className="mt-3 text-xs text-stone-500">NER latency: {report.ner_ms_per_doc} ms per document (CPU).</p>
        </Card>

        <Card title="Invoice fields (exact match)" note="Rule-based extraction: spaCy Matcher over NER entities with regex fallback.">
          <table className="w-full text-sm">
            <thead className="text-xs text-stone-500">
              <tr className="border-b border-stone-200">
                <th className="py-2 text-left font-medium">Field</th>
                <th className="py-2 text-right font-medium">Exact match</th>
                <th className="py-2 text-right font-medium">Support</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 tabular-nums">
              {Object.entries(report.invoice_fields).map(([k, v]) => (
                <tr key={k}>
                  <td className="py-2 font-medium text-stone-800">{k}</td>
                  <td className="py-2 text-right">{pct(v.exact_match)}</td>
                  <td className="py-2 text-right text-stone-500">{v.support}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
