import secrets

from fastapi.testclient import TestClient

from app import db
from app.main import app


def test_registered_officers_persist_and_audit_actions_under_their_own_names(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path}/accounts.db")
    monkeypatch.delenv("OFFICER_PASSWORD", raising=False)
    monkeypatch.delenv("ALLOW_LOCAL_OFFICER_REGISTRATION", raising=False)
    code = secrets.token_urlsafe(20)
    monkeypatch.setenv("OFFICER_REGISTRATION_CODE", code)
    password = secrets.token_urlsafe(20)
    register = "/api/auth/register"
    login = "/api/auth/login"

    with TestClient(app) as client:
        assert client.get("/api/auth/registration").json() == {"mode": "code"}
        assert client.post(register, json={"username": "Taylor", "password": password}).status_code == 403
        assert client.post(register, json={
            "username": "Taylor", "password": "short", "registration_code": code,
        }).status_code == 422

        tokens = {}
        for username in ("Taylor", "Jordan"):
            response = client.post(register, json={
                "username": username, "password": password, "registration_code": code,
            })
            assert response.status_code == 201
            tokens[username] = {"Authorization": "Bearer " + response.json()["access_token"]}

        assert client.post(register, json={
            "username": "TAYLOR", "password": password, "registration_code": code,
        }).status_code == 409
        assert client.post(login, json={"username": "Taylor", "password": "another password"}).status_code == 401
        with app.state.engine.connect() as connection:
            hashes = connection.scalars(db.select(db.accounts.c.password_hash)).all()
            assert len(set(hashes)) == 2
            assert all(value.startswith("$argon2id$") and password not in value for value in hashes)

        for username, headers in tokens.items():
            response = client.post("/api/tenders", headers=headers, json={
                "title": f"Tender by {username}", "evaluation_date": "2026-12-19",
            })
            assert response.is_success
        events = client.get("/api/workspace", headers=tokens["Taylor"]).json()["events"]
        assert [event["actor"] for event in events] == ["taylor", "jordan"]

        assert client.post("/api/auth/logout", headers=tokens["Taylor"]).is_success
        assert client.get("/api/workspace", headers=tokens["Taylor"]).status_code == 401
        assert client.get("/api/workspace", headers=tokens["Jordan"]).is_success

    monkeypatch.delenv("OFFICER_REGISTRATION_CODE")
    with TestClient(app) as client:
        assert client.get("/api/auth/registration").json() == {"mode": "disabled"}
        assert client.post(register, json={
            "username": "Another", "password": password, "registration_code": code,
        }).status_code == 403
        response = client.post(login, json={"username": "TAYLOR", "password": password})
        assert response.is_success
        assert response.json()["username"] == "taylor"
        headers = {"Authorization": "Bearer " + response.json()["access_token"]}
        assert client.get("/api/audit/verify", headers=headers).json()["valid"]
