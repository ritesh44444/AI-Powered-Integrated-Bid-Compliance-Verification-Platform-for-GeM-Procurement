"""Officer-confirmed checks using Member 2's simulated registry interface."""
from collections import Counter
from datetime import date, datetime, timezone
from difflib import SequenceMatcher
from uuid import uuid4
import re

try:
    from .rules import lookup
except ModuleNotFoundError as exc:
    if exc.name != "app.services.rules":
        raise
    lookup = None


def query_registry(key, ref):
    if lookup:
        try:
            response = lookup(key, ref)
            if (response.get("simulated") is True and response.get("source") == key
                    and response.get("status") in {"FOUND", "NOT_FOUND", "UNAVAILABLE"}
                    and isinstance(response.get("verified_fields"), dict)):
                return response
        except (OSError, TimeoutError):
            pass
    return dict(source=key, simulated=True, request_id=uuid4().hex,
                status="UNAVAILABLE", verified_fields={},
                checked_at=datetime.now(timezone.utc).isoformat(),
                explanation="Simulated registry unavailable or invalid response")


def norm(name):
    return " ".join(name.casefold().split())


def evaluate(company_name, evaluation_date, rules, facts):
    """company_name is the officer's label for the bid and never affects a result.

    Registry records are compared with the company the documents themselves name most often, so a bid
    that borrows another firm's certificate is still caught.
    """
    names = [f["value"] for f in facts if f["field_name"] == "COMPANY" and f["value"] != "INVALID"]
    usual = Counter(norm(name) for name in names).most_common(1)
    company = next((name for name in names if usual and norm(name) == usual[0][0]), None)
    return [check(company, evaluation_date, rule, facts) for rule in rules]


def check(company, day, rule, facts):
    key = rule["id"]
    evidence = [f for f in facts if f["field_name"] == key]
    registry = None

    def result(status, reason, recommendation=""):
        return dict(rule=rule, status=status, reason=reason, recommendation=recommendation,
                    evidence=evidence, registry=registry)

    if not rule["applicable"]:
        return result("NOT_APPLICABLE", "Excluded in confirmed rules")
    if not evidence:
        evidence = [f for f in facts if f["field_name"] == "UNREADABLE"]
        if evidence:
            return result("UNKNOWN", "Unreadable document", "Upload a legible copy")
        return result("MISSING", "No supporting evidence", "Request " + rule["label"])
    values = {f["value"] for f in evidence}
    if len(values) > 1:
        return result("UNKNOWN", "Conflicting document values", "Reconcile declarations")
    value = values.pop()
    if value == "INVALID":
        return result("UNKNOWN", "Unrecognized value", "Request corrected evidence")
    if key == "LOCAL_CONTENT":
        target = rule["expected_value"]
        if type(value) not in (int, float) or not 0 <= value <= 100:
            return result("UNKNOWN", "Invalid percentage", "Check declaration")
        ok = value >= target
        return result("PASS" if ok else "FAIL", f"{value:g}% declared vs {target:g}% minimum",
                      "" if ok else "Clarify the local-content shortfall")
    if key == "OEM":
        try:
            ok = date.fromisoformat(value) >= date.fromisoformat(day)
        except (ValueError, TypeError):
            return result("UNKNOWN", "Invalid expiry", "Confirm authorization expiry")
        return result("PASS" if ok else "FAIL", f"Expires {value}, evaluated {day}",
                      "" if ok else "Request current authorization")
    if not isinstance(value, str) or not re.fullmatch(r"DEMO-[A-Z0-9-]+", value):
        return result("UNKNOWN", "Invalid demo reference", "Use a fictional DEMO- reference")
    registry = query_registry(key, value)
    if registry["status"] == "UNAVAILABLE":
        return result("UNKNOWN", "Simulated portal unavailable", "Retry verification")
    record = registry["verified_fields"]
    if registry["status"] == "NOT_FOUND":
        if all(f.get("extraction_method") == "ocr" for f in evidence):
            # One misread character looks the same as a false reference, so never fail on a scan alone.
            return result("UNKNOWN", "Scanned reference not found in simulated registry",
                          "Compare the reference with the scan, or request a clearer copy")
        return result("FAIL", "Reference absent from simulated registry", "Check reference")
    if not record.get("company") or not record.get("status"):
        return result("UNKNOWN", "Incomplete simulated registry record", "Retry verification")
    if company and norm(record["company"]) != norm(company):
        if SequenceMatcher(None, norm(record["company"]), norm(company)).ratio() >= 0.85:
            return result("UNKNOWN", "Similar company names", "Review spelling and ownership")
        return result("FAIL", f"Registered to {record['company']} instead of {company}",
                      "Clarify registered identity")
    if key == "DEBARMENT":
        if record["status"] == "debarred":
            return result("FAIL", "Simulated debarment record matched",
                          "Escalate for mandatory officer review (no automated rejection)")
        if record["status"] not in {"active", "clear"}:
            return result("FAIL", "Unrecognized debarment clearance status",
                          "Escalate for mandatory officer review")
        return result("PASS", "No active debarment record in simulated list")
    if record["status"] != "active":
        return result("FAIL", "Inactive credential", "Request active credential")
    return result("PASS", f"Active simulated record matches {company}" if company else
                  f"Active simulated record for {record['company']}. The documents name no company to compare")
