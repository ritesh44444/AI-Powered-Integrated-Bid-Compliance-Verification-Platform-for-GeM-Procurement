from datetime import datetime, timedelta
import json

import pytest
from app.schemas import Registry
from app.services import rules

KEYS = ["GSTN", "PAN_MCA21", "UDYAM", "EPFO", "ESIC", "DIGILOCKER", "DEBARMENT"]


@pytest.fixture(autouse=True)
def no_delay(monkeypatch):
    monkeypatch.setenv("DI_MOCK_DELAY", "0")


@pytest.mark.parametrize("key", KEYS)
def test_found(key):
    ref = next(iter(json.loads(rules.FIXTURE.read_text())[key]["records"]))
    out = rules.lookup(key, ref)
    Registry.model_validate(out)
    assert out["source"] == key and out["simulated"] is True and out["status"] == "FOUND"
    assert out["verified_fields"]["company"] and out["verified_fields"]["status"] == "active"
    assert datetime.fromisoformat(out["checked_at"]).utcoffset() == timedelta(0)


@pytest.mark.parametrize("key,ref,status", [
    ("GSTN", "DEMO-NOPE", "NOT_FOUND"), ("GSTN", "27ABCDE1234F1Z5", "NOT_FOUND"),
    ("GSTN", None, "NOT_FOUND"), ("OEM", "DEMO-X", "UNAVAILABLE"),
    ("GSTN", "DEMO-GSTN-C001", "UNAVAILABLE"), ("EPFO", "DEMO-EPFO-C100", "UNAVAILABLE")])
def test_not_verified(key, ref, status):
    out = rules.lookup(key, ref)
    assert (out["source"], out["simulated"], out["status"], out["verified_fields"]) == (key, True, status, {})


@pytest.mark.parametrize("ref", ["DEMO-GSTN-B", "DEMO-GSTN-B100"])
def test_mismatch_company_matches_demo_deck(ref):
    assert rules.lookup("GSTN", ref)["verified_fields"]["company"] == "Demo Delta Supply"


def test_retries_and_delay(monkeypatch):
    waits = []
    monkeypatch.delenv("DI_MOCK_DELAY")
    monkeypatch.setattr(rules, "sleep", waits.append)
    rules.lookup("GSTN", "DEMO-GSTN-C001")
    assert len(waits) == 3 and all(0.1 <= w <= 0.3 for w in waits)
    rules.lookup("GSTN", "DEMO-GSTN-A001")
    assert len(waits) == 4


def test_missing_fixture(monkeypatch, tmp_path):
    monkeypatch.setattr(rules, "FIXTURE", tmp_path / "absent.json")
    assert rules.lookup("GSTN", "DEMO-GSTN-A001")["status"] == "UNAVAILABLE"


def test_debarment_flag_and_unavailable():
    flagged = rules.lookup("DEBARMENT", "DEMO-DEBAR-FLAG")
    Registry.model_validate(flagged)
    assert flagged["status"] == "FOUND"
    assert flagged["verified_fields"]["status"] == "debarred"
    assert rules.lookup("DEBARMENT", "DEMO-DEBAR-UNAVAIL")["status"] == "UNAVAILABLE"
