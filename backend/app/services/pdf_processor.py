"""PDF text extraction (page by page).

Uses pure-Python ``pypdf`` by default so it runs reliably on Windows 11 even
when Smart App Control / Application Control blocks unsigned native DLLs.
If ``pymupdf`` is installed and allowed by the OS, it is used automatically.
"""
from dataclasses import dataclass
from io import BytesIO

try:
    import pymupdf  # type: ignore
except Exception:  # pragma: no cover - optional accelerator; may be blocked by OS policy
    pymupdf = None

from pypdf import PdfReader


class PDFError(Exception):
    """Raised for PDFs we cannot use. The message is safe to show to the user."""


@dataclass
class PageText:
    page_number: int  # 1-based, matches what a student sees in a PDF viewer
    text: str


def extract_pages(data: bytes) -> list[PageText]:
    if not data:
        raise PDFError("The uploaded file is empty.")
    if not data.lstrip()[:5] == b"%PDF-":
        raise PDFError("This file is not a PDF. Please upload a .pdf file.")

    if pymupdf is not None:
        return _extract_with_pymupdf(data)
    return _extract_with_pypdf(data)


def _extract_with_pymupdf(data: bytes) -> list[PageText]:
    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception:
        raise PDFError("This PDF is corrupted and could not be opened.")

    try:
        if doc.needs_pass:
            raise PDFError("This PDF is password protected. Please remove the password and try again.")
        pages: list[PageText] = []
        for index, page in enumerate(doc):
            try:
                text = page.get_text("text")
            except Exception:
                text = ""
            text = _clean(text)
            if text:
                pages.append(PageText(page_number=index + 1, text=text))
        if doc.page_count == 0:
            raise PDFError("This PDF has no pages.")
    finally:
        doc.close()

    if not pages:
        raise PDFError(
            "No readable text was found. The PDF may be a scanned image. "
            "Please upload a PDF with selectable text."
        )
    return pages


def _extract_with_pypdf(data: bytes) -> list[PageText]:
    try:
        reader = PdfReader(BytesIO(data))
    except Exception:
        raise PDFError("This PDF is corrupted and could not be opened.")

    if reader.is_encrypted:
        try:
            unlocked = reader.decrypt("")
        except Exception:
            unlocked = 0
        if not unlocked:
            raise PDFError("This PDF is password protected. Please remove the password and try again.")

    try:
        total = len(reader.pages)
    except Exception:
        raise PDFError("This PDF is corrupted and could not be opened.")

    if total == 0:
        raise PDFError("This PDF has no pages.")

    pages: list[PageText] = []
    for index, page in enumerate(reader.pages):
        try:
            text = page.extract_text() or ""
        except Exception:
            text = ""
        text = _clean(text)
        if text:
            pages.append(PageText(page_number=index + 1, text=text))

    if not pages:
        raise PDFError(
            "No readable text was found. The PDF may be a scanned image. "
            "Please upload a PDF with selectable text."
        )
    return pages


def page_total(data: bytes) -> int:
    if pymupdf is not None:
        doc = pymupdf.open(stream=data, filetype="pdf")
        try:
            return doc.page_count
        finally:
            doc.close()

    reader = PdfReader(BytesIO(data))
    if reader.is_encrypted:
        reader.decrypt("")
    return len(reader.pages)


def _clean(text: str) -> str:
    lines = [line.rstrip() for line in text.replace("\r", "\n").split("\n")]
    cleaned = "\n".join(lines)
    while "\n\n\n" in cleaned:
        cleaned = cleaned.replace("\n\n\n", "\n\n")
    return cleaned.strip()
