"""SIMULATED government registries backed by a local JSON fixture.

No network call is ever made and only fictional DEMO- references are accepted.
"""
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
from time import sleep
from uuid import uuid4

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "registry.json"
DEMO_REF = re.compile(r"DEMO-[A-Z0-9-]+")
MAX_RETRIES = 2


def _delay(key, ref, attempt):
    """Sleep 100-300 ms; the duration depends only on the arguments."""
    if os.getenv("DI_MOCK_DELAY") == "0":
        return
    digest = hashlib.sha256(f"{key}|{ref}|{attempt}".encode()).digest()
    sleep(0.1 + 0.2 * digest[0] / 255)


def _response(key, status, explanation, fields=None):
    return dict(source=key, simulated=True, request_id="SIM-" + uuid4().hex,
                checked_at=datetime.now(timezone.utc).isoformat(), status=status,
                verified_fields=dict(fields or {}), explanation="Simulated registry: " + explanation)


def lookup(key: str, ref: str) -> dict:
    """Return the simulated registry response for one reference. Does not raise for bad input."""
    try:
        registry = json.loads(FIXTURE.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return _response(key, "UNAVAILABLE", "fixture data could not be loaded")
    if key not in registry:
        return _response(key, "UNAVAILABLE", f"no connector for {key}")
    if not isinstance(ref, str) or not DEMO_REF.fullmatch(ref):
        return _response(key, "NOT_FOUND", "only fictional DEMO- references are accepted")
    source = registry[key]
    _delay(key, ref, 0)
    if ref in source.get("unavailable", []):
        for attempt in range(1, MAX_RETRIES + 1):
            _delay(key, ref, attempt)
        return _response(key, "UNAVAILABLE", f"{key} did not respond after {MAX_RETRIES} retries")
    record = source.get("records", {}).get(ref)
    if record is None:
        return _response(key, "NOT_FOUND", f"no {key} record for {ref}")
    return _response(key, "FOUND", f"{key} record found for {ref}", record)
