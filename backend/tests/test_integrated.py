"""Run against the merged parser and simulated registries when available."""
from pathlib import Path
import os
import secrets

import pytest
from fastapi.testclient import TestClient
from app.main import app, parser
from app.services.compliance import lookup

DEMO = Path(__file__).resolve().parents[2] / "demo"


@pytest.mark.skipif(parser is None or lookup is None or not (DEMO / "tender.pdf").exists(),
                    reason="Requires merged document module and demo fixtures")
def test_uploaded_pdfs(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", os.getenv("TEST_DATABASE_URL", f"sqlite:///{tmp_path}/demo.db"))
    secret = secrets.token_hex()
    monkeypatch.setenv("OFFICER_PASSWORD", secret)
    with TestClient(app) as api:
        def post(route, **kwargs):
            res = api.post("/api/" + route, **kwargs)
            assert res.is_success, res.text
            return res.json()

        def upload(route, name):
            return post(route + "/documents", files={"file": (name, (DEMO / name).read_bytes())})

        token = post("auth/login", json=dict(username="officer", password=secret))
        api.headers["Authorization"] = "Bearer " + token["access_token"]
        tender = "tenders/" + post("tenders", json=dict(title="Demo", evaluation_date="2026-12-19"))["id"]
        rules = upload(tender, "tender.pdf")["rules"]
        assert api.put("/api/" + tender + "/rules", json={"rules": rules}).is_success
        for letter, company, score, coverage, risk in [
            ("A", "Demo Cedar Devices", 100, 100, "LOW"),
            ("B", "Demo River Office", 60, 95, "HIGH"),
            ("C", "Demo Sun Systems", 90, 90, "MEDIUM")
        ]:
            bid = "bidders/" + post(tender + "/bidders", json=dict(company_name=company))["id"]
            upload(bid, f"bid-{letter}.pdf")
            result = post(bid + "/verify")
            assert (result["score"], result["coverage"], result["risk"]) == (score, coverage, risk)
            assert sum(bool(c["registry"]) for c in result["checks"]) == 6
            if letter == "A":
                upload(bid, "conflict-A.pdf")
                assert post(bid + "/verify")["provisional"]
        assert api.get("/api/audit/verify").json()["valid"]
