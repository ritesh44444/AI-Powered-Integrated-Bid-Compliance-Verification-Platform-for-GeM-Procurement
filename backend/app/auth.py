"""Officer enrollment and authentication for the shared workspace."""
import os
import secrets
from time import monotonic
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field, SecretStr, StringConstraints
from sqlalchemy.exc import IntegrityError

from . import db

router = APIRouter(prefix="/api/auth")
password_hasher = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1)
dummy_hash = password_hasher.hash(secrets.token_urlsafe(32))
bearer = Annotated[HTTPAuthorizationCredentials, Depends(HTTPBearer())]


class Login(BaseModel):
    username: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=128)]
    password: SecretStr = Field(min_length=1, max_length=256)


class Registration(Login):
    username: Annotated[str, StringConstraints(
        strip_whitespace=True, pattern=r"^[a-zA-Z0-9][a-zA-Z0-9._-]{2,39}$")]
    password: SecretStr = Field(min_length=15, max_length=256)
    registration_code: SecretStr = Field(default=SecretStr(""), max_length=256)


def legacy_username():
    return os.getenv("OFFICER_USERNAME", "officer")


def start_session(request, username):
    token = secrets.token_urlsafe(32)
    request.app.state.sessions[token] = (username, monotonic() + 14400)
    return dict(access_token=token, token_type="bearer", username=username)


@router.get("/registration")
def registration_status(request: Request):
    if os.getenv("OFFICER_REGISTRATION_CODE"):
        return {"mode": "code"}
    if (os.getenv("ALLOW_LOCAL_OFFICER_REGISTRATION") == "1"
            and request.client and request.client.host in {"127.0.0.1", "::1"}
            and request.url.hostname in {"localhost", "127.0.0.1", "::1"}):
        return {"mode": "local"}
    return {"mode": "disabled"}


@router.post("/register", status_code=201)
def register(data: Registration, request: Request):
    mode = registration_status(request)["mode"]
    if mode == "disabled":
        raise HTTPException(403, "Registration is closed")
    if mode == "code" and not secrets.compare_digest(
            data.registration_code.get_secret_value().encode(),
            os.environ["OFFICER_REGISTRATION_CODE"].encode()):
        raise HTTPException(403, "Invalid registration code")

    username = data.username.lower()
    if username in {"officer", legacy_username().lower()}:
        raise HTTPException(409, "That username is reserved. Choose another username.")
    hashed = password_hasher.hash(data.password.get_secret_value())
    try:
        with request.app.state.engine.begin() as c:
            c.execute(db.accounts.insert().values(username=username, password_hash=hashed))
    except IntegrityError as error:
        raise HTTPException(409, "That username is already registered") from error
    return start_session(request, username)


@router.post("/login")
def login(data: Login, request: Request):
    username, password = data.username.lower(), data.password.get_secret_value()
    with request.app.state.engine.connect() as c:
        stored_hash = c.scalar(db.select(db.accounts.c.password_hash).where(db.accounts.c.username == username))
    try:
        password_hasher.verify(stored_hash or dummy_hash, password)
        if stored_hash:
            return start_session(request, username)
    except (InvalidHashError, VerificationError):
        pass
    legacy_password = os.getenv("OFFICER_PASSWORD")
    legacy = legacy_username()
    if not stored_hash and legacy_password and username == legacy.lower() and secrets.compare_digest(
            password.encode(), legacy_password.encode()):
        return start_session(request, legacy)
    raise HTTPException(401, "Invalid username or password")


def officer(auth: bearer, request: Request):
    token = auth.credentials
    session = request.app.state.sessions.get(token)
    if session is None or session[1] <= monotonic():
        request.app.state.sessions.pop(token, None)
        raise HTTPException(401, "Sign in again")
    return session[0]


@router.post("/logout")
def logout(auth: bearer, request: Request):
    request.app.state.sessions.pop(auth.credentials, None)
    return {"ok": True}


Actor = Annotated[str, Depends(officer)]
