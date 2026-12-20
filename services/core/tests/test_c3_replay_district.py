"""C3: Time Machine replay engine + endpoints, and the district overview endpoint."""
import json
from pathlib import Path

from test_handlers_contract import HOSPITAL, SNAP, check, event, load

from aarohan_core import __version__
from aarohan_core.replay import district_replay, readings

ROOT = Path(__file__).resolve().parents[3]


def _rows(aqi_by_hour):
    return [{"ts": f"2024-11-{10 + h // 24:02d}T{h % 24:02d}:00:00+05:30", "aqiIn": a, "windChillC": 20.0,
             "visibilityM": 20000, "tempC": 20.0, "windKmh": 10.0} for h, a in enumerate(aqi_by_hour)]


def test_lead_time_on_synthetic_event():
    # Clean air, danger from hour 30, peak at hour 50 (inside the window starting on day 11).
    aqi = [80] * 30 + [380] * 20 + [480] + [380] * 20
    r = district_replay("DL-NDL", _rows(aqi), ("2024-11-11", "2024-11-12"))
    assert r["peakAt"] == "2024-11-12T02:00:00+05:30"
    assert r["warnedAt"] == "2024-11-11T06:00:00+05:30" and r["leadHours"] == 20


def test_no_warning_and_horizon_cap():
    assert district_replay("DL-NDL", _rows([80] * 48), ("2024-11-10", "2024-11-11"))["warnedAt"] is None
    r = district_replay("DL-NDL", _rows([380] * 100 + [480]), ("2024-11-14", "2024-11-14"))
    assert r["leadHours"] == 72  # warnings older than the 72 h engine horizon are not counted


def test_readings_rebuild_derives_aqi_and_chill():
    h = {"start": "2025-12-14T00:00", "tempC": [5.0, None], "windKmh": [10.0, 3.0], "visibilityM": [80, 90],
         "pm25": [200.0, 1.0], "pm10": [None, None]}
    rows = readings("UP-MTR", h)
    assert len(rows) == 1 and rows[0]["aqiIn"] > 300 and rows[0]["windChillC"] < 5


def test_replay_history_copy_matches_data_history():
    for f in (ROOT / "data" / "history").glob("*.json"):
        assert (ROOT / "services" / "replay" / "history" / f.name).read_text() == f.read_text(), f.name


def test_replay_endpoints_match_contract():
    app = load("replay")
    r = app.handler(event("GET /replay/events", "citizen", "u1"), None)
    check("listReplayEvents", r)
    r = app.handler(event("GET /replay", "district_officer", "o1", query={"eventId": "delhi-aqi-nov-2024"}), None)
    assert r["statusCode"] == 200
    check("getReplay", r)
    assert f'"coreVersion": "{__version__}"' in r["body"]
    assert app.handler(event("GET /replay", "citizen", "u1", query={"eventId": "nope"}), None)["statusCode"] == 404
    assert app.handler({"routeKey": "GET /replay/events", "headers": {}}, None)["statusCode"] == 401


def test_district_overview_matches_contract_and_is_scoped(monkeypatch):
    app = load("district")
    low = SNAP | {"oxygen": SNAP["oxygen"] | {"status": "low"}, "icu": {"free": 0, "ventilatorsFree": 0},
                  "lastShiftUpdate": app.datetime.now(app.IST).isoformat()}
    now = app.datetime.now(app.IST)
    def s(sid, at, hid, status):
        return {"sosId": sid, "type": "cold", "createdAt": at, "routedHospitalId": hid, "status": status}
    sos = [s("s1", now.isoformat(), "UP-KNP-H01", "escalated"), s("s2", "2026-01-01T00:00:00+05:30", "UP-KNP-H01", "closed"),
           s("s3", now.isoformat(), "DL-NDL-H01", "sent")]
    tr = [{"transferId": "t1", "status": "accepted", "requestedAt": now.isoformat(), "need": "icu",
           "fromName": "A", "toName": "B", "districtFrom": "UP-KNP", "districtTo": "UP-LKO"}]
    monkeypatch.setattr(app, "query", lambda name, k, v: [HOSPITAL] if name == "Hospitals" else [])
    monkeypatch.setattr(app, "scan", lambda name: {"HospitalSnapshot": [low], "Sos": sos, "Transfers": tr}[name])

    def ev(role, scope, did="UP-KNP"):
        e = event("GET /district/{districtId}/overview", role, "o1") | {"pathParameters": {"districtId": did}}
        from aarohan_core.auth import issue_dev_token
        e["headers"]["authorization"] = "Bearer " + issue_dev_token("o1", role, scope_id=scope)
        return e

    r = app.handler(ev("district_officer", "UP-KNP"), None)
    assert r["statusCode"] == 200
    check("getDistrictOverview", r)
    assert '"openSos": 1' in r["body"] and "oxygenLow" in r["body"] and "icuFull" in r["body"]
    assert [x["id"] for x in json.loads(r["body"])["recent"]] in (["s1", "t1"], ["t1", "s1"])  # 24 h only, own district
    assert app.handler(ev("health_authority", "UP"), None)["statusCode"] == 200
    assert app.handler(ev("district_officer", "DL-NDL"), None)["statusCode"] == 403
    assert app.handler(ev("citizen", ""), None)["statusCode"] == 403


def test_district_overview_includes_surge_alerts(monkeypatch):
    """A hospital whose latest forecast is at/over 85% is an alert on the district view; an older alert row whose day was
    since forecast lower is not (alert rows are only ever added)."""
    app = load("district")
    now = app.datetime.now(app.IST)
    ok = SNAP | {"lastShiftUpdate": now.isoformat()}
    today = now.date().isoformat()

    def row(r, d=today, cat="resp"):
        return {"hospitalId": "UP-KNP-H01", "districtId": "UP-KNP", "date": d, "category": cat, "capacityRatio": r,
                "drivers": [], "createdAt": now.isoformat()}

    stale_alert = {"alert#UP-KNP-H01": [row(0.97)]}
    latest = [row(0.86), row(0.91, cat="cardio"), row(0.95, "2020-01-01"), row(None, cat="x")]  # past day, no data
    rows = stale_alert | {"hospital#UP-KNP-H01": latest}
    monkeypatch.setattr(app, "query", lambda name, k, v: [HOSPITAL] if name == "Hospitals" else rows.get(v, []))
    monkeypatch.setattr(app, "scan", lambda name: {"HospitalSnapshot": [ok], "Sos": [], "Transfers": []}[name])
    from aarohan_core.auth import issue_dev_token
    e = event("GET /district/{districtId}/overview", "district_officer", "o1") | {"pathParameters": {"districtId": "UP-KNP"}}
    e["headers"]["authorization"] = "Bearer " + issue_dev_token("o1", "district_officer", scope_id="UP-KNP")
    r = app.handler(e, None)
    check("getDistrictOverview", r)
    surge = [x for x in json.loads(r["body"])["alerts"] if x["kind"] == "surgeForecast"]
    assert len(surge) == 1 and surge[0]["capacityRatio"] == 0.91 and surge[0]["hospitalId"] == "UP-KNP-H01"

    rows = stale_alert | {"hospital#UP-KNP-H01": [row(0.70)]}  # the day was re-forecast lower: no alert
    assert not [x for x in json.loads(app.handler(e, None)["body"])["alerts"] if x["kind"] == "surgeForecast"]


def test_documented_onset_warned():
    # Clean air, danger from hour 30; the source dates the event 12 Nov at 02:00.
    aqi = [80] * 30 + [380] * 40
    r = district_replay("DL-NDL", _rows(aqi), ("2024-11-11", "2024-11-12"), onset="2024-11-12T02:00:00+05:30")
    assert r["peakAt"] == "2024-11-12T02:00:00+05:30" and r["status"] == "warned"
    assert r["warnedAt"] == "2024-11-11T06:00:00+05:30" and r["leadHours"] == 20 and r["dangerHours"] == 20


def test_documented_day_without_hour_uses_first_danger_hour_that_day():
    # Date-only source (00:00): clean until 12 Nov 09:00, then danger; earlier spikes on 11 Nov 20:00-22:00.
    aqi = [80] * 44 + [380] * 3 + [80] * 10 + [380] * 10
    r = district_replay("DL-NDL", _rows(aqi), ("2024-11-11", "2024-11-12"), onset="2024-11-12T00:00:00+05:30")
    assert r["peakAt"] == "2024-11-12T09:00:00+05:30"
    assert r["warnedAt"] == "2024-11-11T20:00:00+05:30" and r["leadHours"] == 13 and r["dangerHours"] == 3


def test_documented_onset_missed():
    r = district_replay("DL-NDL", _rows([80] * 60), ("2024-11-11", "2024-11-12"), onset="2024-11-11T12:00:00+05:30")
    assert r["status"] == "missed" and r["warnedAt"] is None and r["leadHours"] is None
