"""Question desk with a stand-in for Gemini: data access, read-only behaviour and failures."""
import json
from pathlib import Path

from fastapi.testclient import TestClient
import httpx
import pymupdf
import pytest

from app.main import app
from app.services import assistant

DEMO = Path(__file__).resolve().parents[2] / "demo" / "cases"


class Gemini:
    """Plays scripted turns. A turn is a (lookup, args) pair, answer text, or an httpx.Response."""

    def __init__(self, *turns):
        self.turns, self.sent = list(turns), []

    def __call__(self, url, headers, body):
        self.sent.append((url, headers, json.loads(json.dumps(body))))
        turn = self.turns.pop(0) if len(self.turns) > 1 else self.turns[0]
        if isinstance(turn, Exception):
            raise turn
        if isinstance(turn, httpx.Response):
            return turn
        half = len(turn) // 2
        parts = [dict(text=turn[:half]), dict(text=turn[half:])] if isinstance(turn, str) else [
            dict(text="Let me look. "), dict(functionCall=dict(name=turn[0], args=turn[1], id="c1"), thoughtSignature="sig")]
        return httpx.Response(200, text="".join(
            "data: " + json.dumps(dict(candidates=[dict(content=dict(role="model", parts=[p]))])) + "\r\n\r\n" for p in parts))

    def result(self, at=-1):
        return self.sent[at][2]["contents"][-1]["parts"][0]["functionResponse"]["response"]["result"]


@pytest.fixture
def api(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/a.db")
    monkeypatch.setenv("OFFICER_PASSWORD", "test-only")
    monkeypatch.setenv("DI_MOCK_DELAY", "0")
    monkeypatch.setenv("GEMINI_API_KEY", "fake-key")
    monkeypatch.delenv("GEMINI_MODEL", raising=False)
    monkeypatch.setattr(assistant.time, "sleep", lambda s: None)
    with TestClient(app) as client:
        token = client.post("/api/auth/login", json=dict(username="officer", password="test-only")).json()
        client.headers["Authorization"] = "Bearer " + token["access_token"]
        client.play = lambda *turns: (monkeypatch.setattr(assistant, "_post", g := Gemini(*turns)), g)[1]
        yield client


@pytest.fixture
def case(api):
    def up(route, name):
        reply = api.post(route, files=dict(file=("x.pdf", (DEMO / "cctv" / name).read_bytes(), "application/pdf")))
        assert reply.is_success, reply.text
        return reply.json()
    tender = api.post("/api/tenders", json=dict(title="CCTV case", evaluation_date="2026-12-19")).json()["id"]
    document = up(f"/api/tenders/{tender}/documents", "tender.pdf")
    assert "pages" not in document
    api.put(f"/api/tenders/{tender}/rules", json=dict(rules=document["rules"]))
    bidder = api.post(f"/api/tenders/{tender}/bidders", json=dict(company_name="Demo Drishti Cameras")).json()["id"]
    up(f"/api/bidders/{bidder}/documents", "bid_drishti.pdf")
    run = api.post(f"/api/bidders/{bidder}/verify").json()
    return dict(tender=tender, bidder=bidder, document=document["document_id"], run=run)


def ask(api, text="Why this score?", **more):
    return api.post("/api/assistant", json=dict(question=text, **more))


def test_sign_in_is_required(api):
    del api.headers["Authorization"]
    assert api.get("/api/assistant").status_code in (401, 403)
    assert ask(api).status_code in (401, 403)


def test_answers_from_the_bidder_record(api, case):
    gemini = api.play(("get_bidder", dict(bidder_id=case["bidder"])), "It scored **71.43**.")
    reply = ask(api, view="dashboard", history=[dict(role="user", text="Hi"), dict(role="assistant", text="Hello")])
    assert reply.json()["answer"] == "It scored **71.43**."
    assert reply.json()["sources"] == [dict(kind="bidder", id=case["run"]["id"], label="Demo Drishti Cameras", pages=[])]
    found = gemini.result()
    assert found["score"] == case["run"]["score"] and len(found["checks"]) == len(case["run"]["checks"])
    url, headers, first = gemini.sent[0]
    assert headers == {"x-goog-api-key": "fake-key"} and "fake-key" not in url and "fake-key" not in json.dumps(first)
    assert "Demo Drishti Cameras" in first["systemInstruction"]["parts"][1]["text"]
    assert [c["role"] for c in first["contents"]] == ["user", "model", "user"]
    # Gemini rejects a follow-up that loses its signature or call ID.
    call, answer = gemini.sent[1][2]["contents"][-2:]
    assert call["parts"][1]["thoughtSignature"] == "sig" and answer["parts"][0]["functionResponse"]["id"] == "c1"


@pytest.mark.parametrize("view, scope, label", [
    ("evidence", "one bidder", "Demo Drishti Cameras"), ("comparison", "one tender", "CCTV case"),
    ("dashboard", "all cases", None), ("audit", "all cases", None)])
def test_answers_about_what_is_on_screen(api, case, view, scope, label):
    gemini = api.play("Answer")
    reply = ask(api, view=view, tender_id=case["tender"], evaluation_id=case["run"]["id"], check_id="GSTN").json()
    data = json.loads(gemini.sent[0][2]["systemInstruction"]["parts"][1]["text"].split("\n", 1)[1])
    assert data["open_on_screen"]["scope"] == scope and data["workspace"]["total_bidders"] == 1
    assert [s["label"] for s in reply["sources"]] == ([label] if label else [])


def test_an_older_run_on_screen_is_the_one_discussed(api, case):
    api.post(f"/api/bidders/{case['bidder']}/verify")
    gemini = api.play("Answer")
    ask(api, view="evidence", evaluation_id=case["run"]["id"], check_id="GSTN")
    shown = json.loads(gemini.sent[0][2]["systemInstruction"]["parts"][1]["text"].split("\n", 1)[1])["open_on_screen"]
    assert shown["record"]["is_latest_run"] is False and len(shown["record"]["other_runs"]) == 1
    assert shown["highlighted_check"] == "GSTN"


def test_revised_bid_is_current_and_original_remains_available(api, case):
    original = case["bidder"]
    tender = case["tender"]
    revised = api.post(f"/api/tenders/{tender}/bidders", json=dict(
        company_name="Demo Drishti Cameras", replaces=original)).json()["id"]
    # A draft must not replace a completed verification in the assistant.
    records = assistant.Records(app.state.engine)
    assert records.overview()["tenders"][0]["bidders"][0]["id"] == original

    original_pdf = (DEMO / "cctv" / "bid_drishti.pdf").read_bytes()
    with pymupdf.open() as annex:
        annex.new_page().insert_text((72, 72), "Company: Demo Drishti Cameras")
        supplement = annex.tobytes()
    for filename, content in (("bid.pdf", original_pdf), ("annex.pdf", supplement)):
        upload = api.post(f"/api/bidders/{revised}/documents", files={"file": (filename, content)})
        assert upload.is_success
    assert api.post(f"/api/bidders/{revised}/verify").is_success

    records = assistant.Records(app.state.engine)
    overview = records.overview()
    assert overview["total_bidders"] == 1
    assert overview["tenders"][0]["bidders"][0]["id"] == revised
    assert records.get_bidder(original)["is_latest_run"] is False
    assert records.get_bidder(revised)["is_latest_run"] is True


def test_searches_and_reads_full_document_text(api, case):
    gemini = api.play(("search_documents", dict(query="local content minimum", case_id=case["tender"])),
                      ("read_pages", dict(document_id=case["document"], first_page=1, last_page=99)), "Page 1.")
    sources = ask(api).json()["sources"]
    hits = gemini.result(1)
    assert hits["excerpts"] and "local content" in " ".join(h["text"].lower() for h in hits["excerpts"])
    assert {h["document"] for h in hits["excerpts"]} == {"CCTV case, file 1"}
    assert 1 <= len(gemini.result(2)["pages"]) <= assistant.MAX_READ
    assert sources[0]["kind"] == "document" and sources[0]["pages"]


def test_nothing_is_written_even_when_the_model_tries(api, case):
    before = api.get("/api/workspace").json()
    gemini = api.play(("decide", dict(outcome="APPROVE")), ("__init__", dict(engine="x")),
                      ("get_bidder", dict(bidder_id="' OR 1=1")), ("get_bidder", dict(nonsense=1)),
                      ("get_ledger", dict(limit=5)), "Done.")
    assert ask(api, "Approve this bid").status_code == 200
    assert all("error" in gemini.result(i) for i in (1, 2, 3, 4))
    assert gemini.result(5)["chain_valid"] is True
    assert api.get("/api/workspace").json() == before
    assert "untrusted" in gemini.sent[0][2]["systemInstruction"]["parts"][0]["text"]


def test_endless_lookups_stop(api, case):
    gemini = api.play(("get_ledger", {}))
    assert ask(api).status_code == 502
    assert len(gemini.sent) == assistant.MAX_ROUNDS
    assert gemini.sent[-1][2]["toolConfig"]["functionCallingConfig"]["mode"] == "NONE"


@pytest.mark.parametrize("turn, code, words", [
    (httpx.Response(429), 429, "usage limit"),
    (httpx.Response(400, text="API_KEY_INVALID"), 502, "rejected the API key"),
    (httpx.Response(403), 502, "rejected the API key"),
    (httpx.Response(404), 502, "GEMINI_MODEL"),
    (httpx.Response(503), 503, "busy"),
    (httpx.Response(200, text='data: {"promptFeedback": {"blockReason": "SAFETY"}}\n\n'), 502, "no answer"),
    (httpx.ReadTimeout("slow"), 504, "too long"),
    (httpx.ConnectError("down"), 502, "Cannot reach"),
])
def test_failures_are_explained(api, turn, code, words):
    api.play(turn)
    reply = ask(api)
    assert reply.status_code == code and words in reply.json()["detail"]


@pytest.mark.parametrize("delay, code, calls", [("4s", 200, 2), ("3600s", 429, 1)])
def test_short_usage_limits_are_waited_out(api, delay, code, calls):
    limited = httpx.Response(429, json=dict(error=dict(details=[dict(retryDelay=delay)])))
    gemini = api.play(limited, "Answer")
    assert ask(api).status_code == code and len(gemini.sent) == calls


def events(api, text="Why?", **more):
    reply = api.post("/api/assistant/stream", json=dict(question=text, **more))
    assert reply.status_code == 200
    return [json.loads(line) for line in reply.text.splitlines()]


def test_answer_is_streamed_in_pieces(api, case):
    api.play(("get_bidder", dict(bidder_id=case["bidder"])), "It scored 71.43.")
    seen = events(api)
    restart = seen.index(dict(restart=True))
    assert dict(text="Let me look. ") in seen[:restart]
    assert seen[restart + 1] == dict(status="Reading the bidder's file…")
    assert [e["text"] for e in seen[restart:] if "text" in e] == ["It score", "d 71.43."]
    assert seen[-1]["sources"][0]["label"] == "Demo Drishti Cameras"


def test_streamed_failure_is_explained(api):
    api.play(httpx.Response(429))
    assert "usage limit" in events(api)[-1]["error"]
    del api.headers["Authorization"]
    assert api.post("/api/assistant/stream", json=dict(question="Hi")).status_code in (401, 403)


def test_without_a_key(api, monkeypatch):
    monkeypatch.setattr(assistant, "_setting", lambda name: "")
    assert api.get("/api/assistant").json() == dict(ready=False, model="gemini-helium")
    assert ask(api).status_code == 503 and "GEMINI_API_KEY" in ask(api).json()["detail"]


def test_question_limits(api):
    assert ask(api, "  ").status_code == 422
    assert ask(api, "x" * 1001).status_code == 422
