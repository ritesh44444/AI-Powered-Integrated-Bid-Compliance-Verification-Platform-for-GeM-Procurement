"""Whole documents in, scored evaluation out, for the fictional tenders in demo/cases."""
from pathlib import Path

import pytest
from app.schemas import BidUpload, TenderUpload
from app.services import parser
from app.services.compliance import evaluate
from app.services.scoring import summarize

CASES = Path(__file__).resolve().parents[2] / "demo" / "cases"


@pytest.fixture(autouse=True)
def no_delay(monkeypatch):
    monkeypatch.setenv("DI_MOCK_DELAY", "0")


def rules_of(folder, name="tender.pdf"):
    out = parser.parse_tender((CASES / folder / name).read_bytes(), "t")
    TenderUpload.model_validate(out)
    return out["rules"]


@pytest.mark.parametrize("folder,applicable,local", [
    ("cctv", {"GSTN", "PAN_MCA21", "DEBARMENT", "LOCAL_CONTENT", "OEM"}, 50),
    ("security", {"GSTN", "PAN_MCA21", "EPFO", "ESIC", "DEBARMENT"}, "UNSET"),
    ("stationery", {"GSTN", "PAN_MCA21", "UDYAM", "LOCAL_CONTENT"}, 20),
    ("laptops", {"GSTN", "PAN_MCA21", "DIGILOCKER", "LOCAL_CONTENT", "OEM"}, 60),
    ("smart_classrooms", set(parser.REQUIREMENTS), 60)])
def test_tender(folder, applicable, local):
    rules = {r["id"]: r for r in rules_of(folder)}
    assert {k for k, r in rules.items() if r["applicable"]} == applicable
    assert rules["LOCAL_CONTENT"]["expected_value"] == local


@pytest.mark.parametrize("folder,company,files,expected,problems", [
    ("cctv", "Demo Netra Vision", ["bid_netra"], (100, 100, "LOW"), {}),
    ("cctv", "Demo Drishti Cameras", ["bid_drishti"], (71.43, 100, "HIGH"), {"LOCAL_CONTENT": "FAIL", "OEM": "FAIL"}),
    ("cctv", "Demo Watchlist Traders", ["bid_watchlist"], (85.71, 100, "HIGH"), {"DEBARMENT": "FAIL"}),
    ("security", "Demo Suraksha Services", ["bid_suraksha"], (100, 100, "LOW"), {}),
    ("security", "Demo Prahari Guards", ["bid_prahari"], (71.43, 85.71, "MEDIUM"), {"EPFO": "FAIL", "ESIC": "UNKNOWN"}),
    ("stationery", "Demo Kagaz Stationers", ["bid_kagaz"], (100, 100, "LOW"), {}),
    ("stationery", "Demo Lekhani Supplies", ["bid_lekhani", "bid_lekhani_annexure"], (30.77, 30.77, "HIGH"),
     {"GSTN": "UNKNOWN", "UDYAM": "MISSING", "LOCAL_CONTENT": "UNKNOWN"}),
    ("laptops", "Demo Ganak Computers", ["bid_ganak", "bid_ganak_gst"], (100, 100, "LOW"), {}),
    ("smart_classrooms", "Demo Vidya Infotech", ["bid"], (100, 100, "LOW"), {})])
def test_bid(folder, company, files, expected, problems):
    facts = []
    for name in files:
        out = parser.parse_bid((CASES / folder / f"{name}.pdf").read_bytes(), name)
        BidUpload.model_validate(out)
        facts += out["facts"]
    checks = evaluate(company, "2026-12-19", rules_of(folder), facts)
    result = summarize(checks)
    assert summarize(evaluate("any label", "2026-12-19", rules_of(folder), facts)) == result
    assert {c["rule"]["id"]: c["status"] for c in checks if c["status"] not in {"PASS", "NOT_APPLICABLE"}} == problems
    assert (result["score"], result["coverage"], result["risk"]) == expected


@pytest.mark.parametrize("letter,company,score,risk", [
    ("A", "Demo Cedar Devices", 100, "LOW"),
    ("B", "Demo River Office", 63.64, "HIGH"),
    ("C", "Demo Sun Systems", 90.91, "MEDIUM"),
])
def test_office_bids_can_be_checked_for_debarment(letter, company, score, risk):
    demo = CASES.parent
    tender = parser.parse_tender((demo / "tender.pdf").read_bytes(), "t")
    rules = tender["rules"]
    # Match the officer's explicit choice to apply the debarment rule.
    next(rule for rule in rules if rule["id"] == "DEBARMENT")["applicable"] = True
    bid = parser.parse_bid((demo / f"bid-{letter}.pdf").read_bytes(), "b")

    checks = evaluate(company, "2026-12-19", rules, bid["facts"])

    debarment = next(check for check in checks if check["rule"]["id"] == "DEBARMENT")
    assert debarment["status"] == "PASS"
    assert debarment["registry"]["verified_fields"]["company"] == company
    summary = summarize(checks)
    assert (summary["score"], summary["risk"]) == (score, risk)


@pytest.mark.parametrize("text,key", [
    ("If the bidder is an MSE OEM of the offered products, the turnover criteria would be relaxed.", "OEM"),
    ("Provident Fund (INR per day): 81.82", "EPFO"),
    ("EPFO Employees Provident Fund Organization", "EPFO"),
    ("The firm shall be liable to be blacklisted if it fails to supply the goods.", "DEBARMENT"),
    ("The invoice must be raised in the name of the consignee with GSTIN of the consignee.", "GSTN"),
    ("Purchase preference will be given to MSEs having valid Udyam Registration.", "UDYAM")])
def test_passing_mentions_are_not_requirements(text, key, monkeypatch):
    monkeypatch.setattr(parser, "_read", lambda pdf: ([(1, text + "\n\nThe bidder must submit PAN.", "text")], [], []))
    rules = {r["id"]: r for r in parser.parse_tender(b"", "t")["rules"]}
    assert not rules[key]["applicable"] and rules["PAN_MCA21"]["applicable"]


def test_doubled_words_are_repaired():
    line = "GSTGST registrationregistration certificatecertificate mustmust bebe enclosedenclosed withwith bidbid "
    assert parser._clean(line * 3).split()[:4] == ["GST", "registration", "certificate", "must"]
    assert parser._clean("Local content: 5050 of 1010") == "Local content: 5050 of 1010"


@pytest.mark.parametrize("seen,meant", [
    ("DEMO-GSTN-AO01", "DEMO-GSTN-A001"), ("DEMO-PAN-KI0I", "DEMO-PAN-K101"),
    ("DEMO-GSTN-A001", "DEMO-GSTN-A001"), ("DEMO-DEBAR-FLAG", "DEMO-DEBAR-FLAG")])
def test_ocr_reference_repair(seen, meant):
    assert parser._repair_ocr(seen) == meant


def test_ocr_page_limit(monkeypatch):
    import pymupdf
    monkeypatch.setattr(parser, "_ocr", lambda image: "Scanned page with some readable words")
    with pymupdf.open() as doc:
        for _ in range(parser.MAX_OCR_PAGES + 3):
            doc.new_page(width=60, height=60).draw_line((5, 5), (50, 50))
        out = parser.parse_bid(doc.tobytes(), "x")
    assert any(w.startswith("3 scanned pages from page 21 were not read") for w in out["warnings"])
