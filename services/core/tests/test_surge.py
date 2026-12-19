"""Phase 5 surge model, alert rule, Cedar readForecast and the surge handler (DynamoDB stubbed)."""
from datetime import date, datetime, timedelta

import pytest
from test_handlers_contract import check, load

from aarohan_core.adapters.events import LocalEvents
from aarohan_core.auth import issue_dev_token
from aarohan_core.authz import is_allowed
from aarohan_core.ingest import IST
from aarohan_core.uplifts import (
    activation_on,
    capacity_ratio,
    daily_activation,
    district_forecast,
    hospital_forecast,
    shares,
    should_alert,
)

NOW = datetime(2026, 12, 20, 6, 0, tzinfo=IST)
TODAY = NOW.date()


def snap(general=(80, 20), paeds=(10, 10), updated=NOW):
    return {"beds": {"general": {"occupied": general[0], "free": general[1]},
                     "paeds": {"occupied": paeds[0], "free": paeds[1]}},
            "lastShiftUpdate": updated.isoformat()}


def acts(air=0.0, cold=0.0, infection=0.0):
    return {"air": air, "cold": cold, "infection": infection}


def test_daily_activation_averages_hazard_curves():
    # AQI 250 -> air 50; AQI 401 -> 100. Wind chill 6 (plains) -> cold 50; 15 -> 0. December -> infection 50.
    rs = [{"ts": "2026-12-20T01:00:00+05:30", "aqiIn": 250, "windChillC": 6},
          {"ts": "2026-12-20T02:00:00+05:30", "aqiIn": 401, "windChillC": 15}]
    a = daily_activation(rs, "plains")["2026-12-20"]
    assert a == pytest.approx({"air": 0.75, "cold": 0.25, "infection": 0.5})


def test_activation_persists_last_known_day():
    a = {"2026-12-20": acts(air=0.2), "2026-12-21": acts(air=0.9)}
    assert activation_on(a, date(2026, 12, 25))["air"] == 0.9
    assert activation_on(a, date(2026, 12, 19))["air"] == 0.2  # before the readings: earliest day
    assert activation_on({}, TODAY) == acts()


def test_expected_hand_computed_with_lag():
    # Air fully active only on 20 Dec. resp lag 1 day -> uplift shows on 21 Dec, not 20 Dec.
    a = {"2026-12-19": acts(), "2026-12-20": acts(air=1.0), "2026-12-21": acts()}
    pts = {(p["date"], p["category"]): p for p in district_forecast(a, TODAY, days=2)}
    assert pts[("2026-12-20", "resp")]["expected"] == 30.0
    r = pts[("2026-12-21", "resp")]  # 30 x (1 + 0.45), range 30 x 1.2 .. 30 x 1.7
    assert (r["expected"], r["low"], r["high"]) == (43.5, 36.0, 51.0)
    assert r["drivers"] == ["Severe air pollution (AQI) - more breathing cases"]


def test_cold_no_lag_and_paeds_two_drivers_ranked():
    a = {"2026-12-17": acts(infection=1.0), "2026-12-19": acts(air=1.0, infection=1.0),
         "2026-12-20": acts(cold=1.0, air=1.0, infection=1.0)}
    pts = {p["category"]: p for p in district_forecast(a, TODAY, days=1)}
    assert pts["cardiac"]["expected"] == 22.5  # 20 x 1.125
    # paeds: 12 x (1 + 0.225) x (1 + 0.175) = 17.27...
    assert pts["paeds"]["expected"] == 17.3
    assert pts["paeds"]["drivers"][0].startswith("Severe air")


def test_hospital_split_sums_to_district():
    s = shares({"A": snap(general=(50, 50)), "B": snap(general=(20, 80), paeds=(0, 30)), "C": None})
    for c in ("resp", "cardiac", "paeds"):
        assert sum(x[c] for x in s.values()) == pytest.approx(1.0)
    assert s["A"]["resp"] == 0.5 and s["C"]["resp"] == 0.0
    pts = district_forecast({"2026-12-20": acts(air=1.0)}, TODAY, days=1)
    total = sum(hospital_forecast(pts, snap(), s[h], NOW)[0]["expected"] for h in ("A", "B", "C"))
    assert total == pytest.approx(pts[0]["expected"], abs=0.02)


def test_capacity_ratio_and_low_confidence():
    assert capacity_ratio(80, 20, 10, 100) == 0.9
    assert capacity_ratio(0, 5, 5, 0) is None
    old = hospital_forecast(district_forecast({}, TODAY, 1), snap(updated=NOW - timedelta(hours=9)), {"resp": 1}, NOW)
    assert old[0]["lowConfidence"] is True
    assert hospital_forecast(district_forecast({}, TODAY, 1), snap(), {"resp": 1}, NOW)[0]["lowConfidence"] is False


@pytest.mark.parametrize(("ratio", "alerted", "sent"), [
    (0.84, None, False), (0.85, None, True), (0.86, None, True),
    (0.89, 0.86, False), (0.91, 0.86, True), (None, None, False)])
def test_alert_threshold_and_dedup(ratio, alerted, sent):
    assert should_alert(ratio, alerted) is sent


def user(role, scope):
    return {"sub": "u", "role": role, "scopeId": scope, "status": "approved"}


def test_cedar_read_forecast():
    h = {"hospitalId": "UP-KNP-H01", "districtId": "UP-KNP", "stateId": "UP"}
    d = {"districtId": "UP-KNP", "stateId": "UP"}
    assert is_allowed(user("hospital_staff", "UP-KNP-H01"), "readForecast", "Hospital", "UP-KNP-H01", h)
    assert not is_allowed(user("hospital_admin", "UP-KNP-H02"), "readForecast", "Hospital", "UP-KNP-H01", h)
    assert is_allowed(user("district_officer", "UP-KNP"), "readForecast", "Hospital", "UP-KNP-H01", h)
    assert is_allowed(user("district_officer", "UP-KNP"), "readForecast", "District", "UP-KNP", d)
    assert not is_allowed(user("district_officer", "UP-LKO"), "readForecast", "District", "UP-KNP", d)
    assert is_allowed(user("health_authority", "UP"), "readForecast", "District", "UP-KNP", d)
    assert not is_allowed(user("health_authority", "DL"), "readForecast", "Hospital", "UP-KNP-H01", h)
    assert not is_allowed(user("citizen", "UP-KNP"), "readForecast", "District", "UP-KNP", d)
    assert not is_allowed(user("hospital_staff", "UP-KNP-H01"), "readForecast", "District", "UP-KNP", d)
    assert not is_allowed(user("district_officer", "UP-KNP"), "updateCapacity", "Hospital", "UP-KNP-H01", h)


class FakeDb:
    def __init__(self, readings):
        self.items, self.readings = {}, readings

    def put(self, name, item, **kw):
        self.items[(item["scope"], item["sk"])] = item
        return True

    def query(self, name, pk_name, pk, sk_between=None):
        if name == "Readings":
            return self.readings
        if name == "Hospitals":
            return [{"districtId": pk, "hospitalId": f"{pk}-H01", "name": "LLR"}] if pk == "UP-KNP" else []
        return [i for (s, _), i in self.items.items() if s == pk]


def wire(app, monkeypatch, readings):
    db = FakeDb(readings)
    monkeypatch.setattr(app, "put", db.put)
    monkeypatch.setattr(app, "query", db.query)
    monkeypatch.setattr(app, "scan", lambda name: [] if name == "Households" else
                        [{"hospitalId": "UP-KNP-H01"} | snap(general=(90, 10), paeds=(18, 2))])
    monkeypatch.setattr(app, "DISTRICTS", [{"districtId": "UP-KNP", "terrain": "plains"}])
    return db


def ev(route, role, scope, params):
    return {"routeKey": route, "headers": {"authorization": "Bearer " + issue_dev_token("u", role, scope)},
            "pathParameters": params, "queryStringParameters": {"days": "7"}}


def test_daily_run_alerts_once_and_api_matches_contract(monkeypatch):
    app = load("surge")
    today = datetime.now(IST).replace(minute=0, second=0, microsecond=0)
    readings = [{"districtId": "UP-KNP", "ts": (today + timedelta(hours=h)).isoformat(), "aqiIn": 420, "windChillC": 3}
                for h in range(-24, 72)]
    db = wire(app, monkeypatch, readings)
    events = LocalEvents()
    first = app.run(today, events)
    assert first["failed"] == [] and first["alerts"] > 0 and len(events.published) == first["alerts"]
    assert events.published[0][0] == "surge.alert"
    assert app.run(today, events)["alerts"] == 0  # same ratios: no repeat

    r = app.handler(ev("GET /forecast/hospitals/{hospitalId}", "hospital_staff", "UP-KNP-H01",
                       {"hospitalId": "UP-KNP-H01"}), None)
    assert r["statusCode"] == 200
    check("getHospitalForecast", r)
    r = app.handler(ev("GET /forecast/districts/{districtId}", "district_officer", "UP-KNP",
                       {"districtId": "UP-KNP"}), None)
    assert r["statusCode"] == 200
    check("getDistrictForecast", r)
    assert app.handler(ev("GET /forecast/districts/{districtId}", "district_officer", "UP-LKO",
                          {"districtId": "UP-KNP"}), None)["statusCode"] == 403
    assert app.handler(ev("GET /forecast/hospitals/{hospitalId}", "citizen", "", {"hospitalId": "UP-KNP-H01"}),
                       None)["statusCode"] == 403
    assert db.items
