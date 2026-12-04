import re
from pathlib import Path
from typing import Any

from app.config import get_settings
from app.pipeline.classify import classify
from app.pipeline.extract_text import extract_text
from app.pipeline.fields import extract_fields
from app.pipeline.nlp import get_matcher, get_nlp, nlp_lock
from app.pipeline.rules import RULE_LABELS, keep_entity


_CURRENCY = "$€£¥"


def normalize_span(text: str, label: str, start: int, end: int) -> tuple[int, int]:
    """Fix common en_core_web_sm span errors so highlights line up with what a human would mark."""
    span = text[start:end]
    # Strip surrounding whitespace
    start += len(span) - len(span.lstrip())
    end -= len(span) - len(span.rstrip())
    if label == "MONEY":
        # "15   $846.47": a table column glued on; keep the part after the last whitespace gap
        gaps = list(re.finditer(r"\s{2,}|\n", text[start:end]))
        if gaps:
            start += gaps[-1].end()
        # "$" left outside the entity
        if start > 0 and text[start - 1] in _CURRENCY:
            start -= 1
    return start, end


def analyze_text(text: str) -> dict[str, Any]:
    """Run NER, classification and field extraction. Offsets refer to `text`."""
    settings = get_settings()
    with nlp_lock:
        doc = get_nlp()(text[: settings.max_nlp_chars])
        matcher = get_matcher()

        entities = []
        for e in doc.ents:
            if not e.text.strip() or not keep_entity(e):
                continue
            start, end = normalize_span(doc.text, e.label_, e.start_char, e.end_char)
            if end <= start or (e.label_ == "MONEY" and not re.search(r"\d", doc.text[start:end])):
                continue
            entities.append({"label": e.label_, "text": doc.text[start:end], "start": start, "end": end,
                             "source": "rule" if e.label_ in RULE_LABELS else "model"})
        doc_type, conf = classify(text)
        fields = extract_fields(doc, matcher) if doc_type == "invoice" else {}

    return {"entities": entities, "doc_type": doc_type, "confidence": conf, "fields": fields}


def process_document(path: str | Path) -> dict[str, Any]:
    text, pages = extract_text(path, get_settings().min_chars_per_page)
    return {"text": text, "pages": pages, **analyze_text(text)}
