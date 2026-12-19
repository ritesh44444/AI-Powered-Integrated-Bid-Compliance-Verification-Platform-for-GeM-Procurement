from concurrent.futures import ThreadPoolExecutor
import os
import secrets
from types import SimpleNamespace
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.exc import DBAPIError
from app.main import app
from app import db, main

def parse_tender(raw, doc):
    rules = [dict(id=key, label=key, weight=weight, applicable=True, critical=True,
                  expected_value=value, comparator=">=", source_page=1, source_snippet=key)
             for key, weight, value in [("OEM", 85, "evaluation_date"), ("LOCAL_CONTENT", 15, 50)]]
    return dict(document_id=doc, rules=rules, warnings=[])


def parse_bid(raw, doc):
    facts = [dict(field_name=key, value=value, page=1, document_id=doc,
                  extraction_method="text", evidence_snippet=key, confidence=0.9)
             for key, value in [("OEM", "2030-12-31"), ("LOCAL_CONTENT", 65)]]
    return dict(document_id=doc, facts=facts, warnings=[])


def test_flow(tmp_path, monkeypatch):
    url = os.getenv("TEST_DATABASE_URL", f"sqlite:///{tmp_path}/test.db")
    monkeypatch.setenv("DATABASE_URL", url)
    monkeypatch.setattr(main, "parser", SimpleNamespace(parse_tender=parse_tender, parse_bid=parse_bid))
    password = secrets.token_hex()
    monkeypatch.setenv("OFFICER_PASSWORD", password)
    with TestClient(app) as client:
        def post(route, data=None):
            response = client.post("/api/" + route, json=data)
            assert response.is_success, response.text
            return response.json()

        def upload(route, name):
            response = client.post("/api/" + route + "/documents",
                                   files={"file": (name, b"%PDF-test-double", "application/pdf")})
            assert response.is_success, response.text
            return response.json()

        assert client.get("/api/workspace").status_code in (401,403)
        assert client.post("/api/evaluations/x/decision").status_code in (401,403)
        token = post("auth/login", dict(username="officer", password=password))["access_token"]
        client.headers["Authorization"] = "Bearer " + token
        tid = post("tenders", dict(title="Demo", evaluation_date="2026-12-19"))["id"]
        tender = "tenders/" + tid
        rules = upload(tender, "tender.pdf")["rules"]
        bid = "bidders/" + post(tender + "/bidders", dict(company_name="Demo Cedar Devices"))["id"]
        assert client.post("/api/" + bid + "/verify").status_code == 409
        invalid = [dict(rules[0], weight=-1), rules[1]]
        assert client.put("/api/" + tender + "/rules", json=dict(rules=invalid)).status_code == 422
        assert client.put("/api/" + tender + "/rules", json=dict(rules=rules)).is_success
        upload(bid, "bid-A.pdf")
        upload(bid, "bid-A.pdf")
        first = post(bid + "/verify")
        assert first["score"] == 100
        path = "/api/evaluations/" + first["id"]
        decision = dict(outcome="APPROVE", reason="  ")
        assert client.post(path + "/decision", json=decision).status_code == 422
        decision["reason"] = "Both requirements met"
        with ThreadPoolExecutor(max_workers=2) as pool:
            responses = list(pool.map(lambda _: client.post(path + "/decision", json=decision), range(2)))
        assert sorted(r.status_code for r in responses) == [200, 409]
        assert next(r for r in responses if r.is_success).json()["officer"] == "officer"
        assert client.post(path + "/decision", json=decision).status_code == 409
        rules[1]["expected_value"] = 80
        assert client.put("/api/" + tender + "/rules", json=dict(rules=rules)).is_success
        assert post(bid + "/verify")["score"] == 85
        assert client.get(path).json() == first
        assert client.get(path + "/audit").json()["events"][-1]["action"] == "decision"
        assert client.get("/api/audit/verify").json()["valid"]
        for outcome in ["REJECT", "CLARIFY"]:
            other = post(bid + "/verify")
            assert post(f"evaluations/{other['id']}/decision",
                        dict(outcome=outcome, reason="Below confirmed minimum"))["officer"] == "officer"
        assert client.get("/api/audit/verify").json()["valid"]
        journal = client.get("/api/workspace").json()["events"]
        assert [e["payload"]["outcome"] for e in journal if e["action"]=="decision"] == [
            "APPROVE", "REJECT", "CLARIFY"]
        with pytest.raises(DBAPIError), db.transaction(app.state.engine) as c:
            c.execute(update(db.events).where(db.events.c.subject == first["id"]).values(actor="test"))
        if not os.getenv("TEST_DATABASE_URL"):
            # Deliberately corrupt only the disposable local test copy.
            with db.transaction(app.state.engine) as c:
                c.exec_driver_sql("DROP TRIGGER prevent_UPDATE")
                c.execute(update(db.events).where(db.events.c.subject == first["id"]).values(actor="test"))
            assert not client.get("/api/audit/verify").json()["valid"]


def test_revision_history(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/revisions.db")
    monkeypatch.setattr(main, "parser", SimpleNamespace(parse_tender=parse_tender, parse_bid=parse_bid))
    password = secrets.token_hex()
    monkeypatch.setenv("OFFICER_PASSWORD", password)
    monkeypatch.setenv("OFFICER_USERNAME", "reviewer")
    with TestClient(app) as client:
        login = "/api/auth/login"
        assert client.post(login, json=dict(username="officer", password=password)).status_code == 401
        token = client.post(login, json=dict(username="reviewer", password=password)).json()["access_token"]
        client.headers["Authorization"] = "Bearer " + token
        def tender():
            return client.post("/api/tenders", json=dict(title="Tender", evaluation_date="2026-12-19")).json()
        def upload(path, content):
            return client.post(path + "/documents", files={"file": ("file.pdf", b"%PDF-" + content)})
        first, second = tender(), tender()
        assert first["reference"] != second["reference"]
        path = "/api/tenders/" + first["id"]
        rules = upload(path, b"tender").json()["rules"]
        assert upload("/api/tenders/" + second["id"], b"tender").status_code == 409
        assert client.put(path + "/rules", json=dict(rules=rules)).is_success
        def draft(name="Demo Cedar", replaces=None):
            return client.post(path + "/bidders", json=dict(company_name=name, replaces=replaces))
        bid = draft().json()["id"]
        original = "/api/bidders/" + bid
        upload(original, b"one")
        old = client.post(original + "/verify").json()["id"]
        assert draft(" DEMO   cedar ").status_code == 409
        revised = "/api/bidders/" + draft(replaces=bid).json()["id"]
        upload(revised, b"one")
        assert client.post(revised + "/verify").status_code == 409
        upload(revised, b"two")
        new = client.post(revised + "/verify").json()["id"]
        assert client.post(original + "/verify").status_code == 409
        def sign(key):
            return client.post("/api/evaluations/" + key + "/decision", json=dict(outcome="APPROVE", reason="Checked"))
        assert sign(old).status_code == 409
        assert sign(new).json()["officer"] == "reviewer"
        assert client.get("/api/audit/verify").json()["valid"]
        assert client.post("/api/auth/logout").is_success
        assert client.get("/api/workspace").status_code == 401
