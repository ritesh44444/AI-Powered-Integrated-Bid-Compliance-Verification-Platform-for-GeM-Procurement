"""Generate the fictional demo PDFs. Run: python demo/generate_demo_docs.py

Output is reproducible. References must match backend/app/fixtures/registry.json.
"""
from pathlib import Path

import pymupdf
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import simpleSplit
from reportlab.pdfgen import canvas

OUT = Path(__file__).resolve().parent
WIDTH, HEIGHT = A4
REF_LABELS = [("GSTN", "GSTIN Ref"), ("PAN_MCA21", "PAN / MCA21 Ref"), ("UDYAM", "Udyam Registration No"),
              ("EPFO", "EPFO Establishment Ref"), ("ESIC", "ESIC Employer Ref"),
              ("DIGILOCKER", "DigiLocker Document Ref")]
PREFIXES = dict(GSTN="GSTN", PAN_MCA21="PAN", UDYAM="UDYAM", EPFO="EPFO", ESIC="ESIC", DIGILOCKER="DL")


def refs(code):
    return {key: f"DEMO-{prefix}-{code}" for key, prefix in PREFIXES.items()}


def write(name, pages):
    """pages: list of (title, [paragraph, ...])."""
    path = OUT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    pdf = canvas.Canvas(str(path), pagesize=A4, invariant=1)
    pdf.setTitle("DEMO - FICTIONAL " + pages[0][0])
    for title, paragraphs in pages:
        pdf.saveState()
        pdf.setFillGray(0.9)
        pdf.setFont("Helvetica-Bold", 54)
        pdf.translate(WIDTH / 2, HEIGHT / 2)
        pdf.rotate(45)
        pdf.drawCentredString(0, 0, "DEMO - FICTIONAL")
        pdf.restoreState()
        y = HEIGHT - 72
        pdf.setFont("Helvetica-Bold", 15)
        pdf.drawString(60, y, title)
        y -= 34
        pdf.setFont("Helvetica", 11)
        for paragraph in paragraphs:
            for line in simpleSplit(paragraph, "Helvetica", 11, WIDTH - 120):
                pdf.drawString(60, y, line)
                y -= 15
            y -= 9
        pdf.setFont("Helvetica-Oblique", 8)
        pdf.drawString(60, 36, "Fictional hackathon document. Not issued by any government body or company.")
        pdf.showPage()
    pdf.save()


def cover(company, r, *, debarment_ref=None):
    credentials = [f"{label}: {r[key]}" for key, label in REF_LABELS]
    if debarment_ref:
        credentials.append(f"Debarment clearance ref: {debarment_ref}")
    return ("Bid Cover Letter - Tender T-001",
            [f"Bidder Name: {company}", "Subject: Supply of office equipment.",
             "We submit our bid with the following fictional references."] + credentials)


def gst(company, r):
    return ("GST Registration Certificate (Simulated)",
            [f"Legal Name: {company}", f"GSTIN Ref: {r['GSTN']}", "Registration status on document: Active"])


def udyam(company, r):
    return ("Udyam Registration Certificate (Simulated)",
            [f"Name of Enterprise: {company}", f"Udyam Registration No: {r['UDYAM']}", "Enterprise type: Small"])


def local(company, percent):
    return ("Local Content Declaration - Annexure",
            [f"Bidder Name: {company}", "We declare the following for the offered office equipment.",
             f"Local content: {percent}%"])


def oem(company, expiry):
    return ("OEM Authorization Letter",
            ["Issued by: Demo Fictional Printers (original equipment manufacturer)",
             f"Bidder Name: {company}", "The bidder is authorized to supply our office equipment for tender T-001.",
             f"Valid until: {expiry}"])


def tender():
    write("tender.pdf", [
        ("Tender T-001 - Office Equipment Procurement", [
            "Fictional tender. Requirements are illustrative and are not statutory defaults.",
            "1. Scope. Supply of printers, scanners and office furniture to a fictional department.",
            "2. GST. The bidder must hold an active GST registration and submit the GSTIN certificate. "
            "The registered name must agree with the bidder name.",
            "3. Identity. The bidder must provide its PAN and MCA21 company identity reference.",
            "4. Udyam. A valid Udyam registration certificate must be submitted.",
            "5. Provident fund. The bidder must be registered with EPFO and provide its establishment reference.",
            "6. State insurance. The bidder must be registered with ESIC and provide its employer reference.",
            "7. DigiLocker. Supporting documents must be shared through DigiLocker with a valid document reference."]),
        ("Tender T-001 - Technical Conditions", [
            "8. Local content. The offered goods must have local content of at least 50% so that the bidder "
            "qualifies as a Class-I local supplier. A signed declaration is required.",
            "9. OEM authorization. The bidder must submit an authorization letter from the original equipment "
            "manufacturer (OEM) that is valid on the tender evaluation date.",
            "10. Payment. Payment will be released within 30 days of acceptance."])])


def scanned(source, target):
    """Rasterise one page into an image-only PDF so that it has no text layer."""
    with pymupdf.open(OUT / source) as doc, pymupdf.open() as scan:
        page = doc[0]
        pix = page.get_pixmap(dpi=240, colorspace=pymupdf.csGRAY)
        scan.new_page(width=page.rect.width, height=page.rect.height).insert_image(page.rect, pixmap=pix)
        scan.save(OUT / target, deflate=True, no_new_id=True)


def main():
    tender()
    for folder, company, code, percent, expiry in [
            ("bidder_a", "Alpha Demo Systems Pvt Ltd", "A001", 62, "2027-03-31"),
            ("bidder_b", "Demo Technologies Pvt Ltd", "B001", 35, None),
            ("bidder_c", "Gamma Demo Supplies Pvt Ltd", "C001", 58, "2027-06-30")]:
        r = refs(code)
        write(f"{folder}/cover_letter.pdf", [cover(company, r)])
        write(f"{folder}/gst_certificate.pdf", [gst(company, r)])
        write(f"{folder}/udyam_certificate.pdf", [udyam(company, r)])
        write(f"{folder}/local_content_annexure.pdf", [local(company, percent)])
        if expiry:
            write(f"{folder}/oem_authorization.pdf", [oem(company, expiry)])
    # Single-file bids used by backend/tests/test_integrated.py and backend/README.md.
    for letter, company, percent, expiry in [("A", "Demo Cedar Devices", 65, "2027-03-31"),
                                             ("B", "Demo River Office", 35, None),
                                             ("C", "Demo Sun Systems", 55, "2027-03-31")]:
        code = f"{letter}100"
        r = refs(code)
        write(f"bid-{letter}.pdf", [cover(company, r, debarment_ref=f"DEMO-DEBAR-{code}"),
                                    gst(company, r), udyam(company, r), local(company, percent)]
              + ([oem(company, expiry)] if expiry else []))
    write("conflict-A.pdf", [local("Demo Cedar Devices", 34)])
    scanned("bidder_a/gst_certificate.pdf", "scanned_sample.pdf")


if __name__ == "__main__":
    main()
    print("Wrote fictional demo PDFs to", OUT)
