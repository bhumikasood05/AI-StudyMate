from tests.conftest import make_pdf


def test_health_reports_demo_mode(client):
    body = client.get("/api/health").json()
    assert body["status"] == "ok" and body["demo_mode"] is True and body["embeddings"] == "hashing"


def test_upload_list_get_delete(client, sample_pdf):
    resp = client.post("/api/documents", files={"file": ("biology.pdf", sample_pdf, "application/pdf")})
    assert resp.status_code == 201
    doc = resp.json()
    assert doc["filename"] == "biology.pdf" and doc["page_count"] == 3 and doc["chunk_count"] >= 3
    assert doc["word_count"] > 50

    assert [d["id"] for d in client.get("/api/documents").json()] == [doc["id"]]
    assert client.get(f"/api/documents/{doc['id']}").json()["filename"] == "biology.pdf"
    assert client.delete(f"/api/documents/{doc['id']}").status_code == 204
    assert client.get("/api/documents").json() == []
    assert client.get(f"/api/documents/{doc['id']}").status_code == 404


def test_rejects_non_pdf_extension(client):
    resp = client.post("/api/documents", files={"file": ("notes.txt", b"hello", "text/plain")})
    assert resp.status_code == 415


def test_rejects_fake_and_empty_pdfs(client):
    assert client.post("/api/documents", files={"file": ("a.pdf", b"not really a pdf", "application/pdf")}).status_code == 422
    assert client.post("/api/documents", files={"file": ("b.pdf", b"", "application/pdf")}).status_code == 422


def test_duplicate_upload_is_blocked(client, sample_pdf):
    client.post("/api/documents", files={"file": ("one.pdf", sample_pdf, "application/pdf")})
    again = client.post("/api/documents", files={"file": ("two.pdf", sample_pdf, "application/pdf")})
    assert again.status_code == 409


def test_deleting_document_removes_its_chunks_and_flashcards(client, uploaded):
    client.post("/api/flashcards/generate", json={"document_id": uploaded["id"], "count": 5})
    assert client.get("/api/flashcards").json()
    client.delete(f"/api/documents/{uploaded['id']}")
    assert client.get("/api/flashcards").json() == []
    answer = client.post("/api/chat", json={"question": "What is photosynthesis?"}).json()
    assert answer["answerable"] is False
