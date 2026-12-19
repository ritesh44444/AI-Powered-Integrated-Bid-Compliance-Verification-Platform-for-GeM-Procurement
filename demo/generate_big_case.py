"""Generate one long tender and the bid that answers it, as text PDFs and as scans.

Run: python demo/generate_big_case.py. Everything is fictional. Expected result: 100, low risk.
The tender also contains wording that must not be read as a requirement: penalties, invoice rules,
percentages that are not local content, and blank forms.
"""
from io import BytesIO
import json
from pathlib import Path
import random

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
import pymupdf
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import PageBreak, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "cases" / "smart_classrooms"
NO = "DEMO/DDE/IT/2026-27/014"
BIDDER, CODE = "Demo Vidya Infotech", "V601"
BODY = ParagraphStyle("b", fontName="Times-Roman", fontSize=11, leading=15, spaceAfter=7)
CELL = ParagraphStyle("c", parent=BODY, fontSize=10, leading=12.5, spaceAfter=0)
HEAD = ParagraphStyle("h", parent=BODY, fontName="Times-Bold", fontSize=13, leading=17, spaceBefore=6)
TITLE = ParagraphStyle("t", parent=HEAD, fontSize=15, leading=20, alignment=TA_CENTER)

ITEMS = [
    ("Interactive flat panel, 75 inch", 120, [("Screen size", "75 inch or larger", "75 inch"),
     ("Resolution", "3840 x 2160", "3840 x 2160"), ("Touch points", "20 or more", "40"),
     ("Built-in memory", "8 GB or more", "8 GB"), ("Brightness", "400 nits or more", "450 nits"),
     ("Warranty", "36 months on site", "36 months on site")]),
    ("Classroom computer", 120, [("Processor", "8 cores or more", "10 cores"), ("Memory", "16 GB DDR5", "16 GB DDR5"),
     ("Storage", "512 GB solid state drive", "512 GB solid state drive"), ("Network", "Gigabit and Wi-Fi 6", "Gigabit and Wi-Fi 6"),
     ("Operating system", "Pre-loaded, licensed", "Pre-loaded, licensed"), ("Warranty", "36 months on site", "36 months on site")]),
    ("Document camera", 120, [("Sensor", "8 megapixel or more", "13 megapixel"), ("Capture area", "A3", "A3"),
     ("Interface", "USB", "USB"), ("Warranty", "36 months on site", "36 months on site")]),
    ("Online UPS, 3 kVA", 60, [("Capacity", "3 kVA", "3 kVA"), ("Backup", "30 minutes at half load", "35 minutes at half load"),
     ("Output", "Pure sine wave", "Pure sine wave"), ("Warranty", "36 months, battery 24 months", "36 months, battery 24 months")]),
    ("Managed network switch, 24 port", 24, [("Ports", "24 gigabit with 4 uplinks", "24 gigabit with 4 uplinks"),
     ("Power over Ethernet", "370 W or more", "380 W"), ("Management", "Web and command line", "Web and command line"),
     ("Warranty", "36 months on site", "60 months on site")]),
]


def p(text, style=BODY):
    return Paragraph(text, style)


def grid(rows, widths, header=True):
    table = Table([[p(str(x), CELL) for x in row] for row in rows], colWidths=widths, repeatRows=int(header))
    table.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.6, colors.black), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                               ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 5)]
                              + ([("BACKGROUND", (0, 0), (-1, 0), colors.Color(.9, .9, .9))] if header else [])))
    return table


def build(name, letterhead, pages):
    def frame(canvas, doc):
        canvas.saveState()
        canvas.setFont("Times-Bold", 12)
        canvas.drawCentredString(A4[0] / 2, A4[1] - 42, letterhead)
        canvas.setFont("Times-Roman", 9)
        canvas.drawCentredString(A4[0] / 2, A4[1] - 55, "FICTIONAL DOCUMENT FOR A HACKATHON DEMO. NO SUCH OFFICE, COMPANY OR PURCHASE EXISTS.")
        canvas.line(55, A4[1] - 62, A4[0] - 55, A4[1] - 62)
        canvas.drawString(55, 32, f"Ref. {NO}")
        canvas.drawRightString(A4[0] - 55, 32, f"Page {doc.page} of {len(pages)}")
        canvas.restoreState()
    story = []
    for i, page in enumerate(pages):
        story += ([PageBreak()] if i else []) + page
    OUT.mkdir(parents=True, exist_ok=True)
    SimpleDocTemplate(str(OUT / name), pagesize=A4, topMargin=78, bottomMargin=52, leftMargin=55, rightMargin=55,
                      title="DEMO - FICTIONAL", invariant=1).build(story, onFirstPage=frame, onLaterPages=frame)
    with pymupdf.open(OUT / name) as doc:
        assert len(doc) == len(pages), f"{name}: a page overflowed ({len(doc)} for {len(pages)})"


def section(title, *clauses):
    return [p(title, HEAD)] + [p(c) if isinstance(c, str) else c for c in clauses]


def tender():
    schedule = [["Item", "Description", "Quantity", "Delivery"]] + [
        [i, name, quantity, "60 days"] for i, (name, quantity, _) in enumerate(ITEMS, 1)]
    pages = [
        [p("NOTICE INVITING TENDER", TITLE), p("Supply, installation and maintenance of smart classroom equipment", TITLE), Spacer(1, 8),
         grid([["Particulars", "Details"], ["Tender number", NO], ["Mode", "Open tender, two-bid system"],
               ["Estimated cost", "Rs. 4,80,00,000 (Rupees four crore eighty lakh)"],
               ["Earnest money deposit (EMD)", "Rs. 9,60,000 (Rupees nine lakh sixty thousand)"],
               ["Tender fee", "Rs. 5,000, non-refundable"], ["Pre-bid meeting", "27 November 2026, 11:00 hrs"],
               ["Last date for submission", "14 December 2026, 15:00 hrs"], ["Opening of technical bids", "15 December 2026, 11:00 hrs"],
               ["Evaluation date", "19 December 2026"], ["Bid validity", "120 days from opening"]], [180, 305]),
         Spacer(1, 10), p("Sealed bids are invited from experienced firms for the items in Section 2. Bids received after the due "
                          "time will not be opened. The office may amend this notice before the last date.")],
        section("SECTION 1: INSTRUCTIONS TO BIDDERS",
                "1.1 The bid shall be submitted in two parts, a technical bid and a price bid, in separate sealed covers.",
                "1.2 Every page of the bid shall be numbered, signed and stamped by the authorised signatory.",
                "1.3 Prices shall be quoted in Indian rupees only, in the price bid format. A price in the technical bid will lead to rejection.",
                "1.4 A bidder may seek clarification in writing up to the pre-bid meeting. Replies will be shared with all bidders.",
                "1.5 The EMD shall be in the form of a demand draft or bank guarantee valid for 165 days. It will be returned to "
                "unsuccessful bidders within 30 days of award and carries no interest.",
                "1.6 Conditional bids and bids by fax or e-mail will not be considered.",
                "1.7 The office may ask for a demonstration of any offered item. The bidder shall arrange it within 7 days at no cost.",
                "1.8 Joint ventures and consortium bids are not allowed."),
        section("SECTION 2: SCHEDULE OF REQUIREMENTS", grid(schedule, [40, 265, 80, 100]), Spacer(1, 10),
                "2.1 The equipment shall be delivered to 24 government schools listed by the office after award, with five classrooms in each school.",
                "2.2 The supplier shall install, test and commission all items and train at least two teachers in each school.",
                "2.3 Quantities may vary by up to 25 per cent on either side at the same rate.",
                "2.4 Delivery shall be completed within 60 days, and installation within 90 days, from the date of the purchase order."),
        section("SECTION 3: STATUTORY DOCUMENTS",
                "3.1 The bidder must hold an active GST registration and submit a copy of the GSTIN certificate. The name on the "
                "certificate must agree with the name of the bidder.",
                "3.2 The bidder must submit a copy of its PAN card together with its MCA21 company identity reference.",
                "3.3 A valid Udyam registration certificate must be submitted with the technical bid.",
                "3.4 The bidder must be registered with the Employees Provident Fund Organisation (EPFO) and shall provide its establishment reference.",
                "3.5 The bidder must be registered with the Employees State Insurance Corporation (ESIC) and shall provide its employer reference.",
                "3.6 Supporting documents must be shared through DigiLocker with a valid document reference, so that originals need not be called for.",
                "3.7 The office will compare each reference with the issuing registry. A mismatch will be referred to the bidder for clarification."),
        section("SECTION 4: ELIGIBILITY",
                "4.1 The bidder must not be debarred or blacklisted by any department of the Central or a State Government on the "
                "date of submission. A clearance reference and a signed declaration shall be enclosed.",
                "4.2 Average annual turnover during the last three financial years shall be at least 30 per cent of the estimated cost.",
                "4.3 The bidder shall have completed at least two similar supply orders in the last five years, each worth 40 per cent "
                "or more of the estimated cost. Completion certificates shall be attached.",
                "4.4 The bidder shall have a service centre within the State, or shall open one within 30 days of award.",
                "4.5 A firm whose contract was terminated for default in the last three years will not be considered."),
        section("SECTION 5: MAKE IN INDIA AND OEM CONDITIONS",
                "5.1 This purchase is reserved for Class-I local suppliers. The offered goods must have a minimum local content of 60%. "
                "The bidder shall submit a declaration stating the percentage and the place of value addition.",
                "5.2 A false declaration will attract action under the General Financial Rules.",
                "5.3 A bidder who is not the manufacturer must submit an authorization letter from the original equipment manufacturer "
                "(OEM). The letter must be valid on the evaluation date and must name this tender.",
                "5.4 The manufacturer shall confirm that spare parts will remain available for five years.",
                "5.5 Refurbished or discontinued products will not be accepted."),
    ]
    for start, stop in ((0, 2), (2, 5)):
        page = [p("SECTION 6: TECHNICAL SPECIFICATIONS" + (" (continued)" if start else ""), HEAD)]
        for i, (name, quantity, specs) in list(enumerate(ITEMS, 1))[start:stop]:
            page += [p(f"<b>Item {i}. {name}</b> (quantity {quantity})"),
                     grid([["Parameter", "Minimum specification"]] + [[a, b] for a, b, _ in specs], [190, 295]), Spacer(1, 10)]
        pages.append(page)
    pages += [
        section("SECTION 7: DELIVERY, INSTALLATION AND MAINTENANCE",
                "7.1 Goods shall be packed for road transport and insured by the supplier until accepted by the school.",
                "7.2 The inspecting officer will check 10 per cent of each item at random. A failed lot will be replaced within 15 days.",
                "7.3 The supplier shall maintain all equipment on site for 36 months from acceptance.",
                "7.4 A complaint shall be attended within 24 hours and closed within 72 hours. A standby unit shall be given after that.",
                "7.5 The supplier shall visit each school once in every quarter for preventive maintenance and keep a signed record.",
                "7.6 System uptime shall be at least 95 per cent in each quarter."),
        section("SECTION 8: PAYMENT AND PENALTIES",
                "8.1 Payment of 70 per cent will be made on delivery and inspection, 20 per cent on installation and 10 per cent after three months.",
                "8.2 The seller shall ensure that the invoice is raised in the name of the consignee with GSTIN of the consignee only.",
                "8.3 Liquidated damages of 0.5 per cent of the value of delayed goods will be recovered for each week, up to 10 per cent.",
                "8.4 A supplier who abandons the contract shall be liable to be blacklisted and the security deposit will be forfeited.",
                "8.5 The successful bidder shall deposit performance security of 5 per cent of the contract value within 15 days of award.",
                "8.6 Income tax will be deducted at source as applicable."),
        section("SECTION 9: EVALUATION OF BIDS",
                "9.1 Technical bids will be checked first for the documents in Sections 3, 4 and 5, and then for the specifications in Section 6.",
                "9.2 Price bids of technically qualified bidders only will be opened. The date will be announced to them.",
                "9.3 The contract will be awarded to the lowest evaluated bidder for the full schedule. Items will not be split.",
                "9.4 If an item price is blank, the bid will be treated as incomplete.",
                "9.5 The office may reject any or all bids by recording its reasons."),
        section("SECTION 10: GENERAL CONDITIONS",
                "10.1 The contract shall be governed by the laws of India. Disputes will be referred to a sole arbitrator.",
                "10.2 Neither party shall be liable for delay caused by flood, fire, earthquake or a government order.",
                "10.3 The supplier shall not assign the contract to another firm without written consent.",
                "10.4 Data stored on any device shall be erased in the presence of the school before it is taken away for repair.",
                "10.5 The bidder shall follow the Code of Integrity. Any attempt to influence the evaluation will lead to rejection."),
        section("ANNEXURE A: FORMAT OF BID COVER LETTER",
                "To, The Purchase Officer. We have read the tender and agree to all its conditions. Our details are given below.",
                grid([["Name of the firm", "................................"], ["Registered address", "................................"],
                      ["Name of signatory", "................................"], ["Telephone and e-mail", "................................"]],
                     [200, 285], header=False), Spacer(1, 14), p("Signature and stamp of the bidder")),
        section("ANNEXURE B: CHECKLIST",
                grid([["No.", "Document", "Clause", "Page of bid"]] + [[i, a, b, "......"] for i, (a, b) in enumerate([
                    ("Cover letter", "Annexure A"), ("Earnest money deposit", "1.5"), ("Tax registration", "3.1 and 3.2"),
                    ("Enterprise registration", "3.3"), ("Labour registrations", "3.4 and 3.5"), ("Document locker reference", "3.6"),
                    ("Declaration of good standing", "4.1"), ("Turnover certificate", "4.2"), ("Completion certificates", "4.3"),
                    ("Value addition declaration", "5.1"), ("Manufacturer's letter", "5.3"), ("Technical compliance sheet", "6")], 1)],
                    [35, 240, 110, 100]), Spacer(1, 20), p("Purchase Officer, Demo Directorate of Digital Education")),
    ]
    build("tender.pdf", "DEMO DIRECTORATE OF DIGITAL EDUCATION", pages)


def bid():
    ref = lambda kind: f"DEMO-{kind}-{CODE}"
    sign = [Spacer(1, 22), p(f"For {BIDDER}"), Spacer(1, 26), p("Authorised signatory (fictional)")]
    certificate = lambda title, *rows: [p(title, TITLE), Spacer(1, 12), grid(rows, [200, 285], header=False), Spacer(1, 14)]
    pages = [
        section("TECHNICAL BID: COVER LETTER", "Date: 10 December 2026", f"Tender number {NO}", f"Bidder Name: {BIDDER}",
                "Subject: Supply, installation and maintenance of smart classroom equipment in 24 schools.",
                "We have read the tender and agree to all its conditions. We offer all five items in full quantity. Our references are given below.",
                f"GSTIN Ref: {ref('GSTN')}", f"PAN / MCA21 Ref: {ref('PAN')}", f"Udyam Registration No: {ref('UDYAM')}",
                f"EPFO Establishment Ref: {ref('EPFO')}", f"ESIC Employer Ref: {ref('ESIC')}",
                f"DigiLocker Document Ref: {ref('DL')}", f"Debarment Clearance Ref: {ref('DEBAR')}", "Our offer is open for 120 days.") + sign,
        section("INDEX AND CHECKLIST", grid([["No.", "Document", "Clause", "Page"]] + [[i, a, b, c] for i, (a, b, c) in enumerate([
            ("Cover letter", "Annexure A", 1), ("Earnest money deposit", "1.5", 3), ("Tax registration", "3.1 and 3.2", "4, 5"),
            ("Enterprise registration", "3.3", 6), ("Labour registrations", "3.4 and 3.5", 7), ("Document locker reference", "3.6", 1),
            ("Declaration of good standing", "4.1", 8), ("Turnover and completed orders", "4.2 and 4.3", 9),
            ("Value addition declaration", "5.1", 10), ("Manufacturer's letter", "5.3", 11), ("Technical compliance sheet", "6", "12, 13")], 1)],
            [35, 240, 110, 100])),
        certificate("EARNEST MONEY DEPOSIT", ["Amount", "Rs. 9,60,000 (Rupees nine lakh sixty thousand)"], ["Form", "Bank guarantee (fictional)"],
                    ["Issued by", "Demo Cooperative Bank"], ["Guarantee number", "BG-000614"], ["Period", "165 days from 10 December 2026"])
        + [p("The bank undertakes to pay the above amount on written demand if the bidder withdraws the bid within its validity.")],
        certificate("GST REGISTRATION CERTIFICATE (SIMULATED)", ["Legal Name:", BIDDER], ["GSTIN Ref:", ref("GSTN")], ["Constitution", "Private limited company"],
                    ["Date of liability", "01 July 2019"], ["Status", "Active"]) + [p("Sample certificate. Not issued by any tax authority.")],
        certificate("PAN AND COMPANY IDENTITY (SIMULATED)", ["Company Name:", BIDDER], ["PAN / MCA21 Ref:", ref("PAN")], ["Date of incorporation", "14 May 2018"],
                    ["Registered office", "Plot 12, Demo Industrial Area"], ["Company status", "Active"]),
        certificate("UDYAM REGISTRATION CERTIFICATE (SIMULATED)", ["Name of Enterprise:", BIDDER], ["Udyam Registration No:", ref("UDYAM")], ["Type of enterprise", "Small"],
                    ["Major activity", "Manufacturing and services"], ["Date of registration", "03 August 2020"]),
        certificate("LABOUR REGISTRATIONS (SIMULATED)", ["Bidder Name:", BIDDER], ["EPFO Establishment Ref:", ref("EPFO")], ["Employees covered", "86"],
                    ["ESIC Employer Ref:", ref("ESIC")], ["Contributions paid up to", "November 2026"]),
        section("DECLARATION OF GOOD STANDING", f"Bidder Name: {BIDDER}",
                "We solemnly declare that our firm has not been debarred or blacklisted by any department of the Central or a State "
                "Government, and that no such proceeding is pending against the firm or its directors.",
                f"Debarment Clearance Ref: {ref('DEBAR')}",
                "None of our contracts was terminated for default in the last three years. We will inform the office at once if this changes.") + sign,
        section("TURNOVER AND COMPLETED ORDERS", grid([["Financial year", "Turnover (Rs. lakh)"], ["2023-24", "1,842"], ["2024-25", "2,106"],
                ["2025-26", "2,395"], ["Average", "2,114"]], [200, 200]), Spacer(1, 12),
                grid([["Completed order", "Value (Rs. lakh)", "Completed"], ["Interactive panels for 60 fictional schools, Demo District East", "262", "March 2024"],
                      ["Computer laboratories for 35 fictional schools, Demo District West", "318", "January 2026"]], [290, 95, 100]), Spacer(1, 10),
                "The average turnover is above the amount asked for in clause 4.2, and both orders are above the value in clause 4.3."),
        section("DECLARATION ON VALUE ADDITION", f"Bidder Name: {BIDDER}", "We declare the following for the goods offered in this bid, as asked for in clause 5.1.",
                "Local content: 72%", grid([["Component", "Origin", "Share"], ["Panel assembly and cabinet", "Demo Industrial Area", "31"],
                ["Computer assembly and testing", "Demo Industrial Area", "22"], ["Cables, mounts and packing", "Demo District East", "19"],
                ["Display modules and processors", "Imported", "28"]], [220, 165, 100]), Spacer(1, 10),
                "We understand that a false declaration will attract action under the General Financial Rules.") + sign,
        section("LETTER FROM THE MANUFACTURER", "Issued by: Demo Bharat Displays, original equipment manufacturer (OEM)", "Date: 02 December 2026", f"Bidder Name: {BIDDER}",
                f"We authorize the above firm to bid, supply, install and maintain our products against tender {NO}.",
                "We confirm that spare parts will remain available for five years and that the offered models are in current production.",
                "Valid until: 2028-03-31", Spacer(1, 30), "Authorised signatory, Demo Bharat Displays (fictional)"),
    ]
    for start, stop in ((0, 2), (2, 5)):
        page = [p("TECHNICAL COMPLIANCE SHEET" + (" (continued)" if start else ""), HEAD)]
        for i, (name, quantity, specs) in list(enumerate(ITEMS, 1))[start:stop]:
            page += [p(f"<b>Item {i}. {name}</b> (quantity offered {quantity})"),
                     grid([["Parameter", "Asked for", "Offered", "Complies"]] + [[*s, "Yes"] for s in specs], [115, 155, 150, 65]), Spacer(1, 10)]
        pages.append(page)
    pages.append(section("SERVICE PLAN AND DELIVERY SCHEDULE", grid([["Stage", "Days from order"], ["Delivery of first 12 schools", "35"],
                 ["Delivery of remaining schools", "55"], ["Installation and testing", "80"], ["Training of teachers", "88"]], [300, 150]), Spacer(1, 12),
                 "A service centre with six engineers is already working in the State. Complaints are attended within 24 hours and closed within 72 hours.",
                 "We will keep six standby panels and six standby computers for the full 36 months, with one preventive visit to each school every quarter.") + sign)
    build("bid.pdf", BIDDER.upper(), pages)


def scan(name, seed):
    """Print, stamp, sign and scan: slight tilt, grain and uneven paper, with no text layer."""
    rnd, noise = random.Random(seed), np.random.default_rng(seed)
    with pymupdf.open(OUT / name) as doc, pymupdf.open() as out:
        for page in doc:
            pix = page.get_pixmap(dpi=200, colorspace=pymupdf.csGRAY)
            image = Image.frombytes("L", (pix.width, pix.height), pix.samples)
            draw, w, h = ImageDraw.Draw(image), *image.size
            x, y = w * rnd.uniform(.66, .74), h * rnd.uniform(.84, .86)
            draw.ellipse((x, y, x + 230, y + 170), outline=110, width=5)
            draw.ellipse((x + 22, y + 18, x + 208, y + 152), outline=120, width=2)
            points = [(x - 300 + i * 12, y + 80 + rnd.uniform(-28, 28)) for i in range(22)]
            draw.line(points, fill=70, width=4, joint="curve")
            image = image.rotate(rnd.uniform(-.9, .9), Image.BICUBIC, fillcolor=250).filter(ImageFilter.GaussianBlur(.5))
            pixels = np.asarray(image, float) * np.linspace(1, rnd.uniform(.93, .98), w)[None, :] * .97
            pixels = (pixels + noise.normal(0, 3, pixels.shape)).clip(0, 255).astype("uint8")
            data = BytesIO()
            Image.fromarray(pixels).save(data, "JPEG", quality=50)
            out.new_page(width=page.rect.width, height=page.rect.height).insert_image(page.rect, stream=data.getvalue())
        out.save(OUT / name.replace(".pdf", "_scanned.pdf"), deflate=True, no_new_id=True)


def register():
    path = ROOT.parent / "backend" / "app" / "fixtures" / "registry.json"
    raw = path.read_bytes()
    data = json.loads(raw)
    for key, kind in dict(GSTN="GSTN", PAN_MCA21="PAN", UDYAM="UDYAM", EPFO="EPFO", ESIC="ESIC", DIGILOCKER="DL", DEBARMENT="DEBAR").items():
        data[key]["records"][f"DEMO-{kind}-{CODE}"] = dict(company=BIDDER, status="active")
    text = json.dumps(data, indent=2, ensure_ascii=False) + ("\n" if raw.endswith(b"\n") else "")
    path.write_bytes(text.replace("\n", "\r\n" if b"\r\n" in raw else "\n").encode())


if __name__ == "__main__":
    register()
    tender()
    bid()
    scan("tender.pdf", 14)
    scan("bid.pdf", 601)
    print("Wrote", OUT)
