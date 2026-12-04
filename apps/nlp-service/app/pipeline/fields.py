"""Invoice field extraction: spaCy Matcher first, regex fallback for what the model misses."""
import re

from spacy.matcher import Matcher
from spacy.tokens import Doc, Span

_MONEY_RE = r"(?:[$€£]|USD|EUR|GBP|PLN)?\s?\d{1,3}(?:[,\s]\d{3})*(?:[.,]\d{2})?(?:\s?(?:USD|EUR|GBP|PLN|zł))?"
_TOTAL_FALLBACK = re.compile(
    rf"(?im)^\s*(?:grand\s+)?(?:total(?:\s+(?:due|payable|amount))?|amount\s+due|balance\s+due)"
    rf"\s*(?:\(.*?\))?\s*[:\-]?\s*({_MONEY_RE})\s*$"
)
_DATE_RE = (
    r"\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|"
    r"(?:\d{1,2}\s+)?(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+"
    r"(?:\d{1,2}(?:st|nd|rd|th)?,?\s+)?\d{4}"
)
_DUE_FALLBACK = re.compile(rf"(?i)(?:due\s+date|payment\s+due|due\s+by|due\s+on)\s*[:\-]?\s*({_DATE_RE})")


def _match_spans(doc: Doc, matcher: Matcher, key: str) -> list[Span]:
    key_id = doc.vocab.strings[key]
    return [doc[s:e] for mid, s, e in matcher(doc) if mid == key_id]


def _value_tokens(span: Span, ent_type: str) -> str:
    """Original text from the first to the last token tagged `ent_type` in the span."""
    toks = [t for t in span if t.ent_type_ == ent_type]
    if not toks:
        return ""
    value = span.doc.text[toks[0].idx: toks[-1].idx + len(toks[-1])].strip()
    # Field values sit on one line; the NER sometimes runs an entity across a line break
    return value.split("\n")[0].strip()


def _invoice_number(doc: Doc) -> str | None:
    for ent in doc.ents:
        if ent.label_ == "INVOICE_NO":
            # The ID is the trailing run of tokens with no whitespace between them
            start = len(ent) - 1
            while start > 0 and not ent[start - 1].whitespace_ and ent[start - 1].text not in {":", "#"}:
                start -= 1
            return ent[start:].text.lstrip("#").rstrip(".")
    return None


def _total(doc: Doc, matcher: Matcher) -> str | None:
    spans = _match_spans(doc, matcher, "TOTAL")
    if spans:
        # Prefer "total due"/"amount payable" style labels, else the last total (usually the grand total)
        preferred = [s for s in spans if any(t.lower_ in {"due", "payable"} for t in s)]
        best = (preferred or spans)[-1]
        value = _value_tokens(best, "MONEY")
        if value and re.search(r"\d", value):
            return value
    matches = _TOTAL_FALLBACK.findall(doc.text)
    return matches[-1].strip() if matches else None


def _due_date(doc: Doc, matcher: Matcher) -> str | None:
    spans = _match_spans(doc, matcher, "DUE_DATE")
    for span in spans:
        value = _value_tokens(span, "DATE")
        if value and re.search(r"\d", value):
            return value
    m = _DUE_FALLBACK.search(doc.text)
    return m.group(1).strip() if m else None


def extract_fields(doc: Doc, matcher: Matcher) -> dict[str, str]:
    found = {
        "invoice_number": _invoice_number(doc),
        "total": _total(doc, matcher),
        "due_date": _due_date(doc, matcher),
    }
    return {k: v for k, v in found.items() if v}
