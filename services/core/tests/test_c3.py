"""C3: SOS ranking/escalation/rate limit and child triage rules (every red flag)."""
import importlib.util
import json
from datetime import datetime, timedelta

import pytest
from test_handlers_contract import HOSPITAL, SERVICES, SNAP, check, event, load

from aarohan_core.sos import (
    RATE_LIMIT,
    ack,
    due_for_escalation,
    escalate,
    geohash,
    geohash_center,
    new_sos,
    rate_key,
    route,
    tried,
)
from aarohan_core.triage import check_input, fast_breathing_cutoff, triage

NOW = datetime.fromisoformat("2026-12-19T20:00:00+05:30")
FRESH, STALE = "2026-12-19T18:00:00+05:30", "2026-12-19T08:00:00+05:30"


def hosp(hid, lat, **kw):
    return {"hospitalId": hid, "districtId": "UP-KNP", "name": hid, "type": "government", "lat": lat, "lon": 80.3} | kw


def snap(ts, free=3):
    return {"beds": {"general": {"occupied": 1, "free": free}}, "icu": {"free": 0, "ventilatorsFree": 0},
            "oxygen": {"status": "ok", "cylindersFull": 0, "cylindersEmpty": 0, "concentrators": 0}, "lastShiftUpdate": ts}


def test_route_skips_stale_then_prefers_ed_then_beds_then_distance():
    near, mid, far = hosp("UP-KNP-H01", 26.40), hosp("UP-KNP-H02", 26.50), hosp("UP-KNP-H03", 26.60)
    hs = [near, mid, far]
    assert route(hs, {"UP-KNP-H01": snap(STALE), "UP-KNP-H02": snap(FRESH)}, 26.4, 80.3, NOW)["hospitalId"] == "UP-KNP-H02"
    all_fresh = {h["hospitalId"]: snap(FRESH) for h in hs}
    assert route(hs, all_fresh, 26.4, 80.3, NOW)["hospitalId"] == "UP-KNP-H01"
    far_ed = [near, mid, far | {"departments": ["emergency"]}]
    assert route(far_ed, all_fresh, 26.4, 80.3, NOW)["hospitalId"] == "UP-KNP-H03"
    assert route(hs, all_fresh | {"UP-KNP-H01": snap(FRESH, 0)}, 26.4, 80.3, NOW)["hospitalId"] == "UP-KNP-H02"
    # all stale -> still routed (nearest), never dropped
    assert route(hs, {}, 26.4, 80.3, NOW)["hospitalId"] == "UP-KNP-H01"
    assert route(hs, all_fresh, 26.4, 80.3, NOW, {"UP-KNP-H01", "UP-KNP-H02"})["hospitalId"] == "UP-KNP-H03"
    assert route(hs, all_fresh, 26.4, 80.3, NOW, {h["hospitalId"] for h in hs}) is None


def test_escalation_cycle_and_ack():
    data = {"memberId": "M1", "type": "chestPain", "lat": 26.4, "lon": 80.3, "preciseLocation": True}
    member = {"ageBand": "60-74"}
    sos = new_sos("s1", "h1", member, data, hosp("UP-KNP-H01", 26.4), "2026-12-19T19:56:00+05:30")
    assert not due_for_escalation(sos, NOW)
    assert due_for_escalation(sos, NOW + timedelta(minutes=1))
    nxt = escalate(sos, hosp("UP-KNP-H02", 26.5), "2026-12-19T20:01:00+05:30")
    assert nxt["status"] == "escalated" and nxt["routedHospitalId"] == "UP-KNP-H02"
    assert nxt["history"][-1] == {"status": "escalated", "ts": "2026-12-19T20:01:00+05:30", "by": "sos_escalator"}
    assert tried(nxt) == {"UP-KNP-H01", "UP-KNP-H02"}
    assert not due_for_escalation(nxt, NOW + timedelta(minutes=5))
    assert due_for_escalation(nxt, NOW + timedelta(minutes=6))
    assert escalate(nxt, None, "t") is None
    acked = ack(nxt, "staff", None, "t2")
    assert acked["status"] == "acknowledged" and not due_for_escalation(acked, NOW + timedelta(hours=1))


def test_geohash_center_roundtrip_and_rate_key():
    lat, lon = geohash_center(geohash(26.4712, 80.3221))
    assert abs(lat - 26.4712) < 0.01 and abs(lon - 80.3221) < 0.01
    assert rate_key("h1", NOW) == {"householdId": "h1", "sk": "sosrate#2026121920"}


def test_escalate_handler(monkeypatch):
    spec = importlib.util.spec_from_file_location("sos_escalate", SERVICES / "sos" / "escalate.py")
    esc = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(esc)
    old = new_sos("s1", "h1", {"ageBand": "0-4"}, {"memberId": "M1", "type": "x", "lat": 26.4, "lon": 80.3,
                  "preciseLocation": False}, hosp("UP-KNP-H01", 26.4), "2026-12-19T10:00:00+05:30")
    tables = {"Sos": [old], "Hospitals": [hosp("UP-KNP-H01", 26.4), hosp("UP-KNP-H02", 26.5)], "HospitalSnapshot": []}
    saved = []
    monkeypatch.setattr(esc, "scan", lambda n: tables[n])
    monkeypatch.setattr(esc, "get", lambda n, k: old)
    monkeypatch.setattr(esc, "put", lambda n, item: saved.append(item))
    assert esc.handler({}, None) == {"escalated": 1}
    assert saved[0]["routedHospitalId"] == "UP-KNP-H02" and saved[0]["status"] == "escalated"


def test_create_sos_rate_limited(monkeypatch):
    app = load("sos")
    member = {"householdId": "h1", "sk": "member#M1", "nickname": "P", "relation": "self",
              "ageBand": "18-59", "conditions": []}
    monkeypatch.setattr(app, "get", lambda name, key: {"userId": "u1", "householdId": "h1"} if name == "Users" else member)
    monkeypatch.setattr(app, "scan", lambda name: [HOSPITAL] if name == "Hospitals" else [SNAP])
    monkeypatch.setattr(app, "put", lambda *a, **kw: None)
    counter = {"n": 0}

    def inc(name, key, attr, exp):
        assert name == "Households" and key["sk"].startswith("sosrate#")
        counter["n"] += 1
        return counter["n"]
    monkeypatch.setattr(app, "increment", inc)
    body = {"memberId": "M1", "type": "other", "lat": 26.47, "lon": 80.32, "preciseLocation": False}
    codes = [app.handler(event("POST /sos", "citizen", "u1", body), None)["statusCode"] for _ in range(RATE_LIMIT + 1)]
    assert codes == [201] * RATE_LIMIT + [429]


# ---- child triage ----
BASE = {"ageMonths": 24, "feverDays": 0, "chestIndrawing": False, "drinking": "normal", "alertness": "alert", "rash": "none"}

GO_NOW = [
    ({"drinking": "unable"}, "cannotDrink"),
    ({"alertness": "unresponsive"}, "unresponsive"),
    ({"chestIndrawing": True}, "chestIndrawing"),
    ({"spo2": 89}, "lowOxygen"),
    ({"rash": "nonBlanching"}, "nonBlanchingRash"),
    ({"ageMonths": 1, "feverDays": 1}, "youngInfantFever"),
    ({"ageMonths": 1, "breathsPerMinute": 60}, "youngInfantFastBreathing"),
]
SEE = [
    ({"breathsPerMinute": 40}, "fastBreathing"),
    ({"feverDays": 7}, "longFever"),
    ({"feverDays": 3}, "fever3Days"),
    ({"drinking": "less"}, "drinkingLess"),
    ({"alertness": "sleepy"}, "sleepy"),
    ({"rash": "blanching", "feverDays": 1}, "feverRash"),
    ({"spo2": 94}, "borderlineOxygen"),
]


@pytest.mark.parametrize("change,reason", GO_NOW)
def test_every_danger_sign_is_go_now(change, reason):
    r = triage(check_input(BASE | change))
    assert r["urgency"] == "go_now" and reason in r["reasons"]
    # a danger sign wins over any combination of milder signs
    worst = BASE | {"feverDays": 4, "drinking": "less", "alertness": "sleepy", "breathsPerMinute": 45} | change
    assert triage(check_input(worst))["urgency"] == "go_now"


@pytest.mark.parametrize("change,reason", SEE)
def test_every_see_doctor_sign(change, reason):
    r = triage(check_input(BASE | change))
    assert r == {"urgency": "see_doctor_24h", "reasons": [reason], "source": r["source"]}


def test_home_care_and_boundaries():
    assert triage(check_input(BASE))["urgency"] == "home_care"
    assert triage(check_input(BASE | {"feverDays": 2, "spo2": 95, "breathsPerMinute": 39}))["urgency"] == "home_care"
    assert triage(check_input(BASE | {"rash": "blanching"}))["urgency"] == "home_care"
    assert [fast_breathing_cutoff(m) for m in (0, 1, 2, 11, 12, 59, 60, 155)] == [60, 60, 50, 50, 40, 40, 30, 30]
    assert triage(check_input(BASE | {"ageMonths": 6, "breathsPerMinute": 49}))["urgency"] == "home_care"
    assert triage(check_input(BASE | {"ageMonths": 6, "breathsPerMinute": 50}))["urgency"] == "see_doctor_24h"
    assert triage(check_input(BASE | {"ageMonths": 100, "breathsPerMinute": 30}))["urgency"] == "see_doctor_24h"
    assert triage(check_input(BASE | {"ageMonths": 1, "breathsPerMinute": 59}))["urgency"] == "home_care"
    assert "IMCI" in triage(check_input(BASE))["source"]


@pytest.mark.parametrize("bad", [{"ageMonths": 156}, {"ageMonths": -1}, {"feverDays": True}, {"drinking": "x"},
                                 {"chestIndrawing": "yes"}, {"spo2": 101}, {"extra": 1}, {"rash": None}])
def test_triage_input_rejected(bad):
    with pytest.raises(ValueError):
        check_input(BASE | bad)


def test_triage_handler_matches_contract():
    app = load("triage")
    r = app.handler(event("POST /triage", "citizen", "u1", BASE | {"chestIndrawing": True}), None)
    assert r["statusCode"] == 200 and json.loads(r["body"])["urgency"] == "go_now"
    check("postTriage", r)
    assert app.handler(event("POST /triage", "citizen", "u1", {"ageMonths": 1}), None)["statusCode"] == 400
    assert app.handler({"routeKey": "POST /triage", "headers": {}}, None)["statusCode"] == 401
