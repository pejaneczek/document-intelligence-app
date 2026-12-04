"""Rule-based patterns: EntityRuler patterns (entities) and Matcher patterns (invoice fields)."""
import re

from spacy.language import Language
from spacy.matcher import Matcher
from spacy.tokens import Span

MODEL_LABELS = {"PERSON", "ORG", "DATE", "MONEY"}
RULE_LABELS = {"INVOICE_NO", "IBAN", "EMAIL"}
KEPT_LABELS = MODEL_LABELS | RULE_LABELS

# Optional whitespace/newline tokens between a label and its value ("Invoice No:\nINV-001")
_WS = {"IS_SPACE": True, "OP": "*"}
# Identifiers such as INV-2024-0042, 2024/118, A12345. spaCy may split them on "-" or "/",
# so an ID is a run of tokens with no whitespace between them, ending in a token with a digit.
ID_TOKENS = [
    {"TEXT": {"REGEX": r"^#?[A-Z0-9][A-Z0-9\-/.]*$"}, "SPACY": False},
    {"TEXT": {"REGEX": r"^[A-Z0-9\-/.]+$"}, "SPACY": False, "OP": "*"},
    {"TEXT": {"REGEX": r"^#?[A-Z0-9\-/.]*\d[A-Z0-9\-/.]*$"}},
]
ID_SINGLE = [{"TEXT": {"REGEX": r"^#?(?=[A-Z0-9\-/.]*\d)[A-Z0-9][A-Z0-9\-/.]{2,}$"}}]
_INVOICE_PREFIX = [
    {"LOWER": {"IN": ["invoice", "inv"]}},
    {"LOWER": {"IN": ["number", "num", "no", "no.", "nr", "nr.", "#", "id"]}, "OP": "?"},
    {"TEXT": {"IN": ["#", ":", ".", "#:"]}, "OP": "?"},
    _WS,
]

ENTITY_PATTERNS = [
    {"label": "INVOICE_NO", "pattern": _INVOICE_PREFIX + ID_SINGLE},
    {"label": "INVOICE_NO", "pattern": _INVOICE_PREFIX + ID_TOKENS},
    {"label": "IBAN", "pattern": [{"TEXT": {"REGEX": r"^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$"}}]},
    {"label": "EMAIL", "pattern": [{"LIKE_EMAIL": True}]},
]


# Document vocabulary that en_core_web_sm often mislabels as PERSON/ORG
ENTITY_STOPLIST = {
    "effective date", "invoice date", "due date", "bill", "bill to", "attn", "description", "provider",
    "client", "customer", "party", "parties", "agreement", "schedule a", "iban", "vat", "eur", "usd",
    "gbp", "pln", "qty", "subtotal", "total", "project", "summary", "skills", "education",
}


def keep_entity(ent: Span) -> bool:
    if ent.label_ not in KEPT_LABELS:
        return False
    if ent.label_ in {"PERSON", "ORG"}:
        text = ent.text.strip()
        if "\n" in text or "   " in text:  # spans crossing lines / table cells
            return False
        key = re.sub(r"^(the|this)\s+", "", text.lower()).rstrip(".:")
        if key in ENTITY_STOPLIST or len(key) < 2 or key.endswith(" agreement"):
            return False
    return True


def add_entity_ruler(nlp: Language) -> None:
    # Rule-based entities run BEFORE the statistical NER so patterns win
    ruler = nlp.add_pipe("entity_ruler", before="ner", config={"overwrite_ents": True})
    ruler.add_patterns(ENTITY_PATTERNS)


def build_matcher(nlp: Language) -> Matcher:
    m = Matcher(nlp.vocab)
    sep = {"TEXT": {"IN": [":", "-", "="]}, "OP": "?"}
    m.add("TOTAL", [[
        {"LOWER": {"IN": ["total", "amount", "balance"]}},
        {"LOWER": {"IN": ["due", "payable", "amount", "(incl.", "incl", "incl."]}, "OP": "?"},
        sep, _WS,
        {"ENT_TYPE": "MONEY", "OP": "+"},
    ]], greedy="LONGEST")
    m.add("DUE_DATE", [[
        {"LOWER": {"IN": ["due", "payment"]}},
        {"LOWER": {"IN": ["date", "by", "on"]}, "OP": "?"},
        sep, _WS,
        {"ENT_TYPE": "DATE", "OP": "+"},
    ]], greedy="LONGEST")
    return m
