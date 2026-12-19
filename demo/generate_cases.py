"""Generate four more fictional tenders and eight bids. Run: python demo/generate_cases.py

The wording imitates the layout habits of real tenders, including text that must NOT be read as a
requirement. Expected results are in cases/README.md and backend/tests/test_cases.py.
"""
from generate_demo_docs import gst, local, oem, scanned, udyam, write

LABELS = dict(GSTN="GSTIN Ref", PAN="PAN Ref", UDYAM="Udyam Registration No", EPFO="EPFO Establishment Ref",
              ESIC="ESIC Employer Ref", DL="DigiLocker Document Ref", DEBAR="Debarment Clearance Ref")
FICTION = "Fictional tender for a hackathon demo. No such department or procurement exists."


def cover(company, code, *kinds, **override):
    refs = {kind: f"DEMO-{kind}-{code}" for kind in kinds} | override
    return ("Bid Cover Letter", [f"Bidder Name: {company}", "We submit our bid with these fictional references."]
            + [f"{LABELS[kind]}: {ref}" for kind, ref in refs.items()])


def tenders():
    write("cases/cctv/tender.pdf", [
        ("Bid Document - CCTV Surveillance System", [
            FICTION, "MII Compliance: Yes", "MSE Purchase Preference: Yes",
            "1. Purchase preference will be given to MSEs having valid Udyam Registration and whose credentials are "
            "validated online.",
            "2. Minimum 50% and 20% Local Content required for qualifying as Class 1 and Class 2 Local Supplier "
            "respectively.",
            "3. If the bidder is an MSE OEM of the offered products, it would be relaxed from the turnover criteria."]),
        ("Buyer Added Terms", [
            "4. The bidder must have a valid PAN No. and GST documents.",
            "5. Manufacturer Authorization: distributors shall submit an Authorization Form from the OEM, valid on the "
            "evaluation date.",
            "6. The firm should not be blacklisted or debarred by any government department.",
            "7. A supplier who fails to deliver shall be liable to be blacklisted and the deposit forfeited.",
            "8. The seller shall ensure that the invoice is raised in the name of the consignee with GSTIN of the "
            "consignee only."])])
    write("cases/security/tender.pdf", [
        ("Bid Document - Security Guard Services", [
            FICTION, "MII Compliance: No",
            "Minimum daily wage (INR) exclusive of GST: 800. Provident Fund (INR per day): 75. ESI (INR per day): 29.",
            "1. The bidder must have Permanent Account Number, ESI Registration, EPF Registration and Goods & Service "
            "Tax Registration on the date of submission.",
            "2. The agency should not be blacklisted/debarred by any Central or State Government department.",
            "3. Bidder/OEM must provide an escalation matrix of telephone numbers for service support."])])
    write("cases/stationery/tender.pdf", [
        ("Notice Inviting Quotation - Office Stationery", [
            FICTION,
            "(a) Self-attested copy of GST registration certificate and PAN card shall be enclosed.",
            "(b) A valid Udyam registration certificate must be submitted.",
            "(c) Local content of the offered items shall be not less than 20 per cent.",
            "(d) EPFO registration is not required for this purchase.",
            "(e) 100% payment will be made within 30 days of delivery."])])
    write("cases/laptops/tender.pdf", [
        ("Tender Notice - Laptop Computers", [
            FICTION,
            "1. The bidder must submit the GST registration certificate and PAN.",
            "2. Supporting documents must be shared through DigiLocker with a valid document reference.",
            "3. The offered laptops must have local content of at least 60%.",
            "4. It is mandatory to submit a valid Authorization Certificate from the Original Equipment Manufacturer "
            "(OEM)."])])
    scanned("cases/laptops/tender.pdf", "cases/laptops/tender_scanned.pdf")


def bids():
    cctv = ("GSTN", "PAN", "DEBAR")
    write("cases/cctv/bid_netra.pdf", [cover("Demo Netra Vision", "N201", *cctv), local("Demo Netra Vision", 68),
                                       oem("Demo Netra Vision", "2027-06-30")])
    write("cases/cctv/bid_drishti.pdf", [cover("Demo Drishti Cameras", "D202", *cctv), local("Demo Drishti Cameras", 42),
                                         oem("Demo Drishti Cameras", "2026-06-30")])
    write("cases/cctv/bid_watchlist.pdf", [
        cover("Demo Watchlist Traders", "W203", "GSTN", "PAN", DEBAR="DEMO-DEBAR-FLAG"),
        local("Demo Watchlist Traders", 55), oem("Demo Watchlist Traders", "2027-01-31")])
    guards = ("GSTN", "PAN", "EPFO", "ESIC", "DEBAR")
    write("cases/security/bid_suraksha.pdf", [cover("Demo Suraksha Services", "S301", *guards)])
    write("cases/security/bid_prahari.pdf", [cover("Demo Prahari Guards", "P302", *guards)])
    write("cases/stationery/bid_kagaz.pdf", [cover("Demo Kagaz Stationers", "K401", "GSTN", "PAN", "UDYAM"),
                                             udyam("Demo Kagaz Stationers", {"UDYAM": "DEMO-UDYAM-K401"}),
                                             local("Demo Kagaz Stationers", 35)])
    write("cases/stationery/bid_lekhani.pdf", [cover("Demo Lekhani Supplies", "L402", "GSTN", "PAN"),
                                               local("Demo Lekhani Supplies", 30)])
    write("cases/stationery/bid_lekhani_annexure.pdf", [local("Demo Lekhani Supplies", 15)])
    write("cases/laptops/bid_ganak.pdf", [cover("Demo Ganak Computers", "G501", "PAN", "DL"),
                                          local("Demo Ganak Computers", 64), oem("Demo Ganak Computers", "2027-12-31")])
    write("cases/laptops/bid_ganak_gst.pdf", [gst("Demo Ganak Computers", {"GSTN": "DEMO-GSTN-G501"})])
    scanned("cases/laptops/bid_ganak_gst.pdf", "cases/laptops/bid_ganak_gst_scanned.pdf")


if __name__ == "__main__":
    tenders()
    bids()
    print("Wrote fictional cases")
