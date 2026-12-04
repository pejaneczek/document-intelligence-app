from app.pipeline.fields import extract_fields

INVOICE = """ACME Corp
INVOICE
Invoice No: INV-2024-0042
Invoice Date: March 1, 2024
Due Date: March 31, 2024
Bill To: Globex Ltd
Subtotal: $1,000.00
Tax (20%): $200.00
Total Due: $1,200.00
"""


def test_extracts_all_invoice_fields(nlp, matcher):
    fields = extract_fields(nlp(INVOICE), matcher)
    assert fields == {"invoice_number": "INV-2024-0042", "total": "$1,200.00", "due_date": "March 31, 2024"}


def test_total_prefers_total_due_over_subtotal(nlp, matcher):
    text = "Total: $50.00\nShipping: $5.00\nAmount Due: $55.00"
    assert extract_fields(nlp(text), matcher)["total"] == "$55.00"


def test_regex_fallback_for_suffix_currency(nlp, matcher):
    fields = extract_fields(nlp("Invoice # 2024/118\nBalance Due: 4,210.50 EUR\nPayment Due: 2024-05-01"), matcher)
    assert fields["invoice_number"] == "2024/118"
    assert "4,210.50" in fields["total"]
    assert fields["due_date"] == "2024-05-01"


def test_missing_fields_are_omitted(nlp, matcher):
    assert extract_fields(nlp("Thank you for your business."), matcher) == {}


def test_day_month_year_due_date_split_by_ner(nlp, matcher):
    # en_core_web_sm tags "30" as CARDINAL and "October 2026" as DATE; the regex fallback must catch it
    text = "Invoice Date: 01 October 2026\nPayment Due: 30 October 2026\n\nBill To:\nX"
    assert extract_fields(nlp(text), matcher)["due_date"] == "30 October 2026"
