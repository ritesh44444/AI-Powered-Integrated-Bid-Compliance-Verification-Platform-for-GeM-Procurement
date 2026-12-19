from app.services.scoring import summarize


def bid():
    return [dict(rule=dict(weight=w, critical=i in (0, 1, 6), applicable=True),
                 status="PASS") for i, w in enumerate([20, 20, 10, 10, 10, 10, 15, 5])]


def test_bid_a():
    assert summarize(bid()) == dict(score=100, coverage=100, risk="LOW", provisional=False)


def test_bid_b():
    checks = bid()
    checks[0]["status"] = checks[6]["status"] = "FAIL"
    checks[7]["status"] = "MISSING"
    assert summarize(checks) == dict(score=60, coverage=95, risk="HIGH", provisional=False)


def test_outage():
    checks = bid()
    checks[0]["status"] = "UNKNOWN"
    assert summarize(checks) == dict(score=80, coverage=80, risk="HIGH", provisional=True)


def test_exclusion():
    checks = bid()
    checks[7]["status"] = "MISSING"
    assert summarize(checks)["risk"] == "MEDIUM"
    checks[7]["rule"]["applicable"] = False
    assert summarize(checks)["score"] == 100
    assert summarize([])["score"] is None
