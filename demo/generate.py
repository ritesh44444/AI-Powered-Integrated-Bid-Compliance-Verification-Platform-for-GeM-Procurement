from pathlib import Path
import pymupdf

def write(name, title, rows, scan=False):
    pdf = pymupdf.open()
    page = pdf.new_page()
    page.insert_text((45, 55), "DEMO   /   FICTIONAL RECORDS ONLY", fontsize=12, color=(.6,.2,.1))
    page.insert_text((45, 110), title, fontsize=21)
    for i, row in enumerate(rows):
        page.insert_text((45, 170 + 42*i), row, fontsize=13)
    if scan:
        image = page.get_pixmap(matrix=pymupdf.Matrix(2,2))
        pdf = pymupdf.open()
        page = pdf.new_page()
        page.insert_image(page.rect, pixmap=image)
    pdf.save(Path(__file__).with_name(name + ".pdf"), deflate=True)

write("tender", "T-001   /   Office equipment procurement", [
    "GSTN active registration required, weight 20, critical",
    "PAN/MCA21 identity required, weight 20, critical",
    "Udyam/MSME active registration required, weight 10",
    "EPFO evidence required, weight 10", "ESIC evidence required, weight 10",
    "DigiLocker valid credential required, weight 10",
    "Minimum local content: 50%, weight 15, critical",
    "OEM authorization valid on evaluation date required, weight 5"])
for letter, name, percent in [("A","Demo Cedar Devices",65),("B","Demo River Office",35),
                               ("C","Demo Sun Systems",70)]:
    rows = ["Company: " + name] + [
        f"{key}: DEMO-{key}-{letter}" for key in ("GSTN","PAN","UDYAM","EPFO","ESIC","DIGILOCKER")]
    rows.append(f"Debarment clearance ref: DEMO-DEBAR-{letter}")
    rows.append(f"Local content: {percent}%")
    if letter != "B":
        rows.append("OEM authorization valid until 2030-12-31")
    write("bid-"+letter, "Supplier declaration and credentials", rows)
write("conflict-A", "Supplementary declaration", ["Company: Demo Cedar Devices","Local content: 34%"])
write("scan", "Manufacturing declaration", ["Local content: 65%"], True)
