# BidVerify AI · CH-09

Fictional procurement demo. All government verification is simulated. Decisions belong to officers. See [API contract and ownership](API.md) and [implementation plan](plan.md). The contract describes the target. Currently implemented are API health, a React connection indicator and standalone weighted scoring.

## Local setup

Use Python 3.12, Node 22.12+ and Tesseract with English data. In one terminal run

~~~sh
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python -m pytest -q
python -m uvicorn app.main:app --reload
~~~

In a second terminal run

~~~sh
cd frontend
# For Homebrew node@22 on Apple Silicon
export PATH="/opt/homebrew/opt/node@22/bin:$PATH"
npm install
npm run dev
~~~

Open the Vite URL. The development server proxies /api to port 8000. Check /api/health before integrating uploads.

## Scoring

Only passing checks earn weight. Both passing and failing checks count toward coverage. Unavailable and missing evidence earn no credit. Critical unresolved checks make the score provisional. See plan section 5 for risk thresholds. Tests use synthetic check inputs.

## Credits

OpenAI Codex assisted with the contract, scaffolding, scoring and tests. The starter uses FastAPI, Uvicorn, React, TypeScript, Vite, Tailwind CSS, pytest and HTTPX. Storage and document dependencies are listed in backend/requirements.txt for integration.
