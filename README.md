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
export OFFICER_PASSWORD="$(python -c 'import secrets; print(secrets.token_urlsafe(24))')"
printenv OFFICER_PASSWORD
SERVE_UI=1 python -m uvicorn app.main:app --port 8000
~~~

Open http://127.0.0.1:8000 and enter the generated password privately. The UI uses the demo officer account. For frontend hot reloading run npm run dev in frontend/ in another terminal. Vite proxies /api to port 8000. SQLite is the local default. Set DATABASE_URL for PostgreSQL. See [backend setup and deployment](backend/README.md) and [API contract](API.md).

## Five-minute demo

1. Choose Upload. Use [tender.pdf](demo/tender.pdf) and evaluation date 2026-12-19. Inspect the extracted rules and confirm the 50% minimum.
2. Enter any company name: it is only a label, and registry records are compared with the name inside the documents. Extract evidence, run verification and inspect a check. Choose Upload again to add another bidder to the same tender.
3. Open Bidder Comparison. Inspect the GSTN mismatch, 35% declaration and missing OEM authorization for Demo River Office. The unavailable EPFO response for Demo Sun Systems is unknown.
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

The integrated parser uses English TF-IDF clause matching, keyword boosts and pattern matching with PyMuPDF and Tesseract. Confidence is heuristic. The shared simulated registry adapter uses fictional records. DigiLocker checks a reference and company only. The audit chain is tamper-evident against ordinary modifications. A database administrator could rewrite it. The workspace reads the full event history and uses a single demo officer, suitable for small demos.

Claude Code assisted with the document module. Frontend visual redesign (frontend/) generated with Claude Code, reviewed by P3. OpenAI Codex assisted with implementation, integration, tests and documentation. Libraries include React, TypeScript, Vite, Tailwind CSS, Lucide, FastAPI, Uvicorn, SQLAlchemy, Pydantic, psycopg, PyMuPDF, Pillow, pytesseract, scikit-learn, ReportLab, pytest and HTTPX.
