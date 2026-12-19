"""Shared test setup. Tests use a throw-away database and the offline demo AI."""
import os
import tempfile
from pathlib import Path

_TMP = Path(tempfile.mkdtemp(prefix="studymate_test_"))
os.environ["DATABASE_URL"] = f"sqlite:///{_TMP / 'test.db'}"
os.environ["UPLOAD_DIR"] = str(_TMP / "uploads")
os.environ["EMBEDDING_BACKEND"] = "hashing"
os.environ["AI_PROVIDER"] = "mock"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402

PAGE_1 = """Photosynthesis

Photosynthesis is the process by which plants convert light energy into chemical energy stored in glucose. \
Chlorophyll is the green pigment inside chloroplasts that absorbs sunlight. \
The process takes place mainly in the leaves of green plants. \
Plants need carbon dioxide, water and sunlight to carry out photosynthesis. \
Oxygen is released as a by-product of photosynthesis. \
For example, a houseplant placed near a window grows toward the light because it needs sunlight."""

PAGE_2 = """Cellular Respiration

Cellular respiration is the process by which cells break down glucose to release usable energy. \
Mitochondria are the organelles where most of the energy from glucose is produced. \
The energy is stored in a molecule called ATP, which cells use to power their activities. \
Aerobic respiration requires oxygen, while anaerobic respiration does not require oxygen. \
Important: respiration happens in all living cells, both day and night."""

PAGE_3 = """Genetics and DNA

DNA is the molecule that carries the genetic instructions of living organisms. \
A gene is a section of DNA that contains the code for making one protein. \
Chromosomes are structures made of tightly coiled DNA found inside the nucleus of a cell. \
Humans have 46 chromosomes arranged in 23 pairs. \
Mutations are changes in the DNA sequence that can alter how a gene works."""


def _pdf_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def _wrap_lines(text: str, width: int = 85) -> list[str]:
    out: list[str] = []
    for raw in text.split("\n"):
        if not raw.strip():
            out.append("")
            continue
        words = raw.split()
        line = ""
        for word in words:
            if line and len(line) + 1 + len(word) > width:
                out.append(line)
                line = word
            else:
                line = f"{line} {word}".strip()
        if line:
            out.append(line)
    return out


def make_pdf(pages: list[str]) -> bytes:
    """Build a valid multi-page PDF 1.4 with selectable text in pure Python."""
    objects: list[bytes] = []

    def add_obj(body: bytes) -> int:
        objects.append(body)
        return len(objects)

    catalog_id = add_obj(b"")  # placeholder
    pages_id = add_obj(b"")    # placeholder
    font_id = add_obj(b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>")

    page_ids: list[int] = []
    for text in pages:
        lines = _wrap_lines(text)
        stream_parts = ["BT", "/F1 11 Tf", "50 760 Td", "14 TL"]
        for i, line in enumerate(lines):
            if i > 0:
                stream_parts.append("T*")
            if line:
                stream_parts.append(f"({_pdf_escape(line)}) Tj")
        stream_parts.append("ET")
        stream = "\n".join(stream_parts).encode("latin-1", errors="replace")
        content_id = add_obj(f"<< /Length {len(stream)} >>\nstream\n".encode("ascii") + stream + b"\nendstream")
        page_id = add_obj(
            f"<< /Type /Page /Parent {pages_id} 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 {font_id} 0 R >> >> /Contents {content_id} 0 R >>".encode("ascii")
        )
        page_ids.append(page_id)

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects[catalog_id - 1] = f"<< /Type /Catalog /Pages {pages_id} 0 R >>".encode("ascii")
    objects[pages_id - 1] = f"<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>".encode("ascii")

    buf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for idx, obj in enumerate(objects, start=1):
        offsets.append(len(buf))
        buf.extend(f"{idx} 0 obj\n".encode("ascii"))
        buf.extend(obj)
        buf.extend(b"\nendobj\n")

    xref_pos = len(buf)
    buf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    buf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        buf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    buf.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root {catalog_id} 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(buf)


@pytest.fixture(autouse=True)
def fresh_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield


@pytest.fixture()
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def sample_pdf() -> bytes:
    return make_pdf([PAGE_1, PAGE_2, PAGE_3])


@pytest.fixture()
def uploaded(client, sample_pdf):
    resp = client.post("/api/documents", files={"file": ("biology.pdf", sample_pdf, "application/pdf")})
    assert resp.status_code == 201, resp.text
    return resp.json()
