import pytest

from app.services.chunker import chunk_pages
from app.services.pdf_processor import PDFError, extract_pages
from tests.conftest import PAGE_1, PAGE_2, PAGE_3, make_pdf


def test_extracts_text_page_by_page():
    pages = extract_pages(make_pdf([PAGE_1, PAGE_2, PAGE_3]))
    assert [p.page_number for p in pages] == [1, 2, 3]
    assert "Photosynthesis" in pages[0].text
    assert "Mitochondria" in pages[1].text
    assert "chromosomes" in pages[2].text.lower()


@pytest.mark.parametrize("data,message", [
    (b"", "empty"),
    (b"just some text, definitely not a pdf", "not a PDF"),
    (b"%PDF-1.4 this is broken garbage", "corrupted"),
])
def test_bad_files_raise_friendly_errors(data, message):
    with pytest.raises(PDFError) as err:
        extract_pages(data)
    assert message.lower() in str(err.value).lower()


def test_pdf_without_text_is_rejected():
    with pytest.raises(PDFError) as err:
        extract_pages(make_pdf([""]))
    assert "no readable text" in str(err.value).lower()


def test_password_protected_pdf_is_rejected():
    from io import BytesIO
    from pypdf import PdfReader, PdfWriter

    writer = PdfWriter()
    writer.append(PdfReader(BytesIO(make_pdf([PAGE_1]))))
    writer.encrypt("secret123")
    out = BytesIO()
    writer.write(out)
    with pytest.raises(PDFError) as err:
        extract_pages(out.getvalue())
    assert "password protected" in str(err.value).lower()


def test_chunks_keep_page_numbers_and_never_cross_pages():
    pages = extract_pages(make_pdf([PAGE_1, PAGE_2, PAGE_3]))
    chunks = chunk_pages(pages, chunk_size=300, overlap=60)
    assert len(chunks) > 3
    assert {c.page_number for c in chunks} == {1, 2, 3}
    page_text = {p.page_number: " ".join(p.text.split()) for p in pages}
    for c in chunks:
        # every chunk's words really come from the page it claims to be on
        assert " ".join(c.text.split()) in page_text[c.page_number]
        assert len(c.text) <= 300 + 60


def test_topic_comes_from_heading():
    pages = extract_pages(make_pdf([PAGE_1]))
    assert chunk_pages(pages)[0].topic == "Photosynthesis"
