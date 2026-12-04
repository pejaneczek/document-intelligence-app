from pathlib import Path

import pymupdf


class NotAPdfError(ValueError):
    pass


class ScannedPdfError(ValueError):
    """Raised when a PDF has (almost) no text layer. OCR is planned for v2."""


def is_pdf(path: str | Path) -> bool:
    """Check the magic bytes, not the extension. The header may follow some junk bytes."""
    with open(path, "rb") as f:
        head = f.read(1024)
    return b"%PDF-" in head


def extract_text(path: str | Path, min_chars_per_page: int = 50) -> tuple[str, int]:
    if not is_pdf(path):
        raise NotAPdfError("File is not a valid PDF")
    try:
        doc = pymupdf.open(path)
    except Exception as e:  # corrupted / encrypted files
        raise NotAPdfError(f"Could not open PDF: {e}") from e

    with doc:
        if doc.needs_pass:
            raise NotAPdfError("PDF is password protected")
        pages = [page.get_text("text", sort=True) for page in doc]
        page_count = len(doc)

    text = "\n".join(pages).strip()
    if page_count == 0 or len(text) < min_chars_per_page * page_count:
        raise ScannedPdfError(
            f"Only {len(text)} characters of text found in {page_count} page(s); "
            "this looks like a scanned PDF (OCR is not enabled yet)"
        )
    return text, page_count
