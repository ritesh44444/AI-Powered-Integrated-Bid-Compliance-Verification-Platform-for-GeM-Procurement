# CH-09 — BidVerify
## Hackathon implementation plan

**Goal:** Build and deploy a working AI-assisted bid compliance verification prototype for GeM-style procurement by 2:30 PM IST. This is an independent demonstration, not an official GeM integration or legal certification. All government portal records and tender rules used in the demo are fictional, clearly labelled simulations.

## 1. Product and success criteria

A procurement officer creates an evaluation from a tender and a bidder's documents. The system extracts requirements and evidence, calls simulated verification services, compares results, and presents an explainable score with flags. Only an authenticated officer can record the final decision, with a mandatory reason. Every automated check and decision is recorded in a tamper-evident audit log.

| Official deliverable | Minimum working implementation | Demo evidence |
|---|---|---|
| Multi-portal verification | Separate adapters for Udyam, GSTN, PAN/MCA21, EPFO, ESIC and DigiLocker; deterministic mock responses | Each adapter has request reference, timestamp and result; show one mismatch and one unavailable response |
| AI document parser | PDF text extraction, OCR fallback for scanned pages, NLP clause classification and structured field extraction; source page/snippet | Extract a local-content threshold from an actual uploaded tender and compare it with the bid declaration |
| Compliance dashboard | Per-requirement results, weighted score, risk, missing evidence, actionable recommendations | Compare two bids for the same tender; explain every deduction |
| Immutable audit trail and human sign-off | Append-only application events linked with SHA-256; DB permissions/triggers where feasible; authenticated officer approval/rejection and justification | Verify the chain and demonstrate a human decision with recorded reasoning |

**Definition of done:** all four rows work end to end on the public deployment. No button should pretend to work. Do not call a mock response live verification.

## 2. System architecture

~~~mermaid
flowchart LR
    A[Officer dashboard] --> B[FastAPI API]
    B --> C[PDF text extraction / OCR]
    C --> D[NLP clause and entity extractor]
    D --> E[Verification and rule engine]
    E --> F[Mock portal adapters]
    E --> G[Score, risk and evidence]
    G --> A
    A --> H[Human review and sign-off]
    B --> I[(PostgreSQL)]
    H --> I
    E --> J[Hash-linked audit events]
    H --> J
    J --> I
~~~

One deployable web service, not microservices. React is built into static files served by FastAPI, with API routes under /api. PostgreSQL stores records and audit events. Keep app, adapters and verification logic modular in code. A SQLite development fallback is useful; only claim durable persistence if the deployed storage is actually persistent.

### Stack

- UI: React + Vite + Tailwind CSS; a clean analyst workspace.
- API: Python, FastAPI, Pydantic.
- DB: SQLAlchemy + PostgreSQL (DATABASE_URL); schema creation/migration from a documented command.
- Documents: PyMuPDF (PDF text), Tesseract + Pillow for OCR; PDF page limits and file-size limits.
- NLP: TF-IDF similarity to documented clause categories + regex/structured extraction. Optional LLM structured field extraction if the team already has API credentials and time; validate output and require evidence. ChatGPT Plus alone does not provide API credits. No external model dependency is necessary for the baseline. Describe the actual implemented NLP honestly, and expose uncertainty.
- Audit: hashlib SHA-256, canonical JSON serialization, transactions and append-only events.
- Hosting: one Dockerized web service using available hosting, with managed PostgreSQL; deploy early. Do not rely on external official APIs.

## 3. Exact user flow

1. Log in as demo procurement officer.
2. Create tender and upload its PDF; extract and review requirements. Confirm/edit extracted rules before evaluating.
3. Create bidder, upload declaration/certificates and inspect extracted values with document/page evidence.
4. Click Run verification. Resolve intended adapter records from supplied mock identifiers. Evaluate tender-specific rules.
5. Review bidder dashboard: score, risk, flags and evidence for each check.
6. Correct low-confidence extraction or attach missing evidence; rerun evaluation, preserving old results in audit history.
7. Officer chooses qualified / not qualified / needs clarification and supplies reason. Store decision against the exact evaluation version. AI never issues final qualification.
8. Open audit timeline, verify hash chain and optionally export report.

## 4. Example tender and bid cases

Use fabricated identifiers prefixed DEMO- or otherwise unambiguously fictional and documents explicitly watermarked DEMO. Create these fixtures during the event.

Sample tender T-001: office equipment procurement. Illustrative tender requirements only, not statutory legal defaults.

| Requirement | Weight | Critical? | Example configured condition |
|---|---:|---|---|
| GSTN | 20 | Yes | Mock GSTN record active; bidder name agrees |
| PAN/MCA21 | 20 | Yes | Mock identity matches bidder |
| Udyam | 10 | No | Required in this sample tender; active record |
| EPFO | 10 | No | Mock service returns evidence complete |
| ESIC | 10 | No | Mock service returns evidence complete |
| DigiLocker | 10 | No | Mock consent/token valid and document hash matches registry |
| Local content | 15 | Yes | At least 50%, only because the sample tender specifies it |
| OEM authorization | 5 | No | Required authorization present and valid on tender evaluation date |

Add a mock debarment connector as a critical override if time allows; a positive debarment result triggers manual escalation, not automated rejection.

Bid A: all eight checks pass; score 100, low risk; officer signs qualification.
Bid B: GSTN identity mismatches, local content is 35%, OEM authorization missing; all other checks pass. Score 60, high risk due to critical failures. Officer selects clarification or non-qualification and records a reason.
Bid C: mock portal unavailable; status UNKNOWN, never FAIL or PASS by default; show pending verification.

## 5. Data contracts and scoring

### Extracted fields
Each fact contains field_name, value, confidence (heuristic or model-specific, not calibrated unless validated), document_id, page, evidence_snippet, extraction_method. Handle missing and contradictory values explicitly. Do not invent facts when the document has no evidence.

Tender rules contain id, label, field, comparator, expected_value, weight, critical, applicability, source_page, source_snippet, version. Allow officer confirmation before checks run.

### Adapter contract
Input: bidder_id, supplied_document_ref, requested_fields. Output: source, request_id, simulated=true, status (FOUND/NOT_FOUND/UNAVAILABLE), verified_fields, checked_at, explanation. Implement each adapter separately with a common interface; fixture JSON is the simulated registry. Show a retry for transient failures. Never send real identifiers or documents to mock services.

### Rule evaluation
Statuses: PASS / FAIL / MISSING / UNKNOWN / NOT_APPLICABLE. Use normalized names, dates and numbers. For names with uncertain similarity, flag manual review rather than silently pass. Check document dates only if the tender requires them. If a requirement is not applicable, exclude its weight only after the officer has confirmed applicability.

Score = 100 × sum(weights of PASS checks) / sum(weights of applicable checks).
Missing/unknown evidence receives no credit; display verification coverage separately: resolved applicable weight / applicable weight, where resolved = PASS or FAIL. Score is provisional until all applicable critical requirements are resolved. If applicable weight = 0, return N/A.

Demo risk rules (not a legally valid risk model):
- HIGH: any required critical FAIL, MISSING or UNKNOWN, or score below 60.
- MEDIUM: score 60–84.99 or unresolved noncritical requirements.
- LOW: score at least 85 with every applicable check resolved and no critical failures.

Always show reasons, rule weight, extracted value, registry value and evidence references. Recommendations are specific remedial actions, e.g., request missing OEM authorization or clarify a GSTN mismatch. They are not final legal advice or decisions.

## 6. Database schema

- users: id, email, password_hash, role.
- tenders: id, title, evaluation_date, rules_json, rules_version, confirmed_by, created_at.
- bidders: id, tender_id, company_name, mock_identifiers_json, created_at.
- documents: id, bidder_id nullable, tender_id, type, original_filename, sha256, extracted_facts_json, created_at.
- evaluations: id, bidder_id, rules_snapshot_json, score, coverage, risk, state, created_at.
- checks: id, evaluation_id, rule_id, status, weight, critical, extracted_json, registry_json, evidence_json, reason, simulated.
- decisions: id, evaluation_id, officer_id, outcome, reason, created_at.
- audit_events: id, sequence, evaluation_id nullable, actor, action, payload_json, timestamp_utc, previous_hash, event_hash.

Store demo-only document content with bounded size, or discard original bytes after extraction while preserving hash, source and extracted evidence. Never commit real documents, credentials or personal identifiers.

### Audit integrity

Serialize canonical event content with sorted keys and stable separators. Compute event_hash = SHA256(canonical_json({sequence, actor, action, timestamp_utc, evaluation_id, payload, previous_hash})). Link to the previous event hash (genesis uses a fixed zero hash). Serialize concurrent append operations with a DB transaction and lock; validate sequence, previous hash, recomputed hash and stored head. Record uploads, corrections, verification attempts/results, rule version changes and officer decisions. Store check results and audit events atomically where practical.

Do not implement UPDATE/DELETE endpoints for audit events. In PostgreSQL use a dedicated restricted application role and an append-only trigger if feasible. Expose GET /api/audit/verify to test chain continuity. This is tamper-evident, not absolute immutability against a privileged attacker who can rewrite the database and recalculate hashes. Independent signed/offsite chain-head anchoring is a production extension. Be explicit about this limitation when presenting.

## 7. API contract (agree on this before coding)

| Method | Endpoint | Purpose |
|---|---|---|
| POST | /api/auth/login | Officer authentication |
| POST | /api/tenders | Create tender |
| POST | /api/tenders/{id}/documents | Multipart tender upload + extraction |
| PUT | /api/tenders/{id}/rules | Confirm extracted rules and version |
| POST | /api/tenders/{id}/bidders | Create bidder |
| POST | /api/bidders/{id}/documents | Upload and extract certificate |
| POST | /api/bidders/{id}/verify | Run checks; create new evaluation |
| GET | /api/evaluations/{id} | Score, coverage, risk, checks and evidence |
| POST | /api/evaluations/{id}/decision | Human sign-off, reason required |
| GET | /api/evaluations/{id}/audit | Evaluation audit timeline |
| GET | /api/audit/verify | Chain validation |
| GET | /api/health | Deployment readiness |

Return typed JSON and consistent error responses. Require bearer token/session on officer actions. Do not accept client-supplied role or score. Backend owns authorization and evaluation calculations.

## 8. UI: four screens only

1. Tender workspace: create tender, upload, show parsed rules, confirm.
2. Bidder workspace: document checklist, upload, extracted evidence, run verification.
3. Compliance dashboard: compare bidders, score and verification coverage, risk and critical flags; filter a check table by status; selected row displays evidence and recommendation.
4. Officer review and audit: decision buttons, required rationale, append-only event table with chain verification status.

Polished UI is valuable after the entire workflow works. Avoid unnecessary landing pages, chatbots, fake logos, decorative charts and unimplemented actions.

## 9. Repository structure

~~~
bidverify/
  backend/
    app/
      main.py
      db.py
      models.py
      schemas.py
      auth.py
      routes/
      services/
        parser.py
        rules.py
        scoring.py
        audit.py
        connectors/
          base.py
          udyam.py
          gstn.py
          identity.py
          epfo.py
          esic.py
          digilocker.py
      fixtures/
    tests/
    requirements.txt
  frontend/
    src/
      pages/
      components/
      api/
    package.json
  demo/
    tender.pdf
    bidder_a/
    bidder_b/
  Dockerfile
  .env.example
  .gitignore
  README.md
  plan.md
~~~

No generated source code before the permitted event window. Commit actual incremental work, attribute libraries and AI use, and follow organizer rules.

## 10. Parallel team ownership

For four members:
- A (Ritesh): backend, schema, REST integration, scoring, authentication, deployment; merge and own overall architecture.
- B: PDF/OCR/NLP extraction, evidence structures, fixtures and extraction tests.
- C: mock verification adapters, rule evaluation and audit chain; coordinate interfaces with A.
- D: React dashboard, API integration, demo flow and PPT; coordinate test fixtures with B.

For three: A takes backend + audit, B takes document parsing + connectors/rules, C takes UI + PPT. For two: split API/domain + UI/document parsing; deploy at the halfway point. Have everyone understand their components and the full data flow.

## 11. Timebox (9:00 AM–2:30 PM IST; adjust remaining blocks if starting later)

| Time | Milestone |
|---|---|
| 09:00–09:15 | Repo, contract, task split, demo rules; begin hosting account/database setup |
| 09:15–10:15 | Skeleton API/UI, text PDF parser, mock adapters, database, scoring and initial fixtures in parallel |
| 10:15–11:00 | First integrated flow: upload → verified results → dashboard; deploy skeleton |
| 11:00–11:45 | Human sign-off and audit log; test complete Bid A and Bid B on deployment |
| 11:45–12:20 | OCR fallback, evidence snippets, missing/unknown handling, third case; tighten UI |
| 12:20–12:50 | Mandatory tests, deployment check, data persistence and security check |
| 12:50–13:30 | Measure extraction/check results and record demo; README and PPT in parallel |
| 13:30–14:00 | Fix blockers only; judge demo rehearsal and public URL test from another device |
| 14:00–14:30 | Code freeze, repository/PPT/live URL submission; contingency buffer |

Hard gate at 11:45: all four deliverables must be working at least minimally. If behind, drop optional report export, LLM, elaborate charts and debarment extension before cutting required capabilities. Do not drop human sign-off or evidence. If OCR fails, transparently support text PDFs and mark scanned documents as manual review; disclose incomplete OCR deliverable.

## 12. Acceptance tests

- Text PDF extracts configured threshold, source page and local-content declaration.
- Scanned PDF either succeeds through OCR or visibly reports extraction failure.
- Bid A produces all PASS, 100 score and low risk.
- Bid B produces expected statuses, 60 score, high risk, three actionable flags.
- Bid C unavailable portal becomes UNKNOWN and lowers coverage without claiming fraud.
- Missing document, mismatched name, invalid numeric value and duplicate upload do not crash the API.
- Confirmed nonapplicable requirement is excluded only from correct version of scoring.
- Unauthenticated/non-officer requests cannot sign decisions.
- Sign-off requires reason and records authenticated identity, timestamp and evaluation ID.
- Rerun leaves previous evaluation and decision history intact.
- Audit validation passes for clean log; changing a copied test event breaks verification.
- Public deployment works from a second device; no secrets in Git, frontend or reports.
- Demo data are fictional and mock connectors labelled everywhere.
- Benchmark a small labelled set of fields and checks; report actual counts, accuracy and errors plus extraction/runtime timings. Never invent metrics or generalize tiny synthetic results.

## 13. Presentation (3–4 minutes, adjust to judges' time)

- 0:00–0:30: procurement bottleneck; explain prototype and mock scope.
- 0:30–1:00: upload tender, inspect extracted threshold and confirm rule.
- 1:00–2:00: verify two bidders, show why their scores differ and open evidence.
- 2:00–2:45: officer sign-off and audit chain verification; explain human control.
- 2:45–3:15: architecture, measured tests and limitations.
- 3:15–3:45: impact and production roadmap (authorized government adapters, stronger audit anchoring, validation on representative data).

PPT: problem, architecture, core workflow, demo results with actual measurements, limitations and roadmap. Include GitHub and live URL. README must include run instructions, demo login, fixture provenance, scoring, mock scope, assumptions, AI/tool acknowledgements and architecture.

## 14. Prompt to start Codex with

Read plan.md first. Build only the assigned module; do not change the agreed contracts without informing the team. Implement real behavior and unit tests, use fictional demo records, and label every government connector as simulated. Keep commits small and intelligible. Respect the event deadline; no unnecessary services or features. Report what works, what tests were run, what is incomplete, and how to run it. Do not expose secrets or claim that the prototype makes legal qualification decisions.

First action: create the repo, agree on the interfaces in section 7, assign tasks, then build a minimal end-to-end path. Verify the deployed happy path before polishing.

## 15. Design decisions and known limits

Chosen stack, score weights, risk thresholds, fictional sample rules, team roles and schedule are engineering recommendations rather than organizer-prescribed requirements. The prototype cannot certify compliance with current law or government programs. It uses simulated portal responses; AI extraction is advisory; authorized live integrations, robust OCR evaluation, privacy controls, production authentication and independent audit anchoring require further work. Make those distinctions visible in the demo and documentation.
