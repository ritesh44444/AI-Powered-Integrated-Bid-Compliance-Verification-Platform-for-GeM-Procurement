# e-Anupalan backend and operations

The backend handles officer accounts, document intake, compliance checks, scoring, decisions, and audit verification. See the [API contract](../API.md) for request payloads and the document and registry interfaces.

## Local API

From backend/ with Python 3.12, in bash or zsh:

~~~sh
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m pytest -q
ALLOW_LOCAL_OFFICER_REGISTRATION=1 python -m uvicorn app.main:app --host 127.0.0.1 --reload
~~~

Create an account in the portal or at POST /api/auth/register and reuse your chosen credentials at POST /api/auth/login. Open http://127.0.0.1:8000/docs and enter the returned token under Authorize. Officers have separate accounts in one shared workspace. The database stores salted Argon2id hashes. Four-hour bearer sessions live in memory and expire when the server restarts. Use one worker. Existing setups can still authenticate their configured legacy account if `OFFICER_PASSWORD` is set.

Default SQLite data lives in bidverify.db. Set DATABASE_URL to a PostgreSQL 14+ URL before startup for persistent deployment. SQLAlchemy creates the schema and triggers at startup. Use a dedicated database and role with schema creation rights. Only point TEST_DATABASE_URL at a disposable test database. Tests write records there.

## Integration

The parser and simulated registry adapter run against fictional PDF fixtures in `tests/test_integrated.py`. To serve the built UI locally, run `npm ci` and `npm run build` in `frontend/`, then set `SERVE_UI=1` and restart the API. For frontend development, `npm run dev` uses the Vite proxy.

Use demo/tender.pdf with date 2026-12-19. Confirm the eight rules and create separate bidders for the following fictional cases.

| Document | Company | Expected score | Coverage | Risk |
|---|---|---:|---:|---|
| bid-A.pdf | Demo Cedar Devices | 100 | 100 | LOW |
| bid-B.pdf | Demo River Office | 60 | 95 | HIGH |
| bid-C.pdf | Demo Sun Systems | 90 | 90 | MEDIUM |

The second bid has a GSTN mismatch, a 35% declaration and missing OEM authorization. The third has an unavailable simulated EPFO record. The officer supplies the decision and mandatory reason. An unresolved critical check marks the score provisional. Missing and unknown evidence receive zero weight toward the numerator. The score never signs a decision.

## Storage and limits

The officer_accounts table stores usernames and password hashes. The audit_events and audit_head tables hold the immutable event sequence with tender data, document digests and extraction evidence, confirmed rules, bidder records, attempts, checks, evaluation snapshots and decisions. Original PDF bytes are discarded. A PostgreSQL row lock or SQLite immediate transaction serializes writers. Each event includes the previous hash and a SHA-256 digest of canonical JSON. Verification checks content, ordering and the saved head. Database triggers reject updates and deletes. A privileged database owner could rewrite the chain and head. This is tamper-evident and suited to small demos. No independent external anchor or production identity provider is included.

The MVP uses fictional references only. All registry adapters are simulated. DigiLocker checks the active demo reference and company only. No live consent or document signature verification is performed.

## Deployment

### Deploy to Render

1. Create or reuse a PostgreSQL database. For Render Postgres, use the same workspace and Singapore region as the web service so you can use its Internal Database URL. A fresh database starts with an empty workspace.
2. For a new deployment, go to **New → Blueprint**, select the GitHub repository and use `render.yaml` on `main`. If the web service already exists, keep it and select `main` and the root Dockerfile in its settings.
3. Set the environment variables below. On an existing service, open **Environment** and add new secrets there before choosing **Save and deploy**. Render only prompts for Blueprint secret values during initial setup.

| Render variable | Value |
|---|---|
| `DATABASE_URL` | The PostgreSQL connection URL. Use the internal URL for a Render database in the same region and workspace. |
| `OFFICER_REGISTRATION_CODE` | A private code you choose and share with the officers who need to register. Remove the variable to close registration. Existing accounts keep working. |
| `GEMINI_API_KEY` | A key from the [Google AI Studio API keys page](https://aistudio.google.com/api-keys). FastAPI uses this key for all signed-in users. |
| `GEMINI_MODEL` | Optional override for `gemini-helium`. Set it to a Gemini model available to your project. |

Render builds React and FastAPI together from the root Dockerfile with English Tesseract. The Blueprint runs one OCR worker on the free web plan. To build locally with Docker, run `docker build -t bidverify .` from the repository root.

When the service is live, open `/api/health`. It reports whether the web process can connect to PostgreSQL. Then register an account, upload a fictional tender and bid, run verification and open **Ask AI**. Ask why the bidder got its score and check that the answer cites the case. The server sends the needed case data to Gemini, and all chatbot requests use the same Google project's quota.

OpenAI Codex assisted with implementation, tests and documentation. The service uses FastAPI, Pydantic, Uvicorn, SQLAlchemy, psycopg and Python hashlib. Tests use pytest and HTTPX. Parser integration uses PyMuPDF and pytesseract.
