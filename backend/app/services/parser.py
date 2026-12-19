"""Line-based clause classification for English demo tenders."""
import re
import pymupdf
import pytesseract
from PIL import Image

# label, synonyms, default weight, critical
FIELDS = {
    "GSTN": ("GSTN", r"GST(?:IN|N)?", 20, True),
    "PAN_MCA21": ("PAN / MCA21", r"PAN(?:\s*/\s*MCA21)?|MCA21", 20, True),
    "UDYAM": ("Udyam / MSME", r"UDYAM(?:\s*/\s*MSME)?|MSME", 10, False),
    "EPFO": ("EPFO", "EPFO", 10, False),
    "ESIC": ("ESIC", "ESIC", 10, False),
    "DIGILOCKER": ("DigiLocker", "DIGILOCKER", 10, False),
    "LOCAL_CONTENT": ("Local content", r"local[- ]content", 15, True),
    "OEM": ("OEM authorization", r"OEM authori[sz]ation", 5, False),
}


def lines(pdf, warnings):
    with pymupdf.open(stream=pdf, filetype="pdf") as doc:
        if doc.needs_pass or not 1 <= len(doc) <= 12:
            raise ValueError("Use an unlocked PDF with 1–12 pages")
        for i, page in enumerate(doc, 1):
            text, method = page.get_text(), "text"
            if len(text.strip()) < 12:
                method = "ocr"
                try:
                    scale = min(3, 2700 / max(page.rect.width, page.rect.height))
                    pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), colorspace=pymupdf.csGRAY)
                    text = pytesseract.image_to_string(
                        Image.frombytes("L", (pix.width, pix.height), pix.samples),
                        config="--psm 6", timeout=8)
                except (RuntimeError, OSError):
                    text = ""
                warnings.append(f"Page {i}: " + ("review OCR text" if text.strip() else "unreadable"))
            for raw in text.splitlines():
                yield i, " ".join(raw.split())[:500], method


def parse(pdf, document_id, tender):
    warnings, facts, rules = [], [], {}
    for page, line, method in lines(pdf, warnings):
        def add(key, value):
            facts.append(dict(field_name=key, value=value, page=page, document_id=document_id,
                              evidence_snippet=line, extraction_method=method,
                              confidence=0.75 if method == "ocr" else 0.95))

        if not tender and (name := re.match(r"(?:company|bidder)(?: name)?\s*:\s*(.+)", line, re.I)):
            add("COMPANY", name[1])
        for key, (label, pattern, weight, critical) in FIELDS.items():
            match = re.search(rf"\b(?:{pattern})\b", line, re.I)
            if not match:
                continue
            tail = line[match.end():]
            if key == "LOCAL_CONTENT":
                values = re.findall(r"(?<![\d.])[-+]?\d+(?:\.\d+)?(?=\s*%)", line)
                valid = len(values) == 1 and 0 <= float(values[0]) <= 100
                value = float(values[0]) if valid else "INVALID"
            elif key == "OEM":
                expiry = re.search(r"(?:until|through|expiry|till)\s*:?\s*(\d{4}-\d\d-\d\d)", tail, re.I)
                value = expiry[1] if expiry else "INVALID"
            else:
                ref = re.search(r"\bDEMO-[A-Z0-9-]+\b", tail.upper())
                value = ref[0] if ref else "INVALID"
            if not tender:
                add(key, value)
                continue
            if re.search(r"\b(optional|not required|exempt|maximum|at most|not mandatory)\b", line, re.I):
                warnings.append(f"Review excluded clause on p.{page}: {line}")
                continue
            if key == "LOCAL_CONTENT" and (value == "INVALID" or not re.search(
                    r"minimum|at least|no less than|>=|not less than", line, re.I)):
                warnings.append(f"Check threshold on p.{page}: {line}")
                continue
            if key in rules:
                warnings.append(f"Review repeated {label} clause on p.{page}: {line}")
                continue
            points = re.search(r"\bweight\s*:?\s*(\d+)", line, re.I)
            comparator, expected = ("active_match", "active")
            if key == "LOCAL_CONTENT":
                comparator, expected = ">=", value
            if key == "OEM":
                comparator, expected = ">=", "evaluation_date"
            rules[key] = dict(id=key, label=label, weight=int(points[1]) if points else weight,
                              critical=critical or bool(re.search(r"\bcritical\b", line, re.I)),
                              applicable=True, comparator=comparator, expected_value=expected,
                              source_page=page, source_snippet=line)
    if not tender and any("unreadable" in w for w in warnings):
        facts.append(dict(field_name="UNREADABLE", value="review", page=int(next(
            w.split()[1][:-1] for w in warnings if "unreadable" in w)), document_id=document_id,
            evidence_snippet="Page unavailable", confidence=0, extraction_method="ocr"))
    result = {"rules": list(rules.values())} if tender else {"facts": facts}
    return dict(document_id=document_id, warnings=warnings, **result)


def parse_bid(pdf, document_id):
    return parse(pdf, document_id, False)


def parse_tender(pdf, document_id):
    return parse(pdf, document_id, True)
