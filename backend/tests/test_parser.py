from pathlib import Path

import pymupdf
import pytest
from app.schemas import BidUpload, TenderUpload
from app.services import parser
from app.services.compliance import evaluate
from app.services.scoring import summarize

DEMO = Path(__file__).resolve().parents[2] / "demo"


@pytest.fixture(autouse=True)
def no_delay(monkeypatch):
    monkeypatch.setenv("DI_MOCK_DELAY", "0")


def make_pdf(*pages):
    with pymupdf.open() as doc:
        for text in pages:
            doc.new_page().insert_text((50, 60), text, fontsize=9)
        return doc.tobytes()


def bid(*pages):
    out = parser.parse_bid(make_pdf(*pages), "doc")
    BidUpload.model_validate(out)
    return out


def values(out, name):
    return [f["value"] for f in out["facts"] if f["field_name"] == name]


def tender(*pages):
    out = parser.parse_tender(make_pdf(*pages), "doc")
    TenderUpload.model_validate(out)
    return {r["id"]: r for r in out["rules"]}, out["warnings"]


def demo_rules():
    return parser.parse_tender((DEMO / "tender.pdf").read_bytes(), "tender")


def test_demo_tender():
    out = demo_rules()
    TenderUpload.model_validate(out)
    rules = {r["id"]: r for r in out["rules"]}
    assert {k: r["weight"] for k, r in rules.items()} == dict(
        GSTN=20, PAN_MCA21=20, UDYAM=10, EPFO=10, ESIC=10, DIGILOCKER=10, DEBARMENT=10, LOCAL_CONTENT=15, OEM=5)
    assert {k for k, r in rules.items() if r["critical"]} == {"GSTN", "PAN_MCA21", "DEBARMENT", "LOCAL_CONTENT"}
    assert not rules["DEBARMENT"]["applicable"]
    assert all(r["applicable"] for k, r in rules.items() if k != "DEBARMENT")
    assert rules["LOCAL_CONTENT"]["expected_value"] == 50
    assert rules["LOCAL_CONTENT"]["source_page"] == rules["OEM"]["source_page"] == 2
    assert "at least 50%" in rules["LOCAL_CONTENT"]["source_snippet"]


def test_debarment_tender_and_bid():
    rules, _ = tender("Bidder must not be debarred or blacklisted and must provide debarment clearance.")
    assert rules["DEBARMENT"]["applicable"] and rules["DEBARMENT"]["critical"]
    out = bid("Company: Demo Watchlist Traders\nDebarment clearance: DEMO-DEBAR-FLAG")
    assert values(out, "DEBARMENT") == ["DEMO-DEBAR-FLAG"]
    checks = evaluate("Demo Watchlist Traders", "2026-12-19", [rules["DEBARMENT"]], out["facts"])
    assert checks[0]["status"] == "FAIL"
    assert "escalate" in checks[0]["recommendation"].lower()
    assert summarize(checks)["risk"] == "HIGH"


@pytest.mark.parametrize("folder,company,expected,problems", [
    ("bidder_a", "Alpha Demo Systems Pvt Ltd", (100, 100, "LOW", False), {}),
    ("bidder_b", "Demo Technologies Pvt Ltd", (60, 95, "HIGH", False),
     {"GSTN": "FAIL", "LOCAL_CONTENT": "FAIL", "OEM": "MISSING"}),
    ("bidder_c", "Gamma Demo Supplies Pvt Ltd", (80, 80, "HIGH", True), {"GSTN": "UNKNOWN"})])
def test_demo_bids(folder, company, expected, problems):
    facts = []
    for path in sorted((DEMO / folder).glob("*.pdf")):
        out = parser.parse_bid(path.read_bytes(), path.stem)
        BidUpload.model_validate(out)
        assert out["warnings"] == []
        facts += out["facts"]
    for fact in facts:
        assert str(fact["value"]) in fact["evidence_snippet"] and fact["extraction_method"] == "text"
        assert "FICTIONAL - DEMO" not in fact["evidence_snippet"]
    checks = evaluate(company, "2026-12-19", demo_rules()["rules"], facts)
    assert {c["rule"]["id"]: c["status"] for c in checks if c["status"] not in {"PASS", "NOT_APPLICABLE"}} == problems
    result = summarize(checks)
    assert (result["score"], result["coverage"], result["risk"], result["provisional"]) == expected


def test_scanned_sample():
    out = parser.parse_bid((DEMO / "scanned_sample.pdf").read_bytes(), "scan")
    BidUpload.model_validate(out)
    assert values(out, "COMPANY") == ["Alpha Demo Systems Pvt Ltd"]
    assert values(out, "GSTN") == ["DEMO-GSTN-A001"]
    assert all(f["extraction_method"] == "ocr" for f in out["facts"])


def test_ocr_result_is_marked(monkeypatch):
    monkeypatch.setattr(parser, "_ocr", lambda image: "Legal Name: Demo Cedar\nGSTIN Ref: DEMO-GSTN-A001\n")
    out = parser.parse_bid((DEMO / "scanned_sample.pdf").read_bytes(), "scan")
    assert values(out, "GSTN") == ["DEMO-GSTN-A001"] and values(out, "COMPANY") == ["Demo Cedar"]
    assert {(f["confidence"], f["extraction_method"]) for f in out["facts"]} == {(0.72, "ocr")}


def test_ocr_failure_is_unreadable(monkeypatch):
    def fail(image):
        raise RuntimeError("timeout")
    monkeypatch.setattr(parser, "_ocr", fail)
    raw = (DEMO / "scanned_sample.pdf").read_bytes()
    out = parser.parse_bid(raw, "scan")
    BidUpload.model_validate(out)
    assert values(out, "UNREADABLE") and out["warnings"]
    checks = evaluate("Demo Cedar", "2026-12-19", demo_rules()["rules"], out["facts"])
    assert {c["status"] for c in checks if c["rule"]["applicable"]} == {"UNKNOWN"}
    assert parser.parse_tender(raw, "scan")["rules"] == []


@pytest.mark.parametrize("raw", [b"", b"%PDF-1.4 broken", b"not a pdf", b"%PDF" + b"0" * parser.MAX_BYTES])
def test_bad_bytes(raw):
    out, rules = parser.parse_bid(raw, "x"), parser.parse_tender(raw, "x")
    BidUpload.model_validate(out)
    assert out["warnings"] and values(out, "UNREADABLE")
    assert rules["warnings"] and rules["rules"] == []


def test_encrypted_and_blank_and_long(monkeypatch):
    monkeypatch.setattr(parser, "MAX_PAGES", 20)
    with pymupdf.open() as doc:
        doc.new_page()
        locked = doc.tobytes(encryption=pymupdf.PDF_ENCRYPT_AES_256, user_pw="a", owner_pw="b")
    assert "password" in parser.parse_bid(locked, "x")["warnings"][0]
    assert parser.parse_bid(make_pdf(""), "x")["warnings"]
    out = bid(*["Nothing relevant is written on this page at all."] * 21)
    assert values(out, "UNREADABLE") and "first 20 of 21" in out["warnings"][0]


@pytest.mark.parametrize("text,name,expected", [
    ("GSTIN Ref: 27ABCDE1234F1Z5 issued to bidder", "GSTN", ["INVALID"]),
    ("GSTIN Ref: demo-gstn-a001 issued to bidder", "GSTN", ["INVALID"]),
    ("GSTIN Ref: Not provided by this bidder", "GSTN", []),
    ("PAN:\nUdyam Registration No: DEMO-UDYAM-A001", "PAN_MCA21", []),
    ("Our tax registration is DEMO-GSTN-A001. Thank you.", "GSTN", ["DEMO-GSTN-A001"]),
    ("Local content: 62.5% of the offered product", "LOCAL_CONTENT", [62.5]),
    ("Local content: 140% of the offered product", "LOCAL_CONTENT", ["INVALID"]),
    ("The goods offered have a local content of 62 percent.", "LOCAL_CONTENT", [62]),
    ("The tender needs a minimum local content of 50% here.", "LOCAL_CONTENT", []),
    ("We declare that our printers have a local content of 62%.", "LOCAL_CONTENT", [62]),
    ("Local content: 62% against the required 50%", "LOCAL_CONTENT", [62]),
    # Policy wording from a real scanned tender; it once passed as a 50% declaration.
    ("a. Class-I local suppliers offering items with equal to more than 50% local content", "LOCAL_CONTENT", []),
    ("Class-II local supplier means a supplier whose goods have local content of 20%", "LOCAL_CONTENT", []),
    ("Suppliers with 50% local content get purchase preference.", "LOCAL_CONTENT", []),
    ("Local content: 50% or more", "LOCAL_CONTENT", []),
    ("Local content: 50% (minimum)", "LOCAL_CONTENT", []),
    ("OEM authorization letter\nValid until: 31/03/2027", "OEM", ["2027-03-31"]),
    ("OEM authorization letter\nValid until: 31 March 2027", "OEM", ["2027-03-31"]),
    ("OEM authorization letter\nValid from 2026-01-01 to 2027-03-31", "OEM", ["2027-03-31"]),
    ("OEM authorization letter\nValid until: 2027-13-45", "OEM", ["INVALID"]),
    ("OEM authorization is enclosed. Our offer is valid until 2027-01-31.", "OEM", []),
    ("OEM authorization follows.\nGST registration certificate\nValid until: 2027-01-31", "OEM", []),
    ("GST registration certificate\nValid until: 2027-01-31", "OEM", []),
    ("Bidder Name: Demo  Cedar Pvt. Ltd.\nSubject: office equipment", "COMPANY", ["Demo Cedar Pvt. Ltd."]),
    ("Company: Demo Cedar Devices\nSubject: office equipment", "COMPANY", ["Demo Cedar Devices"]),
    ("OEM Company Name: Demo Printers\nSubject: office equipment", "COMPANY", []),
])
def test_bid_extraction(text, name, expected):
    assert values(bid(text), name) == expected


def test_conflicts_are_kept():
    assert values(bid("Local content: 62% for printers", "Local content: 35% for printers"), "LOCAL_CONTENT") == [62, 35]


def test_partial_tender():
    rules, warnings = tender("1. The bidder must hold an active GST registration.\n"
                             "2. EPFO registration is not required for this tender.\n"
                             "3. Goods must meet the local content norms of the department.")
    assert {k for k, r in rules.items() if r["applicable"]} == {"GSTN", "LOCAL_CONTENT"}
    assert rules["OEM"]["source_page"] is None and any(w.startswith("OEM: no matching") for w in warnings)
    assert any("EPFO: clause says it is not required" in w for w in warnings)
    assert any("no clear threshold" in w for w in warnings)
    assert rules["LOCAL_CONTENT"]["expected_value"] == "UNSET"


@pytest.mark.parametrize("text,applicable,warned", [
    ("1. Udyam registration is optional.", False, True),
    ("1. Udyam registration certificate (optional)", False, True),
    ("1. Udyam. Registration is optional for this tender.", False, True),
    ("1. Udyam registration shall not be mandatory.", False, True),
    ("1. Udyam certificate must be submitted. A hard copy is optional.", True, True),
    ("1. Udyam certificate must be submitted with any optional accessories list.", True, False)])
def test_optional_requirements(text, applicable, warned):
    rules, warnings = tender(text + "\n2. The bidder must hold an active GST registration.")
    assert rules["UDYAM"]["applicable"] is applicable and rules["UDYAM"]["source_page"] == 1
    assert any(w.startswith("UDYAM:") for w in warnings) is warned
    assert rules["GSTN"]["applicable"]


@pytest.mark.parametrize("text,expected", [
    ("1. A 30% advance is paid. Local content must be not less than 40 per cent.", 40),
    ("Minimum local content: 45%, weight 15, critical", 45),
    ("1. Local content of 60% or more is required from every bidder.", 60),
    ("1. Local content: Class-I at least 50%, Class-II at least 20% is required.", 50)])
def test_thresholds(text, expected):
    assert tender(text)[0]["LOCAL_CONTENT"]["expected_value"] == expected


@pytest.mark.parametrize("letter,company,percent,oem,expected", [
    ("A", "Demo Cedar Devices", 65, True, (100, 100, "LOW")),
    ("B", "Demo River Office", 35, False, (60, 95, "HIGH")),
    ("C", "Demo Sun Systems", 70, True, (90, 90, "MEDIUM"))])
def test_prototype_layout(letter, company, percent, oem, expected):
    """Documents in the style of demo/generate.py also work."""
    lines = ["Company: " + company] + [f"{key}: DEMO-{key}-{letter}" for key in
             ("GSTN", "PAN", "UDYAM", "EPFO", "ESIC", "DIGILOCKER")] + [f"Local content: {percent}%"]
    if oem:
        lines.append("OEM authorization valid until 2030-12-31")
    result = summarize(evaluate(company, "2026-12-19", demo_rules()["rules"], bid("\n".join(lines))["facts"]))
    assert (result["score"], result["coverage"], result["risk"]) == expected
