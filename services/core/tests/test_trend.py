"""AQI trend: daily aggregation on real Open-Meteo UP-KNP data, and the handler against the contract."""
import json
from datetime import date
from pathlib import Path

from test_handlers_contract import check, load

from aarohan_core.trend import daily

FIX = Path(__file__).resolve().parents[3] / "contracts" / "fixtures" / "open-meteo"
AIR, WX = (json.loads((FIX / f"trend-{k}-UP-KNP.json").read_text()) for k in ("air", "weather"))
TODAY = date(2026, 12, 19)


def test_daily_shape_and_values():
    pts = daily(AIR, WX, TODAY, 30)
    assert len(pts) == 34 and pts[0]["date"] == "2026-11-19" and pts[-1]["date"] == "2026-12-22"
    assert [p["kind"] for p in pts[29:32]] == ["observed", "observed", "forecast"]
    p = pts[30]  # today: 24 h means and daily minima
    assert (p["pm25"], p["pm10"], p["aqiIn"], p["minTempC"], p["minVisibilityM"]) == (65.6, 68.0, 117, 9.7, 4840.0)


def test_daily_missing_data_is_null():
    empty = {"hourly": {"time": [], "pm2_5": [], "pm10": [], "temperature_2m": [], "visibility": []}}
    p = daily(empty, empty, TODAY, 1)[0]
    assert p["aqiIn"] is None and p["minTempC"] is None


def test_trend_handler(monkeypatch):
    from test_handlers_contract import event
    app = load("risk")
    store = {}
    monkeypatch.setattr(app, "get", lambda name, key: store.get(key["ts"]))
    monkeypatch.setattr(app, "put", lambda name, item: store.__setitem__(item["ts"], item))
    calls = []
    monkeypatch.setattr(app, "fetch", lambda d, today: calls.append(1) or (AIR, WX))
    ev = event("GET /districts/{districtId}/trend", "hospital_staff", "s1", query={"days": "7"})
    ev["pathParameters"] = {"districtId": "UP-KNP"}
    r = app.handler(ev, None)
    assert r["statusCode"] == 200
    check("getDistrictTrend", r)
    assert len(json.loads(r["body"])["points"]) == 11
    assert app.handler(ev, None)["statusCode"] == 200 and len(calls) == 1  # second call served from cache
    ev["queryStringParameters"] = {"days": "31"}
    assert app.handler(ev, None)["statusCode"] == 400
    ev["pathParameters"] = {"districtId": "XX-XXX"}
    ev["queryStringParameters"] = None
    assert app.handler(ev, None)["statusCode"] == 400


def test_district_readings_are_public_and_bounded(monkeypatch):
    app = load("risk")
    seen = []
    monkeypatch.setattr(app, "_readings", lambda d, a, b: seen.append((a, b)) or [{"districtId": d, "ts": a}])
    ev = {"routeKey": "GET /districts/{districtId}/readings", "headers": {}, "pathParameters": {"districtId": "UP-KNP"},
          "queryStringParameters": {"from": "2026-01-01T00:00:00+05:30", "to": "2026-12-31T00:00:00+05:30"}}
    assert app.handler(ev, None)["statusCode"] == 200  # public: Open-Meteo data, no personal data
    a, b = seen[0]
    from datetime import datetime
    assert (datetime.fromisoformat(b) - datetime.fromisoformat(a)).total_seconds() <= 7 * 24 * 3600


def test_district_readings_normalise_times_to_ist_and_reject_bad_ranges(monkeypatch):
    app = load("risk")
    seen = []
    monkeypatch.setattr(app, "_readings", lambda d, a, b: seen.append((a, b)) or [])

    def call(**q):
        return app.handler({"routeKey": "GET /districts/{districtId}/readings", "headers": {},
                            "pathParameters": {"districtId": "UP-KNP"}, "queryStringParameters": q}, None)["statusCode"]

    assert call(**{"from": "2026-12-20T00:00:00"}) == 200  # no zone: read as India time
    assert call(**{"from": "2026-12-20T00:00:00Z", "to": "2026-12-20T06:00:00Z"}) == 200
    assert seen[0][0] == "2026-12-20T00:00:00+05:30"
    assert seen[1] == ("2026-12-20T05:30:00+05:30", "2026-12-20T11:30:00+05:30")
    assert call(**{"from": "2026-12-21T00:00:00+05:30", "to": "2026-12-20T00:00:00+05:30"}) == 400
    assert call(**{"from": "yesterday"}) == 400
