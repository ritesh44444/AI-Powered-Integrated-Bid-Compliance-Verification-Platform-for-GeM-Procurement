def summarize(checks):
    """Aggregate backend-generated checks using the confirmed tender weights."""
    total = passed = resolved = 0
    critical_problem = provisional = False
    for check in checks:
        rule, status = check["rule"], check["status"]
        if not rule["applicable"]:
            continue
        weight = rule["weight"]
        if weight <= 0 or status not in {"PASS", "FAIL", "UNKNOWN", "MISSING"}:
            raise ValueError("Invalid applicable check")
        total += weight
        if status == "PASS":
            passed += weight
        elif rule["critical"]:
            critical_problem = True
        if status in {"PASS", "FAIL"}:
            resolved += weight
        elif rule["critical"]:
            provisional = True
    if not total:
        return dict(score=None, coverage=None, risk=None, provisional=False)
    score = 100 * passed / total
    if critical_problem or score < 60:
        risk = "HIGH"
    elif score < 85 or resolved < total:
        risk = "MEDIUM"
    else:
        risk = "LOW"
    return dict(score=round(score, 2), coverage=round(100 * resolved / total, 2),
                risk=risk, provisional=provisional)
