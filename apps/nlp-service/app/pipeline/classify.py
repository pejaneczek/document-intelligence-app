"""Document classification: keyword baseline, upgraded to a trained spaCy textcat model when present."""
import math
import re
from functools import lru_cache
from pathlib import Path

import spacy
from spacy.language import Language

from app.config import get_settings

DOC_TYPES = ("invoice", "contract", "cv", "other")

KEYWORDS: dict[str, dict[str, float]] = {
    "invoice": {
        "invoice": 3, "invoice number": 3, "amount due": 3, "total due": 3, "balance due": 3,
        "bill to": 2.5, "subtotal": 2, "unit price": 2, "due date": 2, "qty": 1.5, "quantity": 1,
        "vat": 1, "tax": 1, "payment terms": 1, "remit to": 2, "iban": 1,
    },
    "contract": {
        "agreement": 3, "hereinafter": 3, "whereas": 3, "governing law": 3, "in witness whereof": 3,
        "parties": 2, "party": 1, "termination": 2, "indemnif": 2, "effective date": 2,
        "shall": 0.8, "confidential": 1, "obligations": 1.5, "clause": 1.5, "warrant": 1,
    },
    "cv": {
        "curriculum vitae": 4, "resume": 3, "education": 3, "skills": 3, "work experience": 3,
        "professional experience": 3, "experience": 1.5, "employment history": 3, "university": 2,
        "bachelor": 2, "master of": 2, "certifications": 2, "linkedin": 2, "proficient": 1.5,
        "references": 1, "languages": 1, "github.com": 1,
    },
}
# Below this best score the document is classified as "other"
MIN_SCORE = 5.0

_PATTERNS = {
    label: [(re.compile(rf"\b{re.escape(kw)}", re.IGNORECASE), w) for kw, w in kws.items()]
    for label, kws in KEYWORDS.items()
}


def keyword_scores(text: str) -> dict[str, float]:
    # Log-damped counts, so one word repeated 50 times does not dominate
    return {
        label: sum(w * math.log1p(len(p.findall(text))) for p, w in pats)
        for label, pats in _PATTERNS.items()
    }


def classify_keywords(text: str) -> tuple[str, float]:
    scores = keyword_scores(text)
    best = max(scores, key=scores.get)
    top = scores[best]
    if top < MIN_SCORE:
        return "other", round(1 - top / MIN_SCORE * 0.5, 3)
    total = sum(scores.values())
    # Share of the total score, discounted when the absolute evidence is weak
    share = top / total
    strength = min(1.0, top / (MIN_SCORE * 3))
    return best, round(min(0.99, share * (0.5 + 0.5 * strength)), 3)


@lru_cache
def load_textcat(path: str) -> Language | None:
    p = Path(path)
    if not (p / "meta.json").exists():
        return None
    return spacy.load(p)


def classifier_name() -> str:
    return "textcat" if load_textcat(str(get_settings().textcat_model_path)) else "keywords"


def classify(text: str) -> tuple[str, float]:
    model = load_textcat(str(get_settings().textcat_model_path))
    if model is None:
        return classify_keywords(text)
    cats = model(text[:20_000]).cats
    best = max(cats, key=cats.get)
    return (best if best in DOC_TYPES else "other"), round(float(cats[best]), 3)
