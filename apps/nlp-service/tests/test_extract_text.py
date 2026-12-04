import pymupdf
import pytest

from app.pipeline.extract_text import NotAPdfError, ScannedPdfError, extract_text
from app.pipeline.process import process_document


def make_pdf(path, pages: list[str]):
    doc = pymupdf.open()
    for text in pages:
        page = doc.new_page()
        if text:
            page.insert_textbox(pymupdf.Rect(50, 50, 550, 800), text)
    doc.save(path)


def test_extracts_text_and_page_count(tmp_path):
    path = tmp_path / "a.pdf"
    make_pdf(path, ["Hello world. " * 10, "Second page text. " * 10])
    text, pages = extract_text(path)
    assert pages == 2
    assert "Hello world" in text and "Second page" in text


def test_rejects_non_pdf(tmp_path):
    path = tmp_path / "fake.pdf"
    path.write_bytes(b"<html>not a pdf</html>")
    with pytest.raises(NotAPdfError):
        extract_text(path)


def test_flags_scanned_pdf(tmp_path):
    path = tmp_path / "scan.pdf"
    make_pdf(path, [""])
    with pytest.raises(ScannedPdfError):
        extract_text(path)


def test_process_document_end_to_end(tmp_path):
    path = tmp_path / "inv.pdf"
    make_pdf(path, ["INVOICE\nInvoice No: INV-2024-0042\nBill To: Globex Corporation\n"
                    "Attn: John Smith\nSubtotal: $1,000.00\nTotal Due: $1,200.00\nDue Date: March 31, 2024"])
    r = process_document(path)
    assert r["doc_type"] == "invoice"
    assert r["fields"]["invoice_number"] == "INV-2024-0042"
    for e in r["entities"]:
        assert r["text"][e["start"]:e["end"]].strip() == e["text"]


def test_normalize_money_span():
    from app.pipeline.process import normalize_span
    text = "Qty 15    $846.47 total"
    start = text.index("15")
    s, e = normalize_span(text, "MONEY", start, text.index(" total"))
    assert text[s:e] == "$846.47"
    text2 = "Total: $1,200.00"
    s, e = normalize_span(text2, "MONEY", text2.index("1,200"), len(text2))
    assert text2[s:e] == "$1,200.00"
