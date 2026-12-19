# e-Anupalan · ई-अनुपालन

**Bid compliance review for GeM procurement teams**

Review technical tenders, verify bidder submissions, and record an auditable decision in one workspace. e-Anupalan extracts requirements from tender PDFs, checks bid evidence against officer-confirmed rules, and shows what contributed to each finding. Officers retain final decision authority.

[**Open the live workspace**](https://bidverify-ai-6lvs.onrender.com) · [Features](#features) · [Architecture](#architecture) · [Tech stack](#tech-stack) · [Run locally](#run-locally) · [Sample walkthrough](#sample-walkthrough) · [Deployment](backend/README.md#deploy-to-render)

Sign in with an officer account to review cases. The hosted workspace uses simulated registries and is intended for fictional bidder records.

![Officer workspace showing three fictional bids, review categories, scores, and open findings](docs/images/workspace.png)

## Features

- **Tender requirements and PDF evidence.** Extracts clauses from digital and scanned PDFs. Officers choose which requirements apply and can confirm weights, critical checks, and thresholds such as minimum local content.
- **Bid verification.** Simulates GSTN, Udyam/MSME, PAN/MCA21, EPFO, ESIC, DigiLocker, and debarment checks. Evaluates local-content declarations and OEM authorization where required. Flags conflicting values, missing evidence, and verification failures separately.
- **Explainable review queue.** Shows Pass, Needs review, or Risky alongside a weighted compliance score, coverage, and risk. Each finding links to its evidence and the applicable tender clause when available. Officers can search by bidder, GSTIN, or tender and filter to pending decisions.
- **Tender IDs and bid revisions.** Gives each tender a stable ID and checks for duplicate uploads. A verified revision becomes current while previous evaluations and decisions remain available.
- **Officer sign-off and audit verification.** Named officer accounts can qualify, disqualify, or request clarification with a mandatory reason. The hash-linked audit journal records automated checks and officer decisions and can be verified in the portal.
- **Read-only AI assistant.** Gemini streams answers about the current case, scores, uploaded document text, and audit history, with links to the records it consulted. Verification and scoring work independently of the assistant.

## Architecture

```mermaid
flowchart LR
    Officer["Procurement officer"] --> Workspace["React workspace"]
    Workspace --> API["FastAPI"]
    subgraph Service["Single Docker web service"]
        API --> Parser["PDF extraction and OCR"]
        API --> Engine["Rules and weighted scoring"]
        Engine --> Registries["Simulated registry adapters"]
        API --> Assistant["Read-only case assistant"]
    end
    API --> Database["PostgreSQL or local SQLite"]
    Assistant --> Database
    Assistant --> Gemini["Gemini API, optional"]
```

FastAPI serves the React build and the authenticated API from one container. The backend stores account records, extracted page text, and a hash-linked audit journal. The parser proposes clauses and extracts bidder facts. The verification engine applies officer-confirmed rules and saves an evaluation snapshot. The assistant reads these records through server-side lookups, while officer actions go through the normal sign-off API.

## Why e-Anupalan

The clearest example is **Demo River Office**. Open its local-content finding to see the **35%** bidder declaration against the tender's **50%** minimum. The same review records a GSTN ownership mismatch and a missing OEM authorization. An officer can inspect the evidence, request clarification, and later compare a revised bid with the original evaluation.

| Related approach | What e-Anupalan adds for this workflow |
|---|---|
| Manual PDF and spreadsheet review | Extracted clauses, weighted results, and officer remarks sit in the same case, so a reviewer can trace a finding back to its source. |
| Business verification APIs such as [Surepass](https://surepass.io/business-verification/) | Registry responses are one input to tender-specific evaluation, alongside the actual bid PDFs, local content, OEM requirements, and officer judgment. |
| Enterprise supplier management such as [SAP Ariba](https://help.sap.com/docs/strategic-sourcing/supplier-management-setup-and-administration/what-is-supplier-management-in-sap-ariba-supplier-management-solutions) | The workspace concentrates on evidence review for a single GeM technical bid, including version history and an auditable officer decision. |

These comparisons describe the workflow. Comparative speed and accuracy have yet to be benchmarked.

## Tech stack

| Layer | Technologies | Why we chose them |
|---|---|---|
| Officer workspace | React, TypeScript, Vite, Tailwind CSS | React and TypeScript support reusable review components and typed data. Vite simplifies local development and builds, and Tailwind keeps styling consistent. |
| Backend API | Python, FastAPI, Pydantic | Python brings the document and analysis libraries into one runtime. FastAPI and Pydantic validate uploads, rules, and evaluation responses. |
| Document extraction | PyMuPDF, Tesseract, scikit-learn | PyMuPDF reads selectable text and renders scanned pages. Tesseract handles English OCR. TF-IDF and keyword matching suggest tender clauses for officer review. |
| Verification and audit | SQLAlchemy, PostgreSQL, SQLite, SHA-256 | SQLAlchemy supports a file-based local setup and a shared PostgreSQL deployment. Transactions coordinate audit writes, and linked hashes allow the journal's integrity to be checked. |
| AI assistant | Gemini with read-only lookups | The assistant can answer natural-language questions from stored evidence while the rule engine keeps scoring reproducible. |
| Packaging and tests | Docker, Render, pytest, HTTPX | Docker packages the frontend, API, and OCR runtime together. The Render Blueprint configures hosting, and the tests cover extraction, API workflows, verification, and audit integrity. |

## Run locally

Use Python 3.12, Node 22.12+ and Tesseract with English data. From the repository root in bash or zsh, run the following commands. If Homebrew installed node@22 on Apple Silicon, first run `export PATH="/opt/homebrew/opt/node@22/bin:$PATH"`.

~~~sh
cd frontend
npm ci
npm run build
cd ../backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m pytest -q
ALLOW_LOCAL_OFFICER_REGISTRATION=1 SERVE_UI=1 python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
~~~

Open http://127.0.0.1:8000, select **Register** and choose your username and password. The local setup above enables registration over loopback. Set `OFFICER_REGISTRATION_CODE` for a shared deployment and give it privately to the officers who should be able to register. For frontend hot reloading run npm run dev in frontend/ in another terminal. Vite proxies /api to port 8000. SQLite is the local default. Set DATABASE_URL for PostgreSQL. See [backend setup and deployment](backend/README.md) and [API contract](API.md).

## Reviewing submissions

Each tender has a stable reference such as T-000001. Use **Upload** and select the existing tender for further bids. Identical tender PDFs are blocked even if renamed. For a correction, select **Revised bid** and the company, then upload the full replacement set. The old version stays current until verification succeeds. Open the bidder file to inspect earlier checks and decisions.

The overview groups bids by tender and company name, ignoring case and repeated spaces. A failed check or high or critical risk is **Risky**. Remaining incomplete, provisional or unverified results **Need review**. **Pass** requires all applicable checks to pass. Only an officer can qualify a bidder.

## Sample walkthrough

1. Choose Upload. Use [tender.pdf](demo/tender.pdf) and evaluation date 2026-12-19. Inspect the extracted rules and confirm the 50% minimum.
2. Use the company names below to keep revisions grouped consistently. Verification compares registry records with the name extracted from the documents. Extract evidence, run verification and inspect a check. Choose Upload again to add another bidder to the same tender.
3. Open Bids. Inspect the GSTN mismatch, 35% declaration and missing OEM authorization for Demo River Office. The unavailable EPFO response for Demo Sun Systems is unknown.
4. Record a decision with a reason. In Audit Trail verify the chain. Reload and sign back in to check persistence. Rerunning preserves the old evaluation and decision.

| PDF | Fictional company | Expected score | Coverage | Risk |
|---|---|---:|---:|---|
| [A](demo/bid-A.pdf) | Demo Cedar Devices | 100 | 100% | Low |
| [B](demo/bid-B.pdf) | Demo River Office | 60 | 95% | High |
| [C](demo/bid-C.pdf) | Demo Sun Systems | 90 | 90% | Medium |

For inconsistent evidence upload [conflict-A.pdf](demo/conflict-A.pdf) alongside bid A before verification. [scan.pdf](demo/scan.pdf) tests OCR. [demo/cases](demo/cases/README.md) has four more fictional tenders with expected results. The [document module](backend/app/services/README_parser.md) includes three additional multi-file cases, a scanned sample and regeneration instructions.

## AI assistant

The round button at the bottom right opens a chat. It answers about the record on screen: the open tender, or the open bidder and selected check. The register, decision and ledger screens cover every case. Set GEMINI_API_KEY on the server, or put it in backend/.env (ignored by Git), to turn it on. Everything else works without it. GEMINI_MODEL changes the model from gemini-helium.

Gemini can look up tenders, bidders, saved document text and the ledger through five read-only functions in [assistant.py](backend/app/services/assistant.py). It cannot change a rule, score or decision, and questions are not recorded in the ledger. Case data needed for an answer is sent to Google, whose free tier may use it to improve its products, so keep to fictional bids and public tenders. Document text is saved at upload, so files uploaded before this feature cannot be searched.

## Interpretation and limits

Score is passing weight divided by applicable weight, multiplied by 100. Coverage counts both passes and failures. Missing and unavailable evidence earn no credit. Unresolved critical checks make the score provisional. Risk follows [plan section 5](plan.md). The UI reads persisted server evaluations and never substitutes local scores if the API fails.

The integrated parser uses English TF-IDF clause matching, keyword boosts and pattern matching with PyMuPDF and Tesseract. Confidence is heuristic. The shared simulated registry adapter uses fictional records. DigiLocker checks a reference and company only. The audit chain is tamper-evident against ordinary modifications. A database administrator could rewrite it. The workspace reads the full event history. Registered officers share the workspace and each action records the signed-in username.

Claude Code assisted with the document module. Frontend visual redesign (frontend/) generated with Claude Code, reviewed by P3. OpenAI Codex assisted with implementation, integration, tests and documentation. Libraries include React, TypeScript, Vite, Tailwind CSS, Lucide, FastAPI, Uvicorn, SQLAlchemy, Pydantic, psycopg, PyMuPDF, Pillow, pytesseract, scikit-learn, ReportLab, pytest and HTTPX.
