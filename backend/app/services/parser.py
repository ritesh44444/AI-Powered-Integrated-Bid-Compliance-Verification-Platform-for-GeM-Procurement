"""Tender and bid PDF extraction: PyMuPDF text, Tesseract fallback, TF-IDF and regex.

Confidence values are heuristic, not calibrated probabilities. Anything that cannot be
read is reported through warnings and UNREADABLE facts. Nothing is guessed.
"""
from collections import Counter, OrderedDict, deque
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from difflib import SequenceMatcher
import hashlib
from io import BytesIO
import math
import os
from pathlib import Path
import re
from threading import Lock

import numpy as np
from PIL import Image, ImageFilter
import pymupdf
import pytesseract
from scipy.ndimage import maximum_filter1d, minimum_filter1d
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

MAX_BYTES = 10 * 1024 * 1024
MAX_PAGES = 200
MAX_OCR_PAGES = 20  # OCR takes seconds per page; selectable text takes milliseconds
OCR_CAP = f"only the first {MAX_OCR_PAGES} scanned pages are read"
MIN_TEXT = 30
OCR_DPI = 300
MAX_PIXELS = 25_000_000
OCR_TIMEOUT = 30
GRAINY = 1.5  # typical pixel noise: clean scans measure 0, phone photos 3 or more
RULE = 100  # pixels at 300 dpi: straight strokes this long are table lines, not letters
LOW_DPI = 140  # below this, misread characters become common
OCR_FACTOR = 0.8
LABELLED, UNLABELLED = 0.9, 0.7
CLAUSE_THRESHOLD = 0.4
# Pages are read side by side, so each Tesseract process should keep to one core.
os.environ.setdefault("OMP_THREAD_LIMIT", "1")
# MuPDF is not thread-safe and the API runs uploads in a thread pool.
_mupdf = Lock()

# id: (label, weight, critical, comparator, expected_value), weights from plan.md section 4
REQUIREMENTS = {
    "GSTN": ("GST registration", 20, True, "active_and_name_matches", "active"),
    "PAN_MCA21": ("PAN / MCA21 identity", 20, True, "active_and_name_matches", "active"),
    "UDYAM": ("Udyam registration", 10, False, "active_and_name_matches", "active"),
    "EPFO": ("EPFO registration", 10, False, "active_and_name_matches", "active"),
    "ESIC": ("ESIC registration", 10, False, "active_and_name_matches", "active"),
    "DIGILOCKER": ("DigiLocker document", 10, False, "active_and_name_matches", "active"),
    "DEBARMENT": ("Debarment / blacklist clearance", 10, True, "active_and_name_matches", "active"),
    # An officer must supply any missing threshold before applying this requirement.
    "LOCAL_CONTENT": ("Local content percentage", 15, True, ">=", "UNSET"),
    "OEM": ("OEM authorization", 5, False, ">=", "evaluation_date"),
}
SEEDS = {
    "GSTN": "bidder must hold active goods and services tax GST registration GSTIN certificate",
    "PAN_MCA21": "bidder must provide permanent account number PAN and MCA21 company incorporation identity",
    "UDYAM": "micro small medium enterprise MSME Udyam registration certificate must be submitted",
    "EPFO": "employees provident fund organisation EPFO registration and contribution compliance",
    "ESIC": "employees state insurance corporation ESIC registration and contribution compliance",
    "DIGILOCKER": "documents must be shared through DigiLocker with valid consent reference",
    "DEBARMENT": "bidder must not be debarred or blacklisted by any government agency debarment clearance",
    "LOCAL_CONTENT": "minimum percentage of local content make in india class-I local supplier declaration",
    "OEM": "original equipment manufacturer OEM authorization letter valid on evaluation date",
}
KEYWORDS = {key: re.compile(pattern) for key, pattern in {
    "GSTN": r"(?i:\bGST(?:IN|N)\b|\bGST (?:registration|certificate)|goods and services tax (?:registration|identification))",
    "PAN_MCA21": r"\bPAN\b(?![\s-]*(?i:india))|\bMCA(?:[\s-]?21)?\b|(?i:permanent account number)",
    "UDYAM": r"(?i:\bUdyam\b)",
    "EPFO": r"(?i:\bEPFO?\b|provident fund)",
    "ESIC": r"(?i:\bESIC?\b|state insurance)",
    "DIGILOCKER": r"(?i:\bDigi\s?Locker\b)",
    "DEBARMENT": r"(?i:\bdebar(?:ment|red)?\b|\bblacklist(?:ed|ing)?\b|\bnon[\s-]?debarment\b)",
    "LOCAL_CONTENT": r"(?i:\blocal[\s-]+content\b)",
    "OEM": r"(?i:\bOEM\b|original equipment manufacturer|manufacturer'?s? authori[sz]ation)",
}.items()}
# Real tenders word requirements more loosely than bids label their evidence.
TENDER_WORDS = {**KEYWORDS, **{key: re.compile(pattern) for key, pattern in {
    "GSTN": KEYWORDS["GSTN"].pattern + r"|\bGST (?i:documents?|details)\b|\b(?i:cop(?:y|ies) of) GST\b|\bGST\s*(?:,|/|&|and)\s*PAN\b|(?i:goods\s*(?:and|&)\s*ser\s?vices?\s+tax\s+registration)",
    "EPFO": KEYWORDS["EPFO"].pattern + r"|\bPF\b",
    "LOCAL_CONTENT": KEYWORDS["LOCAL_CONTENT"].pattern + r"|\bMII Compliance\b[^.]{0,40}\bYes\b",
    # "OEM" alone is everywhere (turnover relief, escalation contacts); only authorization is a requirement.
    "OEM": r"(?i:(?:\bOEMs?\b|original equipment manufacturer|\bmanufacturer)[^.;]{0,60}\bauthori[sz]"
           r"|\bauthori[sz]ation\b[^.;]{0,60}(?:\bOEMs?\b|original equipment|manufacturer))",
}.items()}}
# Wording that mentions a topic without asking the bidder for evidence of it.
NOISE = {key: re.compile(pattern, re.I) for key, pattern in {
    "GSTN": r"\binvoice\b(?!.*\b(?:registration|certificate)\b)|INR per day",
    "EPFO": r"INR per day",
    "ESIC": r"INR per day",
    "DEBARMENT": r"\b(?:liable|may|will|shall|can)\b(?:\s+(?!not\b)\w+){0,4}\s+(?:debar|blacklist)"
                 # Boilerplate from the Make in India order itself, not a condition on this bidder.
                 r"|\bdebar\w*[^.;]{0,60}\b(?:violation of this order|such other procuring entit)"
                 r"|\b(?:lead|leads|result|results)\s+(?:to|in)\b[^.;]{0,40}(?:debar|blacklist)",
    "LOCAL_CONTENT": r"\bMII Compliance\b[^.]{0,40}\bNo\b",
    "OEM": r"authori[sz]ed service provider",
}.items()}
# A short line must ask for something; "EPFO Employees Provident Fund Organization" is a glossary entry.
ASKS = re.compile(r"\b(?:shall|must|required|mandatory|should|need|registration|certificates?|cop(?:y|ies)|upload\w*|submit\w*|"
                  r"enclosed?|attach\w*|yes|norms|clearance|letter|form|valid)\b", re.I)
OEM_LETTER = re.compile(r"\b(?:OEM|manufacturer'?s?) authori[sz]ation|authori[sz]ation (?:certificate|form|letter)", re.I)
PREFERENCE = re.compile(r"purchase preference|credentials are validated|validated online|\bavail\b", re.I)
OBLIGATION = re.compile(r"\b(?:shall|must|required|mandatory|should|need to)\b", re.I)
WAIVED = re.compile(r"\bnot\s+(?:be\s+)?(?:required|applicable|mandatory|necessary)\b"
                    r"|\b(?:is|are|be|remains?)\s+(?:\w+\s+)?optional\b|\(optional\)|\boptional\s*[.;:]?$", re.I)
PERCENT = r"(\d+(?:\.\d+)?)\s*(?:%|per\s?cent\b)"
THRESHOLD = re.compile(
    rf"(?:at\s+least|minimum(?:\s+of)?|not\s+(?:be\s+)?less\s+than|>=|≥)\s*{PERCENT}"
    rf"|\bminimum\s+local[\s-]+content\b[^%.;\d]{{0,40}}{PERCENT}"
    rf"|{PERCENT}\s*(?:or\s+(?:more|above|higher)|and\s+above|minimum)", re.I)


# ---------------------------------------------------------------- page text

def _clean_scan(image):
    """Smooth grain and even out shadows; specks otherwise read as gibberish and slow OCR badly.

    Clean pages are returned untouched: smoothing them only blurs the characters.
    """
    image = image.convert("L")
    w, h = image.size
    middle = image.crop((w // 4, h // 4, w - w // 4, h - h // 4))
    smooth = np.asarray(middle.filter(ImageFilter.GaussianBlur(3)), np.float32)
    if np.median(np.abs(np.asarray(middle, np.float32) - smooth)) < GRAINY:
        return image
    image = image.filter(ImageFilter.GaussianBlur(1.5))
    small = image.resize((max(w // 16, 1), max(h // 16, 1)))
    paper = small.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.GaussianBlur(4)).resize(image.size)
    flat = np.asarray(image, np.float32) / np.maximum(np.asarray(paper, np.float32), 1) * 255
    flat[flat > 200] = 255
    return Image.fromarray(flat.clip(0, 255).astype("uint8"))


def _straighten(image):
    """Undo a small tilt: text lines give the sharpest row profile when they are level."""
    scale = 600 / max(image.size)
    if scale >= 1:
        return image
    small = np.asarray(image.resize((round(image.width * scale), round(image.height * scale)), Image.BOX), np.float32)
    ink = Image.fromarray(np.where(small < np.percentile(small, 75) * 0.8, 255, 0).astype("uint8"))

    def sharpness(angle):
        rows = np.asarray(ink.rotate(angle, Image.BILINEAR), np.float32)[30:-30].sum(axis=1)
        return float((np.diff(rows) ** 2).sum())
    coarse = max(range(-4, 5), key=sharpness)
    angle = max((coarse + step / 5 for step in range(-4, 5)), key=sharpness)
    # Sparse pages and drawings have no clear best angle: leave those alone.
    if abs(angle) < 0.3 or sharpness(angle) <= 1.1 * sharpness(0):
        return image
    return image.rotate(angle, Image.BICUBIC, fillcolor=255)


def _remove_rules(image):
    """Erase printed table lines. Tesseract takes ruled cells for pictures and skips the words inside."""
    pixels = np.array(image)
    ink = (pixels < min(200, np.percentile(pixels[::8, ::8], 75) * 0.8)).astype("uint8")
    lines = np.zeros_like(ink)
    for axis in (0, 1):  # vertical, then horizontal; no letter has a stroke this long
        run = maximum_filter1d(ink, 3, axis=1 - axis)  # allow for a slight slope
        run = maximum_filter1d(minimum_filter1d(run, RULE, axis=axis), RULE, axis=axis)
        solid = maximum_filter1d(minimum_filter1d(run, 15, axis=1 - axis), 17, axis=1 - axis)
        lines |= maximum_filter1d(run & (1 - solid), 3, axis=1 - axis)  # keep banners, stamps and photos
    pixels[lines > 0] = 255
    return Image.fromarray(pixels)


def _ocr(image):
    return pytesseract.image_to_string(image, lang="eng", timeout=OCR_TIMEOUT)


def _undouble(text):
    """Some PDFs fake bold by printing each word twice ("GSTGST registrationregistration")."""
    words = re.findall(r"[^\W\d_]{3,}", text)
    doubled = [w for w in words if len(w) >= 6 and w[:len(w) // 2] == w[len(w) // 2:]]
    if len(doubled) < 8 or len(doubled) < 0.15 * len(words):
        return text
    def half(m):
        word, middle = m.group(), len(m.group()) // 2
        return word[:middle] if len(word) % 2 == 0 and word[:middle] == word[middle:] else word
    return re.sub(r"\S{2,}", half, text)


def _clean(text):
    text = _undouble(text)
    text = text.translate(str.maketrans({"–": "-", "—": "-", "‑": "-", "’": "'", "\xa0": " "}))
    # The rotated demo watermark is extracted in pieces, possibly between a label and its value.
    return re.sub(r"(?m)^[ \t]*(?:(?:DEMO|FICTIONAL|-)[ \t]*)+$", "", text)


def _embedded_scan(doc, page):
    """The original image when it is the whole page: sharper than rendering it again, and faster."""
    images = page.get_image_info(xrefs=True)
    if len(images) != 1 or page.rotation or page.first_annot or page.first_widget:
        return None
    info = images[0]
    a, b, c, d, _, _ = info["transform"]
    edges = max(abs(x - y) for x, y in zip(info["bbox"], page.rect))
    if (not info["xref"] or a <= 0 or d <= 0 or abs(b) + abs(c) > 0.01 or edges > 0.03 * page.rect.width
            or info["width"] * info["height"] > 2 * MAX_PIXELS or page.get_cdrawings()
            or doc.xref_get_key(info["xref"], "Decode")[0] != "null"):
        return None
    data = doc.extract_image(info["xref"])
    if data.get("smask") or data.get("ext") not in ("jpeg", "png"):
        return None
    image = Image.open(BytesIO(data["image"]))  # header only; pixels are decoded by the worker
    return image if image.mode in ("L", "RGB") else None


def _page_content(doc, index):
    """Return (text, scan). scan is (image, target size) when the page needs OCR, otherwise None."""
    with _mupdf:
        page = doc[index]
        text = _clean(page.get_text("text", sort=True))
        if len("".join(text.split())) >= MIN_TEXT:
            return text, None
        area = page.rect.width * page.rect.height
        dpi = max(min(OCR_DPI, int(72 * (MAX_PIXELS / max(area, 1)) ** 0.5)), 1)
        size = max(round(page.rect.width * dpi / 72), 1), max(round(page.rect.height * dpi / 72), 1)
        try:
            image = None if text.strip() else _embedded_scan(doc, page)
        except Exception:  # unusual image: render the page instead
            image = None
        if image is None:
            pix = page.get_pixmap(dpi=dpi, colorspace=pymupdf.csGRAY)
            if pix.is_unicolor:
                return "", None  # genuinely blank page
            image = Image.frombytes("L", (pix.width, pix.height), pix.samples)
            size = image.size
        return text, (image, size)


def _read_scan(text, image, size):
    """Return (text, method, problem) for one scanned page. Runs in a worker thread."""
    try:
        image = image.convert("L")
        low, high = image.getextrema()
        if low == high:
            return "", "text", None
        if image.size != size:
            image = image.resize(size, Image.LANCZOS)
        scanned = _clean(_ocr(_remove_rules(_straighten(_clean_scan(image)))))
    except Exception as error:  # missing binary, timeout, engine failure: report, never crash
        return text, "text", f"OCR failed ({type(error).__name__})"
    if len("".join(scanned.split())) < 5:
        return text, "text", "OCR found no readable text"
    return scanned, "ocr", None


def _read_page(doc, index, ocr=True):
    """Return (text, method, problem) for one page."""
    text, scan = _page_content(doc, index)
    if not scan:
        return text, "text", None
    return _read_scan(text, *scan) if ocr else (text, "text", OCR_CAP)


def _worker_count():
    """Pages read at once. Small hosting plans report the whole machine's cores, so check their limits."""
    if os.getenv("OCR_WORKERS", "").isdigit():
        return max(1, int(os.environ["OCR_WORKERS"]))
    count = min(12, max(1, (os.cpu_count() or 2) - 1))
    try:
        memory = Path("/sys/fs/cgroup/memory.max").read_text().strip()
        if memory.isdigit():
            count = min(count, int(memory) // 300_000_000)
        quota, period = Path("/sys/fs/cgroup/cpu.max").read_text().split()
        if quota.isdigit():
            count = min(count, math.ceil(int(quota) / int(period)))
    except (OSError, ValueError):
        pass
    return max(1, count)


WORKERS = _worker_count()
_readers = ThreadPoolExecutor(WORKERS, thread_name_prefix="ocr")  # shared, so uploads queue fairly
_recent, _recent_lock, KEEP = OrderedDict(), Lock(), 16


def _scan_dpi(doc, index):
    """Resolution of the largest image on the page, or None."""
    with _mupdf:
        sizes = [72 * image["width"] / max(abs(image["bbox"][2] - image["bbox"][0]), 1)
                 for image in sorted(doc[index].get_image_info(), key=lambda i: pymupdf.Rect(i["bbox"]).get_area())]
    return round(sizes[-1]) if sizes else None


def _read(pdf):
    """Return (pages, problems, warnings). pages: (number, text, method); problems: (number, why).

    The same file read again, for example after a mistyped company name, comes from memory.
    """
    key = (hashlib.sha256(pdf).digest(), _ocr, MAX_PAGES, MAX_OCR_PAGES)
    with _recent_lock:
        found = _recent.get(key)
    if found is None:
        found = _read_pages(pdf)
        if found[0] and not found[1]:  # never remember a failure that may pass next time
            with _recent_lock:
                _recent[key] = found
                while len(_recent) > KEEP:
                    _recent.popitem(last=False)
    return tuple(list(part) for part in found)


def _read_pages(pdf):
    def broken(why):
        return [], [(1, why)], [f"Document could not be read: {why}"]

    if not pdf:
        return broken("empty file")
    if len(pdf) > MAX_BYTES:
        return broken("larger than 10 MB")
    doc = None
    try:
        with _mupdf:
            doc = pymupdf.open(stream=pdf, filetype="pdf")
            locked, count = doc.needs_pass, 0 if doc.needs_pass else doc.page_count
        if locked:
            return broken("password protected")
        if not count:
            return broken("no pages")
        pages, problems, warnings, scanned, skipped, blurry = [], [], [], 0, [], []
        results, waiting = [], deque()
        for index in range(min(count, MAX_PAGES)):
            try:
                text, scan = _page_content(doc, index)
                result = (text, "text", None)
                if scan and scanned >= MAX_OCR_PAGES:
                    skipped.append(index + 1)
                elif scan:
                    scanned += 1
                    while len(waiting) > WORKERS:  # keep only a few page images in memory
                        waiting.popleft().result()
                    result = _readers.submit(_read_scan, text, *scan)
                    waiting.append(result)
            except Exception as error:
                result = ("", "text", f"page error ({type(error).__name__})")
            results.append(result)
        for index, result in enumerate(results):
            text, method, problem = result if isinstance(result, tuple) else result.result()
            if text.strip():
                pages.append((index + 1, text, method))
            dpi = _scan_dpi(doc, index) if method == "ocr" else None
            if dpi and dpi < LOW_DPI:
                blurry.append(str(index + 1))
            if problem:
                problems.append((index + 1, problem))
                warnings.append(f"Page {index + 1} is unreadable: {problem}")
        if blurry:
            warnings.append(f"Page {', '.join(blurry)}: low-quality scan, so characters may be misread. "
                            "Check each value against the page, or request a clearer copy")
        if skipped:
            problems.append((skipped[0], OCR_CAP))
            warnings.append(f"{len(skipped)} scanned pages from page {skipped[0]} were not read: {OCR_CAP}")
        if count > MAX_PAGES:
            problems.append((MAX_PAGES + 1, f"only the first {MAX_PAGES} pages are read"))
            warnings.append(f"Only the first {MAX_PAGES} of {count} pages were read")
        if not pages and not problems:
            return broken("no text on any page")
        return pages, problems, warnings
    except Exception as error:
        return broken(f"invalid PDF ({type(error).__name__})")
    finally:
        if doc is not None:
            with _mupdf:
                doc.close()


# ------------------------------------------------------------------ tender

NUMBERED = re.compile(r"(?m)^\s*(?=(?:clause\s+)?\d+(?:(?:\.\d+)*[.)]|(?:\.\d+)+)\s+\S|[•▪●\uf0b7]\s*\S|\([a-z]\)\s)", re.I)


def _clauses(pages):
    """Split each page on clause numbers and bullets; split long clauses into sentences."""
    out = []
    for number, text, _ in pages:
        for block in NUMBERED.split(text):
            for paragraph in re.split(r"\n\s*\n", block):
                flat = " ".join(paragraph.split())
                parts = re.split(r"(?<=[.;])\s+(?=[A-Z])", flat) if len(flat) > 600 else [flat]
                out.extend((number, part) for part in parts if len(part) > 8)
    return out


def _match_clauses(clauses):
    """Best clause per key: TF-IDF cosine + keyword boost + obligation wording."""
    keys = list(SEEDS)
    texts = [text for _, text in clauses]
    vectors = TfidfVectorizer(stop_words="english", ngram_range=(1, 2), sublinear_tf=True)
    matrix = vectors.fit_transform([SEEDS[k] for k in keys] + texts)
    similar = cosine_similarity(matrix[len(keys):], matrix[:len(keys)])
    best = {}
    for column, key in enumerate(keys):
        for row, text in enumerate(texts):
            named = TENDER_WORDS[key].search(text)
            score = float(similar[row, column]) + (0.5 if named else 0)
            if score < CLAUSE_THRESHOLD or not named and (key == "OEM" or not OBLIGATION.search(text)):
                continue
            if len(text.split()) < 9 and not ASKS.search(text) and not THRESHOLD.search(text):
                continue
            if key == "OEM" and OEM_LETTER.search(text):
                score += 0.2
            if key in NOISE and NOISE[key].search(text):
                continue
            if key == "UDYAM" and PREFERENCE.search(text):
                score -= 0.4
            # Prefer a full requirement over a heading or passing mention.
            score += 0.2 * bool(OBLIGATION.search(text)) - 0.3 * (len(text.split()) < 6)
            if key == "LOCAL_CONTENT" and THRESHOLD.search(text):
                score += 0.3
            if key not in best or score > best[key][0]:
                best[key] = (score, *clauses[row])
    return best


def _waiver(text):
    """Return (waived, mixed). A clause that also states an obligation is mixed, not waived."""
    sentences = re.split(r"(?<=[.;])\s+", text)
    waived = [s for s in sentences if WAIVED.search(s)]
    binding = [s for s in sentences if OBLIGATION.search(s) and not WAIVED.search(s)]
    return bool(waived and not binding), bool(waived and binding)


def _number(text):
    value = float(text)
    return int(value) if value.is_integer() else value


def parse_tender(pdf: bytes, document_id: str) -> dict:
    """Extract the requirement rules. An unreadable tender yields no rules."""
    pages, _, warnings = _read(pdf)
    clauses = _clauses(pages)
    if not clauses:
        return dict(document_id=document_id, rules=[],
                    warnings=warnings or ["No requirement text found"], pages=pages)
    matches = _match_clauses(clauses)
    rules = []
    for key, (label, weight, critical, comparator, expected) in REQUIREMENTS.items():
        _, page, text = matches.get(key, (0, None, ""))
        applicable = page is not None
        waived, mixed = _waiver(text)
        if key == "UDYAM" and PREFERENCE.search(text):
            applicable = False
            warnings.append("UDYAM: only mentioned for the optional MSE preference, marked not applicable. Please confirm")
        elif not applicable:
            warnings.append(f"{key}: no matching clause found, marked not applicable")
        elif waived:
            applicable = False
            warnings.append(f"{key}: clause says it is not required, marked not applicable. Please confirm")
        elif mixed:
            warnings.append(f"{key}: clause has both required and optional wording, marked applicable. Please confirm")
        named = TENDER_WORDS[key].search(text)
        at = named.start() if named else 0
        if key == "LOCAL_CONTENT" and page is not None:
            # Read from the local-content wording onwards so other percentages are not picked up.
            mention = KEYWORDS[key].search(text)
            at = mention.start() if mention else 0
            found = list(THRESHOLD.finditer(text, at)) or list(THRESHOLD.finditer(text))
            values = [_number(next(filter(None, m.groups()))) for m in found]
            if values and 0 <= values[0] <= 100:
                expected = values[0]
                if len(set(values)) > 1:
                    warnings.append(f"LOCAL_CONTENT: several thresholds {values}, used {expected}. Please confirm")
            else:
                warnings.append(f"LOCAL_CONTENT: no clear threshold. Enter a percentage before confirming")
        # Long clauses: centre the snippet on the wording that matters.
        start = max(0, at - 60) if len(text) > 300 else 0
        rules.append(dict(id=key, label=label, weight=weight, critical=critical, applicable=applicable,
                          comparator=comparator, expected_value=expected, source_page=page,
                          source_snippet=text[start:start + 300]))
    return dict(document_id=document_id, rules=rules, warnings=warnings, pages=pages)


# --------------------------------------------------------------------- bid

SUFFIX = (r"(?:[ \t]*(?:registration|reg\.?|certificate|establishment|employer|company|document|consent|"
          r"token|code|reference|ref\.?|number|no\.?|id|identity|uri|/|\((?:demo|simulated)\)))*")
LABELS = {
    "GSTN": r"(?:GSTIN|GSTN|GST)\b",
    "PAN_MCA21": r"(?:PAN(?:[ \t]*[/&][ \t]*MCA(?:[ \t-]?21)?)?|MCA[ \t-]?21|Permanent Account Number)\b",
    "UDYAM": r"Udyam\b",
    "EPFO": r"EPFO?\b",
    "ESIC": r"ESIC?\b",
    "DIGILOCKER": r"Digi[ \t]?Locker\b",
    "DEBARMENT": r"(?:Non[\s-]?)?(?:Debar(?:ment|red)?|Blacklist(?:ing)?)(?:[ \t]+Clearance)?\b",
}
REF_LABEL = {key: re.compile(rf"\b{label}{SUFFIX}[ \t]*[:=]", re.I) for key, label in LABELS.items()}
REF_PREFIX = re.compile(r"\bDEMO-(?:(GSTI?N?)|(PAN|MCA)|(UDYAM)|(EPFO?)|(ESIC?)|(DIGILOCKER|DIGI|DL)|(DEBAR(?:MENT)?|BLACKLIST))-[A-Z0-9-]*[A-Z0-9]")
VALID_REF = re.compile(r"DEMO-[A-Z0-9-]+")

COMPANY = re.compile(
    r"(?:^|[ \t]{2,}|\|)[ \t]*(?:\d+[.)][ \t]*)?(?:Bidder(?:'s)?(?: Name)?|Legal Name|Company(?: Name)?|"
    r"Name of (?:the )?(?:Enterprise|Bidder|Company))[ \t]*:", re.I | re.M)
LOCAL_LABEL = re.compile(
    r"\blocal[ \t-]+content((?:[ \t]*(?:percentage|percent|declared|declaration|offered|achieved|value|share|"
    r"level|\(?%\)?))*)[ \t]*[:=]\s*([^\n]*)", re.I)
LOCAL_TEXT = re.compile(rf"\blocal[\s-]+content\b(?:[^%.;]|\.\d)*?(?<![\d.]){PERCENT}|{PERCENT}\s*(?:of\s+)?local[\s-]+content\b", re.I)
DEMAND = re.compile(r"\b(?:minimum|at\s+least|(?:less|more|greater)\s+than|exceed\w*|must|shall|should|"
                    r"required|requires|requirement|threshold|tender)\b", re.I)
# "Local content: 50% or more" and "50% minimum" state a threshold, not an achieved figure.
THRESHOLD_TAIL = re.compile(r"\s*\(?\s*(?:(?:or|and)\s+(?:more|above|higher)|min(?:imum)?\b|(?:is\s+)?required)", re.I)
# Free text counts only when the bidder is speaking about its own offer.
DECLARED = re.compile(
    r"\b(?:we|our|us|undersigned|declare[sd]?|certif(?:y|ies|ied)|"
    r"(?:goods|items?|products?|equipment|materials?)\s+(?:(?:is|are|being|we)\s+)?(?:offered|supplied|quoted)|"
    r"offered\s+(?:\w+\s+)?(?:goods|items?|products?|equipment|materials?))\b", re.I)

DATE = (r"\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{1,2}(?:st|nd|rd|th)?[ ]+[A-Za-z]{3,9},?[ ]+\d{4}"
        r"|[A-Za-z]{3,9}[ ]+\d{1,2},?[ ]+\d{4}")
EXPIRY = re.compile(
    r"(?:\b(?P<offer>offer|bid|quotation|quote|price|tender)s?\b[^\n:.]{0,20})?"
    r"(?:\bvalid(?:ity)?\b(?:\s+(?:period|from|is))*(?:\s*:)?(?:\s*(?:" + DATE + r"))?\s*"
    r"(?:up\s?to|until|till|through|to)|\bexpiry(?:\s+date)?|\bexpires(?:\s+on)?|\bvalidity\s+date)"
    r"\s*(?P<colon>[:=])?\s*(?P<value>" + DATE + r"|[^\n]*\d[^\n]*)", re.I)


def _iso(text):
    """Normalise a date; numeric day/month order follows the Indian DD/MM/YYYY convention."""
    text = re.sub(r"(?<=\d)(?:st|nd|rd|th)\b", "", text.strip(), flags=re.I).replace(",", "")
    text = re.sub(r"[/.]", "-", " ".join(text.split()))
    for pattern in ("%Y-%m-%d", "%d-%m-%Y", "%d %B %Y", "%d %b %Y", "%B %d %Y", "%b %d %Y"):
        try:
            return datetime.strptime(text, pattern).date().isoformat()
        except ValueError:
            pass
    return "INVALID"


def _after_label(text, end):
    """Value on the label's line, or the next non-empty line. Returns (value, same_line, end)."""
    line = re.compile(r"[^\n]*").match(text, end)
    if line.group().strip():
        return line.group().strip(), True, line.end()
    following = re.compile(r"\s*([^\n]*)").match(text, end)
    return following.group(1).strip(), False, following.end()


def _references(text):
    labelled = set()
    for key, pattern in REF_LABEL.items():
        for m in pattern.finditer(text):
            value, same_line, end = _after_label(text, m.end())
            token = value.split()[0].strip(".,;()[]\"'") if value.split() else ""
            looks_demo = token.upper().startswith("DEMO")
            # "Not provided" is absence, not a malformed reference.
            if not looks_demo and not (re.search(r"\d", token) and (same_line or len(token) >= 6)):
                continue
            ok = VALID_REF.fullmatch(token)
            if ok:
                labelled.add((key, token))
            yield key, token if ok else "INVALID", LABELLED, m.start(), end
    for m in REF_PREFIX.finditer(text):
        key = list(LABELS)[next(i for i, group in enumerate(m.groups()) if group)]
        if (key, m.group()) not in labelled:
            yield key, m.group(), UNLABELLED, m.start(), m.end()


def _repair_ocr(ref):
    """OCR confuses O/0 and I/1 in the numeric tail of a reference such as DEMO-GSTN-A001."""
    m = re.fullmatch(r"(DEMO-[A-Z]+-[A-Z])(?=[OI]*\d)([\dOI]{2,})", ref)
    return m.group(1) + m.group(2).translate(str.maketrans("OI", "01")) if m else ref


def _company(text):
    for m in COMPANY.finditer(text):
        value, same_line, end = _after_label(text, m.end())
        # Another field printed on the same line is not part of the name.
        value = re.split(r"\s*\||\s{2,}(?=[A-Z][\w /.]*:)", value)[0].strip()
        if value and (same_line or ":" not in value):
            yield "COMPANY", value, LABELLED, m.start(), end


def _sentence_start(text, position):
    return max((m.end() for m in re.finditer(r"[.;]\s|\n\s*\n", text[:position])), default=0)


def _local_content(text, warnings, page):
    spans = []
    for m in LOCAL_LABEL.finditer(text):
        line = text[text.rfind("\n", 0, m.start()) + 1:m.start()]
        if DEMAND.search(line):
            continue
        number = re.match(r"(-?\d+(?:\.\d+)?)\s*(%|per\s?cent\b)?", m.group(2), re.I)
        if not number or THRESHOLD_TAIL.match(m.group(2), number.end()):
            continue
        spans.append(m.span())
        is_percent = number.group(2) or re.search(r"%|percent", m.group(1), re.I)
        value = _number(number.group(1))
        ok = is_percent and 0 <= value <= 100
        yield "LOCAL_CONTENT", value if ok else "INVALID", LABELLED, m.start(), m.end()
    for m in LOCAL_TEXT.finditer(text):
        if any(m.start() < end and start < m.end() for start, end in spans):
            continue
        context = text[_sentence_start(text, m.start()):m.end()]
        if DEMAND.search(context) or THRESHOLD_TAIL.match(text, m.end()) or not DECLARED.search(context):
            warning = f"Page {page}: local-content percentage is not clearly the bidder's own declaration. Please check"
            if warning not in warnings:
                warnings.append(warning)
            continue
        value = _number(m.group(1) or m.group(2))
        yield "LOCAL_CONTENT", value if value <= 100 else "INVALID", UNLABELLED, m.start(), m.end()


def _oem_expiry(text, warnings, page):
    if not KEYWORDS["OEM"].search(text):
        return
    found = False
    for m in EXPIRY.finditer(text):
        if m.group("offer"):
            continue
        # A page may hold several certificates: use the one mentioned last before the date.
        last = {key: max((hit.start() for hit in pattern.finditer(text, 0, m.start())), default=-1)
                for key, pattern in KEYWORDS.items()}
        if last["OEM"] < 0 or last["OEM"] < max(last.values()):
            continue
        found = True
        raw = re.match(DATE, m.group("value"), re.I)
        yield ("OEM", _iso(raw.group()) if raw else "INVALID",
               LABELLED if m.group("colon") else UNLABELLED, m.start(), m.end())
    if not found:
        warnings.append(f"Page {page}: OEM mentioned but no authorization expiry date found")


def _snippet(text, start, end):
    """About 120 characters around the match, always starting before the matched value."""
    left = max(0, min(start, start - (120 - (end - start)) // 2))
    return " ".join(text[left:max(end, left + 120)].split())[:240]


def _agree_names(facts, warnings):
    """A scan may misread one letter of the company name; the file's other pages settle it.

    Only a near-identical name with the same digits is corrected, and only when most pages agree.
    """
    names = Counter(f["value"] for f in facts if f["field_name"] == "COMPANY")
    if len(names) < 2:
        return
    usual, count = names.most_common(1)[0]
    for fact in facts:
        value = fact["value"]
        if (fact["field_name"] == "COMPANY" and fact["extraction_method"] == "ocr" and value != usual
                and count >= 2 and count > names[value]
                and re.findall(r"\d", value) == re.findall(r"\d", usual)
                and SequenceMatcher(None, value.casefold(), usual.casefold()).ratio() >= 0.9):
            fact["value"] = usual
            warnings.append(f"Page {fact['page']}: scan reads {value}, taken as {usual} from the other pages. Please check")


def parse_bid(pdf: bytes, document_id: str) -> dict:
    """Extract only facts stated in the document. Missing evidence yields no fact."""
    pages, problems, warnings = _read(pdf)
    facts = []
    for number, text, method in pages:
        seen = set()
        for name, value, confidence, start, end in (
                *_company(text), *_references(text),
                *_local_content(text, warnings, number), *_oem_expiry(text, warnings, number)):
            if method == "ocr" and isinstance(value, str) and name in LABELS:
                fixed = _repair_ocr(value)
                if fixed != value:
                    warning = f"Page {number}: scan reads {value}, taken as {fixed}. Please check"
                    if warning not in warnings:
                        warnings.append(warning)
                    value = fixed
            if (name, value) in seen:
                continue
            seen.add((name, value))
            if value == "INVALID":
                warnings.append(f"Page {number}: {name} value is malformed")
            facts.append(dict(field_name=name, value=value, document_id=document_id, page=number,
                              evidence_snippet=_snippet(text, start, end),
                              confidence=round(confidence * (OCR_FACTOR if method == "ocr" else 1), 2),
                              extraction_method=method))
    _agree_names(facts, warnings)
    for number, why in problems:
        facts.append(dict(field_name="UNREADABLE", value="UNREADABLE", document_id=document_id, page=number,
                          evidence_snippet=f"Page {number}: {why}", confidence=0.0,
                          extraction_method="ocr" if why.startswith("OCR") else "text"))
    if not facts:
        warnings.append("No supported evidence found in this document")
    return dict(document_id=document_id, facts=facts, warnings=warnings, pages=pages)
