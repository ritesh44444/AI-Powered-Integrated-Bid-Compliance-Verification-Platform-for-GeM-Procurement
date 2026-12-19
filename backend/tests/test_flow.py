import os
import secrets
from pathlib import Path
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import update
from sqlalchemy.exc import DBAPIError
from app.main import app
from app import db

demo = Path(__file__).resolve().parents[2] / "demo"


def test_flow(tmp_path, monkeypatch):
    url = os.getenv("TEST_DATABASE_URL", f"sqlite:///{tmp_path}/test.db")
    monkeypatch.setenv("DATABASE_URL", url)
    password = secrets.token_hex()
    monkeypatch.setenv("OFFICER_PASSWORD", password)
    with TestClient(app) as client:
        def post(route, data=None):
            response = client.post("/api/" + route, json=data)
            assert response.is_success, response.text
            return response.json()

        def upload(route, name):
            response = client.post("/api/" + route + "/documents",
                                   files={"file": (name, (demo / name).read_bytes(), "application/pdf")})
            assert response.is_success, response.text
            return response.json()

        assert client.post("/api/evaluations/x/decision").status_code in (401,403)
        token = post("auth/login", dict(username="officer", password=password))["access_token"]
        client.headers["Authorization"] = "Bearer " + token
        tid = post("tenders", dict(title="Demo", evaluation_date="2026-12-19"))["id"]
        tender = "tenders/" + tid
        rules = upload(tender, "tender.pdf")["rules"]
        bid = "bidders/" + post(tender + "/bidders", dict(company_name="Demo Cedar Devices"))["id"]
        assert client.post("/api/" + bid + "/verify").status_code == 409
        assert client.put("/api/" + tender + "/rules", json=dict(rules=rules)).is_success
        upload(bid, "bid-A.pdf")
        upload(bid, "bid-A.pdf")
        first = post(bid + "/verify")
        assert first["score"] == 100
        path = "/api/evaluations/" + first["id"]
        decision = dict(outcome="APPROVE", reason="  ")
        assert client.post(path + "/decision", json=decision).status_code == 422
        decision["reason"] = "All eight requirements met"
        assert client.post(path + "/decision", json=decision).json()["officer"] == "officer"
        assert client.post(path + "/decision", json=decision).status_code == 409
        rules[6]["expected_value"] = 80
        assert client.put("/api/" + tender + "/rules", json=dict(rules=rules)).is_success
        assert post(bid + "/verify")["score"] == 85
        assert client.get(path).json() == first
        assert client.get(path + "/audit").json()["events"][-1]["action"] == "decision"
        assert client.get("/api/audit/verify").json()["valid"]
        with pytest.raises(DBAPIError), db.transaction(app.state.engine) as c:
            c.execute(update(db.events).values(actor="test"))
        if not os.getenv("TEST_DATABASE_URL"):
            # Deliberately corrupt only the disposable local test copy.
            with db.transaction(app.state.engine) as c:
                c.exec_driver_sql("DROP TRIGGER prevent_UPDATE")
                c.execute(update(db.events).values(actor="test"))
            assert not client.get("/api/audit/verify").json()["valid"]
