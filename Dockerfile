FROM node:22-bookworm-slim AS ui
WORKDIR /build
COPY frontend/package*.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 SERVE_UI=1
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-eng \
    && rm -rf /var/lib/apt/lists/* && useradd --create-home officerapp
WORKDIR /srv/backend
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/app ./app
COPY --from=ui /build/dist /srv/frontend/dist
USER officerapp
EXPOSE 8000
CMD ["sh","-c","test -n \"$OFFICER_PASSWORD\" && test -n \"$DATABASE_URL\" || { echo 'Set OFFICER_PASSWORD and DATABASE_URL'; exit 1; }; exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
