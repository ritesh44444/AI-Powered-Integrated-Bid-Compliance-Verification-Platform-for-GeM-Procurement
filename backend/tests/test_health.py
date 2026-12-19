from fastapi.testclient import TestClient
from sqlalchemy.exc import OperationalError

from app.main import app


def test_health(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/health.db")
    with TestClient(app) as client:
        assert client.get("/api/health").json() == {"status": "ok"}


def test_health_fails_when_the_database_cannot_connect(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/health.db")

    def unavailable():
        raise OperationalError(None, None, TimeoutError("database connection timed out"))

    with TestClient(app) as client, monkeypatch.context() as patch:
        patch.setattr(app.state.engine, "connect", unavailable)
        response = client.get("/api/health")
        assert response.status_code == 503
        assert response.json() == {"detail": "Database unavailable"}
