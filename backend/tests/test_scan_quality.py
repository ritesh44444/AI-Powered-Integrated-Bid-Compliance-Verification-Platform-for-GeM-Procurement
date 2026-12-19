"""Poor scans: clean-up before OCR, a low-resolution warning, and no failure on a possible misread."""
from io import BytesIO
import time

import numpy as np
from PIL import Image, ImageDraw
import pymupdf
import pytest

from app.services import compliance, parser


def scan(dpi):
    image = Image.new("L", (int(8.27 * dpi), int(11.69 * dpi)), 250)
    ImageDraw.Draw(image).text((dpi, dpi), "Legal Name: Demo Cedar Devices", fill=0)
    data = BytesIO()
    image.save(data, "PNG")
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(page.rect, stream=data.getvalue())
    return doc.tobytes()


def test_clean_scan_removes_grain_and_shadow_but_keeps_ink():
    paper = np.tile(np.linspace(245, 170, 600), (400, 1))
    paper[180:200, 100:500] = 40
    noisy = (paper + np.random.default_rng(1).normal(0, 14, paper.shape)).clip(0, 255).astype("uint8")
    clean = np.asarray(parser._clean_scan(Image.fromarray(noisy)))
    assert (clean[20:150] == 255).mean() > 0.99
    assert clean[185:195, 120:480].max() < 130


def test_clean_page_is_left_alone():
    page = Image.new("L", (600, 400), 250)
    ImageDraw.Draw(page).text((50, 50), "DEMO-GSTN-A001", fill=0)
    assert parser._clean_scan(page).tobytes() == page.tobytes()


@pytest.mark.parametrize("dpi, warned", [(120, True), (200, False)])
def test_low_resolution_scan_is_flagged(monkeypatch, dpi, warned):
    monkeypatch.setattr(parser, "_ocr", lambda image: "Legal Name: Demo Cedar Devices")
    warnings = parser.parse_bid(scan(dpi), "d")["warnings"]
    assert any("low-quality scan" in w for w in warnings) is warned


@pytest.mark.parametrize("methods, status", [(["ocr"], "UNKNOWN"), (["text"], "FAIL"), (["ocr", "text"], "FAIL")])
def test_unknown_reference_fails_only_when_read_as_text(methods, status):
    rule = dict(id="GSTN", label="GST", weight=20, critical=True, applicable=True, expected_value="active")
    facts = [dict(field_name="GSTN", value="DEMO-GSTN-0202", extraction_method=m) for m in methods]
    assert compliance.check("Demo Drishti Cameras", "2026-12-19", rule, facts)["status"] == status


def test_real_tender_wording_found_in_scans():
    ask = "Bidder will have to submit the self attested xerox copy of GST, PAN in Technical Bid."
    assert parser.TENDER_WORDS["GSTN"].search(ask)
    order = "A supplier who has been debarred by any procuring entity for violation of this Order shall not be eligible."
    assert parser.NOISE["DEBARMENT"].search(order)
    assert not parser.NOISE["DEBARMENT"].search("The bidder must not be debarred by any procuring entity.")


def text_page(width=1240, height=1754):
    page = Image.new("L", (width, height), 255)
    draw = ImageDraw.Draw(page)
    for y in range(150, height - 150, 34):
        draw.rectangle((140, y, width - 140 - (y * 7) % 300, y + 12), fill=20)
    return page


@pytest.mark.parametrize("tilt", [-3, -1, 2.4])
def test_tilted_page_is_straightened(tilt):
    tilted = text_page().rotate(tilt, Image.BICUBIC, fillcolor=255)
    def rows(image):
        return (np.diff(np.asarray(image, np.float32)[200:-200, 200:-400].sum(axis=1)) ** 2).sum()
    assert rows(parser._straighten(tilted)) > 3 * rows(tilted)


def test_table_lines_go_and_words_stay():
    page = Image.new("L", (800, 600), 250)
    draw = ImageDraw.Draw(page)
    draw.rectangle((100, 100, 700, 300), outline=30, width=3)
    draw.line((400, 100, 400, 300), fill=30, width=3)
    draw.rectangle((150, 180, 190, 210), fill=30)  # letter-sized ink
    draw.rectangle((100, 400, 700, 460), fill=30)  # banner
    clean = np.asarray(parser._remove_rules(page))
    assert clean[98:104, 105:695].min() > 200 and clean[105:295, 398:403].min() > 200
    assert (clean[185:205, 155:185] == 30).all() and (clean[405:455, 110:690] == 30).all()


def test_level_and_empty_pages_are_not_rotated():
    for page in (text_page(), Image.new("L", (1240, 1754), 255)):
        assert parser._straighten(page) is page


def test_pages_keep_their_order_and_files_are_remembered(monkeypatch):
    calls = []

    def slow_first(image):
        # The shade of each page says which one it is; early pages finish last.
        shade = round(image.getpixel((image.width // 2, image.height // 3)) / 20) * 20
        calls.append(shade)
        time.sleep((200 - shade) / 2000)
        return f"Page shade {shade} with readable words"
    monkeypatch.setattr(parser, "_ocr", slow_first)
    doc = pymupdf.open()
    for shade in range(0, 200, 20):
        image, data = Image.new("L", (400, 566), 255), BytesIO()
        ImageDraw.Draw(image).rectangle((100, 100, 300, 300), fill=shade)
        image.save(data, "PNG")
        doc.new_page(width=200, height=283).insert_image((0, 0, 200, 283), stream=data.getvalue())
    pdf = doc.tobytes()
    pages, problems, _ = parser._read(pdf)
    assert [n for n, _, _ in pages] == list(range(1, 11)) and not problems
    assert [int(text.split()[2]) for _, text, _ in pages] == list(range(0, 200, 20))
    assert parser._read(pdf)[0] == pages and len(calls) == 10


@pytest.mark.parametrize("names, method, expected", [
    (["Demo River Office", "Demo River Oftice", "Demo River Office"], "ocr", {"Demo River Office"}),
    (["Demo River Office", "Demo River Oftice"], "ocr", {"Demo River Office", "Demo River Oftice"}),
    (["Demo Unit 1", "Demo Unit 2", "Demo Unit 1"], "ocr", {"Demo Unit 1", "Demo Unit 2"}),
    (["Demo River Office", "Demo Delta Supply", "Demo River Office"], "ocr", {"Demo River Office", "Demo Delta Supply"}),
    (["Demo River Office", "Demo River Oftice", "Demo River Office"], "text", {"Demo River Office", "Demo River Oftice"})])
def test_one_misread_name_is_settled_by_the_other_pages(monkeypatch, names, method, expected):
    pages = [(i, f"Bidder Name: {name}", method) for i, name in enumerate(names, 1)]
    monkeypatch.setattr(parser, "_read", lambda pdf: (pages, [], []))
    out = parser.parse_bid(b"", "d")
    assert {f["value"] for f in out["facts"]} == expected
    assert any("taken as" in w for w in out["warnings"]) is (len(expected) == 1)


def test_failed_reading_is_tried_again(monkeypatch):
    calls = []

    def broken(image):
        calls.append(1)
        raise RuntimeError
    monkeypatch.setattr(parser, "_ocr", broken)
    pdf = scan(200)
    assert parser._read(pdf)[1] and parser._read(pdf)[1] and len(calls) == 2
