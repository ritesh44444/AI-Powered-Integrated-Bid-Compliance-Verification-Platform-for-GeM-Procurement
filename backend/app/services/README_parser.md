# Document intelligence and simulated registries

Covers `parser.py`, `rules.py`, `../fixtures/registry.json` and `demo/`. This code was AI-generated with Claude Code and reviewed by the team.

Every registry response is **simulated**. Nothing contacts a government service, and all companies and `DEMO-` references are fictional.

## Functions

| Function | Returns |
|---|---|
| `parser.parse_tender(pdf: bytes, document_id: str)` | `{document_id, rules, warnings}` |
| `parser.parse_bid(pdf: bytes, document_id: str)` | `{document_id, facts, warnings}` |
| `rules.lookup(key: str, ref: str)` | `{source, simulated, request_id, checked_at, status, verified_fields, explanation}` |

Unreadable input produces warnings, not exceptions. Types are in `API.md` and `app/schemas.py`.

## Fact conventions

| field_name | value |
|---|---|
| GSTN, PAN_MCA21, UDYAM, EPFO, ESIC, DIGILOCKER | Reference matching `DEMO-[A-Z0-9-]+`, or `INVALID` if malformed |
| LOCAL_CONTENT | Number from 0 to 100, or `INVALID` |
| OEM | Authorization expiry as `YYYY-MM-DD`, or `INVALID` |
| COMPANY | Name after Bidder, Bidder Name, Legal Name, Company, Company Name or Name of Enterprise |
| UNREADABLE | Marks a page or document that could not be read |

- Absent evidence, including "Not provided", gives no fact. The engine reports MISSING.
- Different values for one key are all kept. The engine reports UNKNOWN.
- Numeric dates are read as DD/MM/YYYY unless the year comes first.
- Confidence is a fixed heuristic, not a measured probability: 0.9 labelled, 0.7 unlabelled, multiplied by 0.8 for OCR.

## How extraction works

1. PyMuPDF reads the text layer. Limits are 10 MB, 200 pages and 20 scanned pages. The upload API has its own lower limit of 5 MiB. Pages past a limit are reported as unreadable.
2. A page with fewer than 30 characters is rendered at 300 dpi (less for very large pages) and read by Tesseract through pytesseract. If OCR fails, the page gives an UNREADABLE fact and a warning. Blank pages are skipped.
3. Tender text is split into clauses. Each is compared with a short seed description per requirement using TF-IDF cosine similarity, plus boosts for keywords and obligation wording. Regex reads the local-content threshold.
4. Bid values come from label-aware regex. No language model or trained classifier is used.

Tender rules use the weights in `plan.md` section 4. A requirement with no matching clause, or one described as not required or optional, is returned with `applicable=false` and a warning. If local content is mentioned without a clear threshold, `expected_value` is UNSET until the officer enters a percentage or excludes the rule and a warning asks the officer to set it. An unreadable tender returns no rules. The officer must confirm all rules.

## Simulated registry

`registry.json` has `{key: {"records": {ref: {company, status}}, "unavailable": [ref]}}`. Results are deterministic except `request_id` and `checked_at`. Each attempt waits 100–300 ms, and unavailable references are retried twice. Set `DI_MOCK_DELAY=0` to remove the wait.

## Demo cases

Regenerate the PDFs from the repository root with `python demo/generate_demo_docs.py`. Use evaluation date 2026-12-19 and upload every PDF in a bidder's folder.

| Files | Company | Score | Coverage | Risk | Not passing |
|---|---|---:|---:|---|---|
| `bidder_a/` | Alpha Demo Systems Pvt Ltd | 100 | 100 | LOW | None |
| `bidder_b/` | Demo Technologies Pvt Ltd | 60 | 95 | HIGH | GSTN and LOCAL_CONTENT FAIL, OEM MISSING |
| `bidder_c/` | Gamma Demo Supplies Pvt Ltd | 80 | 80 | HIGH | GSTN UNKNOWN (registry unavailable) |
| `bid-A.pdf` | Demo Cedar Devices | 100 | 100 | LOW | None |
| `bid-B.pdf` | Demo River Office | 60 | 95 | HIGH | GSTN and LOCAL_CONTENT FAIL, OEM MISSING |
| `bid-C.pdf` | Demo Sun Systems | 90 | 90 | MEDIUM | EPFO UNKNOWN (registry unavailable) |

The registry also holds the references used by `demo/generate.py`, the earlier prototype generator. Running that script overwrites `tender.pdf`, `bid-*.pdf` and `conflict-A.pdf` with its simpler versions. `scan.pdf` also comes from it.

The single-file bids and `conflict-A.pdf` serve `tests/test_integrated.py`. `scanned_sample.pdf` is image-only and exercises OCR.

## Limits

- Tested only on the synthetic PDFs here. No accuracy figure is claimed for real tenders.
- English only. Unusual labels, complex tables and clauses that run across pages can be missed.
- OCR can misread a reference. Check the snippet before relying on it.
- An image on a page that also has 30 or more characters of text is not read by OCR.
- Documents are not checked for authenticity, signatures or tampering.
