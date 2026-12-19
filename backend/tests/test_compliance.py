from app.services import compliance
from app.services.scoring import summarize
import pytest


def evaluate(key, values):
    rule = dict(id=key, applicable=True, critical=True, label=key, weight=10, expected_value=50)
    facts = [dict(field_name=key, value=v) for v in values]
    return compliance.evaluate("Demo Cedar", "2026-12-19", [rule], facts)[0]


@pytest.mark.parametrize("values,status", [
    ([], "MISSING"), ([49.9], "FAIL"), ([50], "PASS"), ([65, 34], "UNKNOWN"),
    ([110], "UNKNOWN"), (["n/a"], "UNKNOWN")])
def test_percentage(values, status):
    assert evaluate("LOCAL_CONTENT", values)["status"] == status


@pytest.mark.parametrize("source", ["GSTN","PAN_MCA21","UDYAM","EPFO","ESIC","DIGILOCKER","DEBARMENT"])
def test_registry(source, monkeypatch):
    def lookup(key, ref):
        assert ref.startswith("DEMO-")
        if ref == "DEMO-OFFLINE":
            raise TimeoutError()
        return dict(source=key, simulated=True, status="FOUND",
                    verified_fields={"company":ref[5:],"status":"active"})
    monkeypatch.setattr(compliance, "lookup", lookup)
    assert evaluate(source, [])["status"] == "MISSING"
    assert evaluate(source, ["DEMO-OTHER"])["status"] == "FAIL"
    assert evaluate(source, ["INVALID"])["status"] == "UNKNOWN"
    out = evaluate(source, ["DEMO-OFFLINE"])
    assert out["registry"]["status"] == "UNAVAILABLE"
    assert summarize([out]) == dict(score=0, coverage=0, provisional=True, risk="HIGH")
    monkeypatch.setattr(compliance, "lookup", lambda k,r: dict(
        source=k, simulated=True, status="FOUND",
        verified_fields=dict(company=" Demo   Cedar ", status="active")))
    assert evaluate(source, ["DEMO-A"])["status"] == "PASS"


def test_debarment_triggers_escalation(monkeypatch):
    monkeypatch.setattr(compliance, "lookup", lambda k, r: dict(
        source=k, simulated=True, status="FOUND",
        verified_fields=dict(company="Demo Cedar", status="debarred")))
    out = evaluate("DEBARMENT", ["DEMO-DEBAR-FLAG"])
    assert out["status"] == "FAIL"
    assert "escalate" in out["recommendation"].lower()
    assert summarize([out])["risk"] == "HIGH"
