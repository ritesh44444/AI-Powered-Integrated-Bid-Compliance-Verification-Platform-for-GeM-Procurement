"""Small event store. Each immutable event carries its own state snapshot."""
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import json
import os
from sqlalchemy import (Column, Integer, JSON, MetaData, String, Table, Text, create_engine,
                        insert, select, text, update)

schema = MetaData()
events = Table("audit_events", schema,
    Column("sequence", Integer, primary_key=True, autoincrement=False),
    Column("subject", String, index=True, nullable=False),
    Column("actor", String, nullable=False),
    Column("action", String, nullable=False),
    Column("timestamp_utc", String, nullable=False),
    Column("payload", JSON, nullable=False),
    Column("previous_hash", String, nullable=False),
    Column("event_hash", String, nullable=False))
head = Table("audit_head", schema, Column("id", Integer, primary_key=True),
             Column("number", Integer), Column("digest", String))
accounts = Table("officer_accounts", schema,
    Column("username", String(40), primary_key=True),
    Column("password_hash", String(256), nullable=False))

# Page text for the assistant's document search. Kept out of the journal, which the browser loads whole.
document_pages = Table("document_pages", schema,
    Column("document_id", String, primary_key=True),
    Column("page", Integer, primary_key=True, autoincrement=False),
    Column("method", String, nullable=False),
    Column("text", Text, nullable=False))
ZERO = "0" * 64


def initialize():
    url = os.getenv("DATABASE_URL", "sqlite:///bidverify.db")
    if url.startswith(("postgres://", "postgresql://")):
        url = "postgresql+psycopg://" + url.split("://", 1)[1]
    # SQLite allows one writer at a time: queue behind other devices instead of failing after 5 s.
    waiting = {"timeout": 30} if url.startswith("sqlite") else {}
    engine = create_engine(url, pool_pre_ping=True, connect_args=waiting)
    schema.create_all(engine)
    with engine.begin() as c:
        if not c.scalar(select(head.c.id)):
            c.execute(insert(head).values(id=1, number=0, digest=ZERO))
        if engine.dialect.name == "sqlite":
            for op in ["UPDATE", "DELETE"]:
                c.execute(text(f"""CREATE TRIGGER IF NOT EXISTS prevent_{op}
                    BEFORE {op} ON audit_events BEGIN SELECT RAISE(ABORT,'append only'); END"""))
        else:
            c.execute(text("""CREATE OR REPLACE FUNCTION block_audit_change() RETURNS trigger
                LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'append only'; END; $$"""))
            c.execute(text("""CREATE OR REPLACE TRIGGER immutable_events BEFORE UPDATE OR DELETE
                ON audit_events FOR EACH ROW EXECUTE FUNCTION block_audit_change()"""))
    return engine


@contextmanager
def transaction(engine):
    with engine.begin() as c:
        if engine.dialect.name == "sqlite":
            c.exec_driver_sql("BEGIN IMMEDIATE")
        else:
            c.execute(select(head).with_for_update())
        yield c


def digest(row):
    return hashlib.sha256(json.dumps(row, sort_keys=True, separators=(",", ":")).encode()).hexdigest()


def append(c, subject, actor, action, payload):
    last = c.execute(select(head)).one()
    row = dict(sequence=last.number + 1, previous_hash=last.digest, actor=actor,
               subject=subject, action=action, payload=payload,
               timestamp_utc=datetime.now(timezone.utc).isoformat())
    row["event_hash"] = digest(row)
    c.execute(insert(events).values(**row))
    c.execute(update(head).where(head.c.id == 1).values(number=row["sequence"], digest=row["event_hash"]))
    return row


def save_pages(c, document_id, pages):
    """pages: (number, text, method). PostgreSQL rejects NUL characters, which some PDFs contain."""
    rows = [dict(document_id=document_id, page=number, method=method, text=content.replace("\0", "")[:20_000])
            for number, content, method in pages]
    if rows:
        c.execute(insert(document_pages), rows)


def history(c, subject, action=None):
    query = select(events).where(events.c.subject == subject)
    if action:
        query = query.where(events.c.action == action)
    return [dict(r) for r in c.execute(query.order_by(events.c.sequence)).mappings()]


def verify(c):
    previous, count = ZERO, 0
    for event in c.execute(select(events).order_by(events.c.sequence)).mappings():
        row = dict(event)
        count += 1
        actual = row.pop("event_hash")
        if row["sequence"] != count or row["previous_hash"] != previous or digest(row) != actual:
            return dict(valid=False, count=count)
        previous = actual
    last = c.execute(select(head)).one()
    return dict(valid=last.number == count and previous == last.digest, count=count)
