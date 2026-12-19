# e-Anupalan (ई-अनुपालन) · CH-09

A single FastAPI service serves a React officer workspace. All six government registries are simulated. Use fictional PDFs and DEMO- references only. Officers confirm tender rules and personally sign a decision with reasons. This is a hackathon prototype with no legal authority.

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

## Five-minute demo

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
