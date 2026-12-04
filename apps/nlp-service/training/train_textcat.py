"""Train a spaCy textcat document classifier on synthetic PDFs.

    python -m training.train_textcat            # generate data, build DocBins, train
    python -m training.train_textcat --per-class 80

Output: training/model/model-best (the NLP service picks it up automatically on restart).
Data is regenerated with fixed seeds; the eval set (training/data/eval) uses a different seed
and is never used for training.
"""
import argparse
import json
import random
import subprocess
import sys
from pathlib import Path

import spacy
from spacy.tokens import DocBin

from app.pipeline.classify import DOC_TYPES
from app.pipeline.extract_text import extract_text
from training.generate_samples import generate

HERE = Path(__file__).resolve().parent
DATA = HERE / "data"


def pdfs_to_examples(folder: Path) -> list[tuple[str, str]]:
    labels = json.loads((folder / "labels.json").read_text())
    return [(extract_text(folder / row["filename"])[0], row["label"]) for row in labels]


def to_docbin(examples: list[tuple[str, str]], path: Path) -> None:
    nlp = spacy.blank("en")
    db = DocBin()
    for text, label in examples:
        doc = nlp.make_doc(text[:20_000])
        doc.cats = {c: float(c == label) for c in DOC_TYPES}
        db.add(doc)
    db.to_disk(path)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--per-class", type=int, default=60)
    ap.add_argument("--eval-per-class", type=int, default=25)
    args = ap.parse_args()

    generate(DATA / "train_pdfs", args.per_class, seed=100)
    generate(DATA / "eval", args.eval_per_class, seed=200)

    examples = pdfs_to_examples(DATA / "train_pdfs")
    random.Random(0).shuffle(examples)
    split = int(len(examples) * 0.8)
    to_docbin(examples[:split], DATA / "train.spacy")
    to_docbin(examples[split:], DATA / "dev.spacy")
    print(f"train={split} dev={len(examples) - split}")

    cfg = HERE / "config.cfg"
    run = lambda *a: subprocess.run([sys.executable, "-m", "spacy", *a], check=True)  # noqa: E731
    if not cfg.exists():
        # "efficiency" avoids needing large word vectors; the bag-of-words + CNN ensemble is plenty here
        run("init", "config", str(cfg), "--lang", "en", "--pipeline", "textcat", "--optimize", "efficiency")
    run("train", str(cfg), "--output", str(HERE / "model"),
        "--paths.train", str(DATA / "train.spacy"), "--paths.dev", str(DATA / "dev.spacy"),
        "--training.max_epochs", "15", "--training.patience", "400")


if __name__ == "__main__":
    main()
