from contextlib import asynccontextmanager
from datetime import date
import hashlib
import json
import os
from pathlib import Path
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy.exc import SQLAlchemyError
from . import auth, db, schemas
from .auth import Actor
from .services import assistant
from .services.compliance import evaluate
from .services.scoring import summarize

try:
    from .services import parser
except ImportError as exc:
    if exc.name != "app.services":
        raise
    parser = None


@asynccontextmanager
async def lifespan(app):
    app.state.engine = db.initialize()
    app.state.sessions = {}
    yield
    app.state.engine.dispose()


app = FastAPI(title="e-Anupalan • simulated verification", lifespan=lifespan)
app.include_router(auth.router)
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]


class Tender(BaseModel):
    title: Name
    evaluation_date: date


class Bidder(BaseModel):
    company_name: Name
    replaces: str | None = None


class Confirmation(BaseModel):
    rules: list[schemas.Rule] = Field(min_length=1, max_length=9)


class Decision(BaseModel):
    outcome: Literal["APPROVE", "REJECT", "CLARIFY"]
    reason: Name


class Turn(BaseModel):
    role: Literal["user", "assistant"]
    text: Annotated[str, StringConstraints(min_length=1, max_length=8000)]


class Question(BaseModel):
    question: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1000)]
    history: list[Turn] = Field(default=[], max_length=12)
    tender_id: str = Field(default="", max_length=64)
    evaluation_id: str = Field(default="", max_length=64)
    check_id: str = Field(default="", max_length=64)
    view: str = Field(default="", max_length=20)


def uid():
    return uuid4().hex


def tx():
    return db.transaction(app.state.engine)


def latest(c, subject, action):
    rows = db.history(c, subject, action)
    if not rows:
        raise HTTPException(404, f"No {action} record")
    return rows[-1]["payload"]


@app.get("/api/health")
def health():
    try:
        with app.state.engine.connect() as connection:
            connection.execute(db.select(1))
    except SQLAlchemyError as error:
        raise HTTPException(503, "Database unavailable") from error
    return {"status": "ok"}


@app.post("/api/tenders")
def tender(data: Tender, actor: Actor):
    key = uid()
    with tx() as c:
        item = db.append(c, key, actor, "tender", data.model_dump(mode="json"))
    return dict(id=key, reference=tender_ref(item))


def tender_ref(row):
    return f"T-{row['sequence']:06d}"


def records(c, *actions):
    query = db.select(db.events).where(db.events.c.action.in_(actions))
    return c.execute(query.order_by(db.events.c.sequence)).mappings()


def identity(name):
    return " ".join(name.lower().split())


def submissions(c, tid):
    """Replay accepted packets only. Failed drafts cannot supersede signed bids."""
    companies, files, current, packets = {}, {}, {}, {}
    for row in records(c, "bidder", "upload", "evaluation"):
        key, data = row["subject"], row["payload"]
        if row["action"] == "bidder" and data["tender_id"] == tid:
            companies[key] = identity(data["company_name"])
            files[key] = set()
        elif row["action"] == "upload" and key in files:
            files[key].add(data["sha256"])
        elif row["action"] == "evaluation" and data["bidder_id"] in companies:
            bid = data["bidder_id"]
            current[companies[bid]] = (bid, key)
            packets[frozenset(files[bid])] = bid
    return current, packets


def upload(key, file, actor, kind):
    with tx() as c:
        latest(c, key, kind)
    raw = file.file.read(5_242_881)
    if len(raw) > 5_242_880 or not raw.startswith(b"%PDF"):
        raise HTTPException(422, "Expected a PDF up to 5 MiB")
    if parser is None:
        raise HTTPException(503, "Document parser is not installed")
    parse = parser.parse_tender if kind == "tender" else parser.parse_bid
    try:
        doc_id = uid()
        model = schemas.TenderUpload if kind == "tender" else schemas.BidUpload
        read = parse(raw, doc_id)
        parsed = model.model_validate(read)
        if parsed.document_id != doc_id:
            raise ValueError("Document ID mismatch")
        if kind == "tender" and len({r.id for r in parsed.rules}) != len(parsed.rules):
            raise ValueError("Duplicate tender rules")
        if kind == "bidder" and any(f.document_id != doc_id for f in parsed.facts):
            raise ValueError("Evidence ID mismatch")
        result = parsed.model_dump()
    except (ValueError, RuntimeError, OSError) as error:
        raise HTTPException(422, "Cannot parse PDF. Use an unlocked PDF.") from error
    with tx() as c:
        digest = hashlib.sha256(raw).hexdigest()
        for row in db.history(c, key, "upload"):
            if row["payload"]["sha256"] == digest:
                return {k: v for k, v in row["payload"].items() if k != "sha256"}
        if kind == "tender":
            refs = {}
            for row in records(c, "tender", "upload"):
                if row["action"] == "tender":
                    refs[row["subject"]] = tender_ref(row)
                elif row["subject"] in refs and row["payload"]["sha256"] == digest:
                    raise HTTPException(409, f"This tender already exists as {refs[row['subject']]}. Select it above.")
        db.append(c, key, actor, "upload", dict(**result, sha256=digest))
        db.save_pages(c, doc_id, read.get("pages", []))
    return result


@app.post("/api/tenders/{key}/documents")
def tender_pdf(key: str, file: UploadFile, actor: Actor) -> schemas.TenderUpload:
    return upload(key, file, actor, "tender")


@app.post("/api/bidders/{key}/documents")
def bidder_pdf(key: str, file: UploadFile, actor: Actor) -> schemas.BidUpload:
    return upload(key, file, actor, "bidder")


@app.put("/api/tenders/{key}/rules")
def confirm(key: str, data: Confirmation, actor: Actor):
    with tx() as c:
        latest(c, key, "tender")
        doc = latest(c, key, "upload")
        if len(doc["rules"]) != len(data.rules):
            raise HTTPException(422, "Confirm all extracted rules")
        rules = []
        for original, incoming in zip(doc["rules"], data.rules):
            submitted = incoming.model_dump()
            rule = original.copy()
            for field in ["applicable", "critical", "weight"]:
                rule[field] = submitted.get(field)
            if rule["id"] == "LOCAL_CONTENT" and rule["applicable"]:
                value = submitted.get("expected_value")
                if type(value) not in (int, float) or not 0 <= value <= 100:
                    raise HTTPException(422, "Invalid percentage")
                rule["expected_value"] = value
            if rule["id"] == "LOCAL_CONTENT" and not rule["applicable"]:
                submitted["expected_value"] = rule["expected_value"]
            if rule != submitted:
                raise HTTPException(422, "Check rule source and weights (1–100)")
            rules.append(rule)
        version = len(db.history(c, key, "confirmed")) + 1
        db.append(c, key, actor, "confirmed", dict(version=version, rules=rules, document_id=doc["document_id"]))
    return dict(version=version)


@app.post("/api/tenders/{key}/bidders")
def bidder(key: str, data: Bidder, actor: Actor):
    bid = uid()
    with tx() as c:
        latest(c, key, "tender")
        current, _ = submissions(c, key)
        previous, _ = current.get(identity(data.company_name), (None, None))
        if previous != data.replaces:
            raise HTTPException(409, "Select the current bid under Revised bid and resubmit.")
        db.append(c, bid, actor, "bidder", dict(tender_id=key, **data.model_dump()))
    return dict(id=bid)


@app.post("/api/bidders/{key}/verify")
def run(key: str, actor: Actor) -> schemas.Evaluation:
    eid = uid()
    with tx() as c:
        bid = latest(c, key, "bidder")
        tid = bid["tender_id"]
        db.append(c, eid, actor, "attempt", dict(bidder_id=key, tender_id=tid))
    try:
        with tx() as c:
            versions = db.history(c, tid, "confirmed")
            if not versions or versions[-1]["payload"]["document_id"] != latest(c, tid, "upload")["document_id"]:
                raise HTTPException(409, "Confirm current tender rules first")
            version = versions[-1]["payload"]
            docs = db.history(c, key, "upload")
            current, packets = submissions(c, tid)
            previous, _ = current.get(identity(bid["company_name"]), (None, None))
            if previous != key and previous != bid.get("replaces"):
                raise HTTPException(409, "This bid has been superseded. Open the latest bid.")
            packet = frozenset(row["payload"]["sha256"] for row in docs)
            if packet and packets.get(packet, key) != key:
                raise HTTPException(409, "These documents were already submitted. Choose a changed set of files.")
            facts = [fact for row in docs for fact in row["payload"]["facts"]]
            day = latest(c, tid, "tender")["evaluation_date"]
            checks = evaluate(bid["company_name"], day, version["rules"], facts)
            for check in checks:
                db.append(c, eid, actor, "check", check)
            result = dict(id=eid, bidder_id=key, rules_version=version["version"],
                          checks=checks, **summarize(checks))
            schemas.Evaluation.model_validate(result)
            db.append(c, eid, actor, "evaluation", result)
            return result
    except Exception as error:
        with tx() as c:
            db.append(c, eid, actor, "aborted", dict(error=type(error).__name__))
        raise


@app.get("/api/evaluations/{key}")
def evaluation(key: str, actor: Actor) -> schemas.Evaluation:
    with tx() as c:
        return latest(c, key, "evaluation")


@app.post("/api/evaluations/{key}/decision")
def decision(key: str, data: Decision, actor: Actor):
    with tx() as c:
        snapshot = latest(c, key, "evaluation")
        bid = latest(c, snapshot["bidder_id"], "bidder")
        current, _ = submissions(c, bid["tender_id"])
        if current[identity(bid["company_name"])][1] != key:
            raise HTTPException(409, "Only the latest verification can be signed.")
        if snapshot["score"] is None:
            raise HTTPException(409, "Confirm at least one applicable rule before signing")
        if db.history(c, key, "decision"):
            raise HTTPException(409, "Already signed. Run a new verification.")
        item = db.append(c, key, actor, "decision", dict(id=uid(), **data.model_dump()))
        return dict(id=item["payload"]["id"], officer=actor, created_at=item["timestamp_utc"])


@app.get("/api/evaluations/{key}/audit")
def audit(key: str, actor: Actor):
    with tx() as c:
        attempt = latest(c, key, "attempt")
        records = db.history(c, key)
        limit = next((row["sequence"] for row in records if row["action"] == "evaluation"),
                     records[-1]["sequence"])
        for subject in attempt.values():
            records.extend(row for row in db.history(c, subject) if row["sequence"] <= limit)
        return dict(events=sorted(records, key=lambda row: row["sequence"]))


@app.get("/api/audit/verify")
def integrity(actor: Actor):
    with tx() as c:
        return db.verify(c)


@app.get("/api/workspace")
def workspace(actor: Actor):
    """Complete ordered journal for the small, single-officer demo workspace."""
    with app.state.engine.connect() as c:
        rows = c.execute(db.select(db.events).order_by(db.events.c.sequence))
        return {"events": [dict(row) for row in rows.mappings()]}


@app.get("/api/assistant")
def assistant_status(actor: Actor):
    return assistant.status()


@app.post("/api/assistant")
def assistant_ask(data: Question, actor: Actor):
    """Read-only: answers from the workspace through Gemini and writes nothing."""
    try:
        return assistant.ask(app.state.engine, **data.model_dump())
    except assistant.AssistantError as error:
        raise HTTPException(error.status, str(error)) from error


@app.post("/api/assistant/stream")
def assistant_stream(data: Question, actor: Actor):
    """The same answer as JSON lines, sent while it is being written. Failures arrive as {"error"}."""
    def lines():
        try:
            for event in assistant.stream(app.state.engine, **data.model_dump()):
                yield json.dumps(event, ensure_ascii=False) + "\n"
        except assistant.AssistantError as error:
            yield json.dumps(dict(error=str(error))) + "\n"
        except Exception:
            yield json.dumps(dict(error="The assistant failed. Try again.")) + "\n"
            raise
    # Ask proxies not to hold the answer back until it is complete.
    return StreamingResponse(lines(), media_type="application/x-ndjson",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


dist = Path(__file__).resolve().parents[2] / "frontend/dist"
if os.getenv("SERVE_UI") == "1" and dist.is_dir():
    app.mount("/", StaticFiles(directory=dist, html=True))
