# BidVerify AI • backend handoff

Member 1 owns the API, database, compliance, scoring, sign-off, audit and deployment. See [API.md](../API.md) for payloads and the parser and registry interfaces.

## Local API

From backend/ with Python 3.12, in bash or zsh:

~~~sh
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
export OFFICER_PASSWORD="$(python -c 'import secrets; print(secrets.token_urlsafe(24))')"
python -m pytest -q
python -m uvicorn app.main:app --reload
~~~

Set your own private temporary password instead of generating one if preferred. To see the generated value locally use `printenv OFFICER_PASSWORD` in the same shell before starting Uvicorn. Do not share it in Git. Sign in as `officer` at POST /api/auth/login. Open http://127.0.0.1:8000/docs and enter the returned token under Authorize. The demo uses one officer and in-memory four-hour bearer sessions. A process restart expires sessions. Use one worker.

Default SQLite data lives in bidverify.db. Set DATABASE_URL to a PostgreSQL 14+ URL before startup for persistent deployment. SQLAlchemy creates the schema and triggers at startup. Use a dedicated database and role with schema creation rights. Only point TEST_DATABASE_URL at a disposable test database. Tests write records there.

## Integration

Merge Member 2's parser.py and rules.py and the demo PDFs before the full smoke test. Member 2 supplies lookup(key, ref), Member 1 evaluates rules. Merge the React client separately. Check that test_integrated.py runs without skipping. To serve the built UI locally, run npm ci and npm run build in frontend/ then set SERVE_UI=1 and restart the API. Otherwise use the Vite proxy.

Use demo/tender.pdf with date 2026-12-19. Confirm the eight rules and create separate bidders for the following fictional cases.

| Document | Company | Expected score | Coverage | Risk |
|---|---|---:|---:|---|
| bid-A.pdf | Demo Cedar Devices | 100 | 100 | LOW |
| bid-B.pdf | Demo River Office | 60 | 95 | HIGH |
| bid-C.pdf | Demo Sun Systems | 90 | 90 | MEDIUM |

The second bid has a GSTN mismatch, a 35% declaration and missing OEM authorization. The third has an unavailable simulated EPFO record. The officer supplies the decision and mandatory reason. An unresolved critical check marks the score provisional. Missing and unknown evidence receive zero weight toward the numerator. The score never signs a decision.

## Storage and limits

The two tables are audit_events and audit_head. The immutable event sequence stores tender data, document digests and extraction evidence, confirmed rules, bidder records, attempts, checks, evaluation snapshots and decisions. Original PDF bytes are discarded. A PostgreSQL row lock or SQLite immediate transaction serializes writers. Each event includes the previous hash and a SHA-256 digest of canonical JSON. Verification checks content, ordering and the saved head. Database triggers reject updates and deletes. A privileged database owner could rewrite the chain and head. This is tamper-evident and suited to small demos. No independent external anchor or production identity provider is included.

The MVP uses fictional references only. All registry adapters are simulated. DigiLocker checks the active demo reference and company only. No live consent or document signature verification is performed.

## Deployment

From the integrated repository root build with `docker build -t bidverify .`. Pass a private PostgreSQL DATABASE_URL and OFFICER_PASSWORD via environment variables. The image builds React, installs English Tesseract and serves the UI and FastAPI together. Use render.yaml as a Render Blueprint after merging into the deployment branch. Set the officer password privately and verify the region and plan are available. Check /api/health, then repeat uploads, decision, retrieval after restart and audit verification before presenting a public URL. Health checks only establish process availability.

OpenAI Codex assisted with implementation, tests and documentation. The service uses FastAPI, Pydantic, Uvicorn, SQLAlchemy, psycopg and Python hashlib. Tests use pytest and HTTPX. Parser integration uses PyMuPDF and pytesseract.
