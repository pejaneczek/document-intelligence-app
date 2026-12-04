import pytest


def ents(nlp, text, label):
    return [e.text for e in nlp(text).ents if e.label_ == label]


@pytest.mark.parametrize("text", [
    "Invoice No: INV-2024-0042",
    "Invoice # INV-2024-0042",
    "Invoice #INV-2024-0042",
    "Invoice Number:\nINV-2024-0042",
    "INVOICE NO. INV-2024-0042",
])
def test_invoice_number_variants(nlp, text):
    found = ents(nlp, text, "INVOICE_NO")
    assert len(found) == 1
    assert found[0].endswith("INV-2024-0042")


def test_invoice_number_requires_digit(nlp):
    assert ents(nlp, "Invoice Date: today", "INVOICE_NO") == []
    assert ents(nlp, "INVOICE BILL TO ACME", "INVOICE_NO") == []


def test_iban_and_email(nlp):
    doc = nlp("Pay to IBAN DE89370400440532013000 or write to billing@example.com.")
    labels = {e.label_: e.text for e in doc.ents}
    assert labels["IBAN"] == "DE89370400440532013000"
    assert labels["EMAIL"] == "billing@example.com"


def test_model_entities(nlp):
    doc = nlp("John Smith signed the agreement with Microsoft Corporation on March 3, 2024 for $5,000.")
    labels = {e.label_ for e in doc.ents}
    assert {"PERSON", "ORG", "DATE", "MONEY"} <= labels
