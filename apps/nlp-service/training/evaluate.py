"""Evaluate classifiers, NER and invoice field extraction on the held-out synthetic eval set.

    python -m training.evaluate [--data training/data/eval] [--out ../../docs/evaluation.json]

Writes a JSON report (consumed by the web /evaluation page) and prints a markdown summary.

Entity gold spans are every occurrence, in the extracted text, of a PERSON/ORG string the generator
inserted. Precision is therefore a lower bound: a real name the generator did not record counts as
a false positive.
"""
import argparse
import json
import re
import time
from collections import Counter, defaultdict
from pathlib import Path

from app.pipeline import classify as clf
from app.pipeline.extract_text import extract_text
from app.pipeline.fields import extract_fields
from app.pipeline.nlp import get_matcher, get_nlp
from app.pipeline.rules import keep_entity

HERE = Path(__file__).resolve().parent
LABELS = list(clf.DOC_TYPES)


def norm(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def classification_report(gold: list[str], pred: list[str]) -> dict:
    matrix = {g: {p: 0 for p in LABELS} for g in LABELS}
    for g, p in zip(gold, pred):
        matrix[g][p] += 1
    per = {}
    for lab in LABELS:
        tp = matrix[lab][lab]
        fp = sum(matrix[g][lab] for g in LABELS) - tp
        fn = sum(matrix[lab].values()) - tp
        per[lab] = prf(tp, fp, fn)
    acc = sum(matrix[l][l] for l in LABELS) / max(1, len(gold))
    return {"accuracy": round(acc, 4), "per_class": per, "confusion_matrix": matrix, "labels": LABELS}


def prf(tp: int, fp: int, fn: int) -> dict:
    p = tp / (tp + fp) if tp + fp else 0.0
    r = tp / (tp + fn) if tp + fn else 0.0
    f = 2 * p * r / (p + r) if p + r else 0.0
    return {"precision": round(p, 4), "recall": round(r, 4), "f1": round(f, 4), "support": tp + fn}


def gold_spans(text: str, names: list[str]) -> set[tuple[int, int]]:
    spans = set()
    for name in set(names):
        for m in re.finditer(re.escape(name), text):
            spans.add((m.start(), m.end()))
    return spans


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", type=Path, default=HERE / "data" / "eval")
    ap.add_argument("--out", type=Path, default=HERE.parents[1] / "web" / "data" / "evaluation.json")
    args = ap.parse_args()

    rows = json.loads((args.data / "labels.json").read_text())
    nlp, matcher = get_nlp(), get_matcher()
    textcat = clf.load_textcat(str(clf.get_settings().textcat_model_path))

    gold, pred_kw, pred_tc = [], [], []
    t_kw = t_tc = t_ner = 0.0
    ent_counts = defaultdict(Counter)
    field_hits, field_total = Counter(), Counter()

    for row in rows:
        text, _ = extract_text(args.data / row["filename"])
        gold.append(row["label"])

        t = time.perf_counter()
        pred_kw.append(clf.classify_keywords(text)[0])
        t_kw += time.perf_counter() - t
        if textcat is not None:
            t = time.perf_counter()
            cats = textcat(text[:20_000]).cats
            pred_tc.append(max(cats, key=cats.get))
            t_tc += time.perf_counter() - t

        t = time.perf_counter()
        doc = nlp(text)
        t_ner += time.perf_counter() - t
        for label, key in (("PERSON", "persons"), ("ORG", "orgs")):
            g = gold_spans(text, row.get(key, []))
            p = {(e.start_char, e.end_char) for e in doc.ents if e.label_ == label and keep_entity(e)}
            ent_counts[label]["tp"] += len(g & p)
            ent_counts[label]["fp"] += len(p - g)
            ent_counts[label]["fn"] += len(g - p)
            # Partial: any character overlap counts (e.g. "Smith" vs gold "John Smith")
            overlaps = lambda a, b: a[0] < b[1] and b[0] < a[1]  # noqa: E731
            ent_counts[label + "_partial"]["tp"] += sum(any(overlaps(x, y) for y in p) for x in g)
            ent_counts[label + "_partial"]["fn"] += sum(not any(overlaps(x, y) for y in p) for x in g)
            ent_counts[label + "_partial"]["fp"] += sum(not any(overlaps(y, x) for x in g) for y in p)

        if row["label"] == "invoice":
            found = extract_fields(doc, matcher)
            for k in ("invoice_number", "total", "due_date"):
                field_total[k] += 1
                field_hits[k] += norm(found.get(k, "")) == norm(row[k])

    n = len(rows)
    report = {
        "dataset": {"path": str(args.data.name), "documents": n, "per_class": dict(Counter(gold)),
                    "note": "Synthetic documents (Faker + reportlab); held-out seed, never used for training."},
        "classification": {
            "keywords": {**classification_report(gold, pred_kw), "ms_per_doc": round(1000 * t_kw / n, 2)},
        },
        "entities": {lab: {**prf(ent_counts[lab]["tp"], ent_counts[lab]["fp"], ent_counts[lab]["fn"]),
                           **{"partial_" + k: v for k, v in prf(ent_counts[lab + "_partial"]["tp"],
                                                                ent_counts[lab + "_partial"]["fp"],
                                                                ent_counts[lab + "_partial"]["fn"]).items()
                              if k != "support"}}
                     for lab in ("PERSON", "ORG")},
        "ner_ms_per_doc": round(1000 * t_ner / n, 2),
        "invoice_fields": {k: {"exact_match": round(field_hits[k] / field_total[k], 4), "support": field_total[k]}
                           for k in field_total},
        "spacy_model": f"{nlp.meta['lang']}_{nlp.meta['name']}-{nlp.meta['version']}",
    }
    if textcat is not None:
        report["classification"]["textcat"] = {**classification_report(gold, pred_tc),
                                               "ms_per_doc": round(1000 * t_tc / n, 2)}

    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(report, indent=2))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
