import json

import pytest

from app.database import SessionLocal
from app.deps import get_gen
from app.main import app
from app.services.generation import LLMGenerator
from app.services.llm.base import LLMProvider
from app import models


@pytest.fixture(autouse=True)
def _reset_overrides():
    yield
    app.dependency_overrides.clear()


def make_quiz(client, **kw):
    body = {"mcq_count": 4, "short_count": 2, **kw}
    resp = client.post("/api/quizzes/generate", json=body)
    assert resp.status_code == 201, resp.text
    return resp.json()


def correct_answers():
    """Read the right answers straight from the database (the API hides them until submit)."""
    db = SessionLocal()
    try:
        return {q.id: q.correct_answer for q in db.query(models.QuizQuestion).all()}
    finally:
        db.close()


# ------------------------------------------------------------------ quiz generation
def test_quiz_has_mcqs_with_four_options_and_hides_answers(client, uploaded):
    quiz = make_quiz(client)
    mcqs = [q for q in quiz["questions"] if q["qtype"] == "mcq"]
    shorts = [q for q in quiz["questions"] if q["qtype"] == "short"]
    assert len(mcqs) == 4 and len(shorts) == 2
    for q in mcqs:
        assert len(q["options"]) == 4 and len(set(q["options"])) == 4
        assert "correct_answer" not in q
    assert "correct_answer" not in client.get(f"/api/quizzes/{quiz['id']}").json()["questions"][0]


def test_every_question_is_backed_by_the_source_text(client, uploaded):
    make_quiz(client)
    db = SessionLocal()
    try:
        page_text = {c.page_number: c.text for c in db.query(models.Chunk).all()}
        questions = db.query(models.QuizQuestion).all()
        assert questions
        for q in questions:
            assert q.source_filename == "biology.pdf" and q.source_page in page_text
            assert q.topic and q.topic != "General"
            # the evidence sentence is copied from the cited page
            evidence = q.source_excerpt.replace("\n", " ")
            assert " ".join(evidence.split()) in " ".join(page_text[q.source_page].split())
            if q.qtype == "mcq":
                assert q.correct_answer in q.options
    finally:
        db.close()


def test_quiz_for_a_topic_only_uses_that_topic(client, uploaded):
    quiz = make_quiz(client, topic="DNA genes chromosomes", mcq_count=3, short_count=1)
    assert quiz["questions"] and {q["topic"] for q in quiz["questions"]} == {"Genetics and DNA"}


def test_quiz_without_documents_is_a_friendly_error(client):
    resp = client.post("/api/quizzes/generate", json={})
    assert resp.status_code == 422 and "upload" in resp.json()["detail"].lower()


def test_asking_for_zero_questions_is_rejected(client, uploaded):
    assert client.post("/api/quizzes/generate", json={"mcq_count": 0, "short_count": 0}).status_code == 422


class FakeProvider(LLMProvider):
    name = "fake"

    def __init__(self, reply):
        self.reply = reply

    def complete(self, system, prompt, json_mode=False):
        return self.reply


def test_unsupported_llm_questions_are_dropped(client, uploaded):
    bad = [
        {"type": "mcq", "question": "Who painted the Mona Lisa?", "options": ["Leonardo", "Monet", "Dali", "Picasso"],
         "answer": "Leonardo", "explanation": "Art.", "source": 1, "evidence": "Leonardo painted the Mona Lisa in Florence."},
        {"type": "mcq", "question": "What pigment absorbs sunlight in chloroplasts?",
         "options": ["Chlorophyll", "Keratin", "Insulin", "Melanin"], "answer": "Chlorophyll", "explanation": "Page 1.",
         "source": 1, "evidence": "Chlorophyll is the green pigment inside chloroplasts that absorbs sunlight."},
        {"type": "mcq", "question": "Broken: answer missing from options", "options": ["A", "B", "C", "D"], "answer": "E",
         "explanation": "", "source": 1, "evidence": "Chlorophyll is the green pigment inside chloroplasts that absorbs sunlight."},
    ]
    app.dependency_overrides[get_gen] = lambda: LLMGenerator(FakeProvider(json.dumps(bad)))
    quiz = make_quiz(client, topic="photosynthesis chlorophyll", mcq_count=3, short_count=0)
    assert [q["question"] for q in quiz["questions"]] == ["What pigment absorbs sunlight in chloroplasts?"]


def test_quiz_fails_cleanly_if_nothing_is_trustworthy(client, uploaded):
    junk = [{"type": "short", "question": "Invented?", "options": [], "answer": "Yes", "explanation": "", "source": 1,
             "evidence": "This sentence is not in the document at all."}]
    app.dependency_overrides[get_gen] = lambda: LLMGenerator(FakeProvider(json.dumps(junk)))
    resp = client.post("/api/quizzes/generate", json={"mcq_count": 1, "short_count": 1})
    assert resp.status_code == 422


# ------------------------------------------------------------------ scoring and mistakes
def test_perfect_score_and_result_details(client, uploaded):
    quiz = make_quiz(client)
    answers = correct_answers()
    result = client.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": answers}).json()
    assert result["score"] == result["total"] == 6 and result["percentage"] == 100.0
    assert all(r["is_correct"] and r["explanation"] and r["source"]["page"] for r in result["results"])


def test_wrong_and_blank_answers_lose_points_and_are_tracked(client, uploaded):
    quiz = make_quiz(client)
    answers = correct_answers()
    ids = [q["id"] for q in quiz["questions"]]
    answers[ids[0]] = "definitely wrong"
    del answers[ids[1]]  # left blank
    result = client.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": answers}).json()
    assert result["score"] == 4 and result["percentage"] == pytest.approx(66.7, abs=0.1)
    wrong = [r for r in result["results"] if not r["is_correct"]]
    assert len(wrong) == 2 and all(r["correct_answer"] for r in wrong)
    mistakes = client.get("/api/progress").json()["recent_mistakes"]
    assert len(mistakes) == 2


def test_short_answers_accept_correct_wording_not_gibberish(client, uploaded):
    quiz = make_quiz(client, mcq_count=0, short_count=2)
    answers = correct_answers()
    # a paraphrase containing the key words is accepted, while an off-topic answer is not
    good = {qid: ans + " (my own words)" for qid, ans in answers.items()}
    assert client.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": good}).json()["percentage"] == 100.0
    bad = {qid: "banana smoothie recipe" for qid in answers}
    assert client.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": bad}).json()["percentage"] == 0.0


def test_submitting_unknown_quiz(client):
    assert client.post("/api/quizzes/999/submit", json={"answers": {}}).status_code == 422


# ------------------------------------------------------------------ progress (persistent)
def test_progress_starts_empty_with_a_hint(client):
    p = client.get("/api/progress").json()
    assert p["quizzes_taken"] == 0 and p["history"] == [] and p["recommendations"]


def test_progress_tracks_weak_topics_and_persists_in_database(client, uploaded):
    quiz = make_quiz(client)
    client.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": {}})  # blank = all wrong
    client.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": correct_answers()})

    p = client.get("/api/progress").json()
    assert p["quizzes_taken"] == 2 and p["average_score"] == 50.0 and p["best_score"] == 100.0
    assert [h["percentage"] for h in p["history"]] == [0.0, 100.0]
    assert p["topics"] and all(t["total"] > 0 for t in p["topics"])
    assert p["latest_score"] == 100.0
    # Topic accuracy adds up all attempts: 1 wrong round + 1 perfect round = 50% -> still "weak" (< 60%).
    assert p["weak_topics"] and all(t["accuracy"] == 50.0 for t in p["topics"])

    # Data really lives in the database, not in memory: a brand-new session still sees it.
    db = SessionLocal()
    try:
        assert db.query(models.QuizAttempt).count() == 2
        assert db.query(models.AttemptAnswer).count() == 12
    finally:
        db.close()


def test_weak_topic_is_recommended_for_practice(client, uploaded):
    quiz = make_quiz(client)
    client.post(f"/api/quizzes/{quiz['id']}/submit", json={"answers": {}})
    p = client.get("/api/progress").json()
    assert p["weak_topics"], "all answers wrong -> weak topics expected"
    assert any("Practice" in r for r in p["recommendations"])
    assert p["topics"][0]["accuracy"] == 0.0 and p["topics"][0]["status"] == "weak"


def test_dashboard_summary(client, uploaded):
    d = client.get("/api/dashboard").json()
    assert d["documents"] == 1 and d["pages"] == 3 and d["recent_documents"][0]["filename"] == "biology.pdf"


# ------------------------------------------------------------------ flashcards
def test_flashcards_generate_flip_data_and_status(client, uploaded):
    resp = client.post("/api/flashcards/generate", json={"count": 6})
    assert resp.status_code == 201
    cards = resp.json()
    assert len(cards) == 6 and all(c["front"] and c["back"] and c["source_page"] and c["status"] == "new" for c in cards)

    card = cards[0]
    assert client.patch(f"/api/flashcards/{card['id']}", json={"status": "learned"}).json()["status"] == "learned"
    assert client.patch(f"/api/flashcards/{cards[1]['id']}", json={"status": "revise"}).status_code == 200
    assert client.patch(f"/api/flashcards/{card['id']}", json={"status": "nonsense"}).status_code == 422
    assert len(client.get("/api/flashcards?status=learned").json()) == 1
    assert client.get("/api/progress").json()["flashcards"] == {"new": 4, "learned": 1, "revise": 1, "total": 6}


def test_flashcards_are_not_duplicated(client, uploaded):
    first = client.post("/api/flashcards/generate", json={"count": 30}).json()
    again = client.post("/api/flashcards/generate", json={"count": 30})
    assert again.status_code == 422  # nothing new to create
    assert len(client.get("/api/flashcards").json()) == len(first)


def test_flashcard_delete_and_missing(client, uploaded):
    card = client.post("/api/flashcards/generate", json={"count": 2}).json()[0]
    assert client.delete(f"/api/flashcards/{card['id']}").status_code == 204
    assert client.patch(f"/api/flashcards/{card['id']}", json={"status": "learned"}).status_code == 404


# ------------------------------------------------------------------ learning companion
@pytest.mark.parametrize("mode", ["explain", "summary", "definitions", "revision", "exam"])
def test_every_learning_mode_is_grounded_with_sources(client, uploaded, mode):
    resp = client.post("/api/learn", json={"mode": mode, "topic": "photosynthesis"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["answerable"] is True and body["content"].startswith("###")
    assert body["sources"] and all(s["filename"] == "biology.pdf" and s["page"] == 1 for s in body["sources"])


def test_learning_unknown_topic_is_refused(client, uploaded):
    body = client.post("/api/learn", json={"mode": "explain", "topic": "quantum chromodynamics"}).json()
    assert body["answerable"] is False and body["sources"] == []


def test_invalid_learning_mode(client, uploaded):
    assert client.post("/api/learn", json={"mode": "poem", "topic": "dna"}).status_code == 422


def test_topics_list(client, uploaded):
    topics = {t["topic"] for t in client.get("/api/topics").json()}
    assert {"Photosynthesis", "Cellular Respiration", "Genetics and DNA"} <= topics
