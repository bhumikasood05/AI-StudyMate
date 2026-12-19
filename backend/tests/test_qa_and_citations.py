from app import models
from app.database import SessionLocal
from app.services.generation import LLMGenerator, NOT_ENOUGH_INFO
from app.services.llm.base import LLMProvider
from app.deps import get_gen
from app.main import app


def ask(client, q):
    resp = client.post("/api/chat", json={"question": q})
    assert resp.status_code == 200, resp.text
    return resp.json()


def test_answer_is_grounded_and_cites_correct_page(client, uploaded):
    result = ask(client, "What is photosynthesis?")
    assert result["answerable"] is True
    assert "energy" in result["answer"].lower()
    assert result["sources"], "an answer must come with sources"
    top = result["sources"][0]
    assert top["filename"] == "biology.pdf"
    assert top["page"] == 1


def test_each_topic_cites_its_own_page(client, uploaded):
    assert ask(client, "Where is most energy from glucose produced?")["sources"][0]["page"] == 2
    assert ask(client, "How many chromosomes do humans have?")["sources"][0]["page"] == 3


def test_every_citation_matches_a_real_stored_passage(client, uploaded):
    result = ask(client, "What is cellular respiration?")
    db = SessionLocal()
    try:
        for src in result["sources"]:
            chunk = db.get(models.Chunk, src["chunk_id"])
            assert chunk is not None
            assert chunk.page_number == src["page"]
            assert chunk.document.filename == src["filename"]
            assert src["excerpt"].rstrip("…") in chunk.text
    finally:
        db.close()


def test_unsupported_question_is_refused_not_invented(client, uploaded):
    for question in ["What is the capital of Mars?", "Who won the football world cup in 1998?"]:
        result = ask(client, question)
        assert result["answerable"] is False
        assert result["sources"] == []
        assert result["answer"] == NOT_ENOUGH_INFO


def test_question_before_any_upload(client):
    result = ask(client, "What is photosynthesis?")
    assert result["answerable"] is False and "upload" in result["answer"].lower()


def test_chat_history_is_saved_and_can_be_cleared(client, uploaded):
    ask(client, "What is DNA?")
    history = client.get("/api/chat/history").json()
    assert [m["role"] for m in history] == ["user", "assistant"]
    assert history[1]["sources"]
    client.delete("/api/chat/history")
    assert client.get("/api/chat/history").json() == []


def test_blank_question_is_rejected(client, uploaded):
    assert client.post("/api/chat", json={"question": "   "}).status_code == 422


# ---- a "real" LLM provider is checked too: we fake one to prove the safety nets work
class FakeProvider(LLMProvider):
    name = "fake"

    def __init__(self, reply):
        self.reply = reply

    def complete(self, system, prompt, json_mode=False):
        return self.reply


def with_fake_llm(reply):
    app.dependency_overrides[get_gen] = lambda: LLMGenerator(FakeProvider(reply))


def teardown_function():
    app.dependency_overrides.clear()


def test_llm_hallucination_is_blocked_by_grounding_check(client, uploaded):
    with_fake_llm("Photosynthesis was discovered by aliens on Jupiter in 1850 using giant telescopes [1].")
    result = ask(client, "What is photosynthesis?")
    assert result["answerable"] is False and result["sources"] == []


def test_llm_good_answer_keeps_only_real_citations(client, uploaded):
    with_fake_llm("Photosynthesis is the process by which plants convert light energy into chemical energy [1] [42].")
    result = ask(client, "What is photosynthesis?")
    assert result["answerable"] is True
    assert result["sources"] and all(s["page"] == 1 for s in result["sources"][:1])
    assert len(result["sources"]) <= 5  # citation [42] does not exist, so it is ignored


def test_llm_saying_not_enough_info_is_respected(client, uploaded):
    with_fake_llm("NOT_ENOUGH_INFO")
    result = ask(client, "What is photosynthesis?")
    assert result["answerable"] is False
