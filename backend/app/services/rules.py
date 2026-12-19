"""Six deterministic, simulated registry lookups. No network or real identifiers."""
from datetime import datetime, timezone
from uuid import uuid4

COMPANIES = {"A": "Demo Cedar Devices", "B": "Demo River Office", "C": "Demo Sun Systems"}
REGISTRIES = {
    key: {f"DEMO-{key.split('_')[0]}-{letter}": dict(company=name, status="active")
          for letter, name in COMPANIES.items()}
    for key in ("GSTN", "PAN_MCA21", "UDYAM", "EPFO", "ESIC", "DIGILOCKER")
}
REGISTRIES["GSTN"]["DEMO-GSTN-B"]["company"] = "Demo Delta Supply"
REGISTRIES["EPFO"]["DEMO-EPFO-C"] = None


def lookup(key, ref):
    record = REGISTRIES[key].get(ref, {})
    status = "UNAVAILABLE" if record is None else "FOUND" if record else "NOT_FOUND"
    return dict(source=key, simulated=True, request_id=uuid4().hex, status=status,
                verified_fields=record or {}, checked_at=datetime.now(timezone.utc).isoformat(),
                explanation=f"Simulated {key} lookup: {status}")
