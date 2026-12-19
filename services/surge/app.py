"""Phase 5 surge. Scheduled (EventBridge, no routeKey): forecast every district and hospital into SurgeForecast and
publish surge.alert. API: GET /forecast/hospitals/{hospitalId} and GET /forecast/districts/{districtId}."""
import json
from datetime import datetime, timedelta
from pathlib import Path

from aarohan_core.adapters.dynamo import plain, put, query, scan
from aarohan_core.adapters.events import event_port
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.hospitals import attrs
from aarohan_core.http import resp
from aarohan_core.ingest import IST
from aarohan_core.uplifts import (
    daily_activation,
    district_forecast,
    hospital_forecast,
    shares,
    should_alert,
)
from aarohan_core.validate import DISTRICT
from aws_lambda_powertools import Logger

logger = Logger()
DISTRICTS = json.loads((Path(__file__).parent / "districts.json").read_text())["districts"]
TTL_DAYS = 14


def _items(scope: str) -> list[dict]:
    return plain(query("SurgeForecast", "scope", scope))


def _point(item: dict) -> dict:
    keys = ("date", "category", "expected", "low", "high", "capacityRatio", "drivers", "lowConfidence")
    return {k: item.get(k) for k in keys if k in item}


def run_district(d: dict, snaps: dict[str, dict], now: datetime, events) -> int:
    """Forecast one district and its hospitals; returns the number of alerts sent."""
    today = now.date()
    span = ((today - timedelta(days=1)).isoformat(), (today + timedelta(days=8)).isoformat())
    readings = plain(query("Readings", "districtId", d["districtId"], span))
    points = district_forecast(daily_activation(readings, d.get("terrain", "plains")), today)
    hospitals = plain(query("Hospitals", "districtId", d["districtId"]))
    hs = {h["hospitalId"]: snaps.get(h["hospitalId"]) for h in hospitals}
    split = shares(hs)
    stamp = {"generatedAt": now.isoformat(timespec="seconds"), "expiresAt": int(now.timestamp()) + TTL_DAYS * 86400}
    for p in points:
        put("SurgeForecast", p | stamp | {"scope": f"district#{d['districtId']}", "sk": f"date#{p['date']}#{p['category']}"})
    sent = 0
    for hid, snap in hs.items():
        old = {i["sk"]: i.get("alertedRatio") for i in _items(f"hospital#{hid}")}
        for p in hospital_forecast(points, snap, split[hid], now):
            sk = f"date#{p['date']}#{p['category']}"
            alerted = old.get(sk)
            if should_alert(p["capacityRatio"], alerted):
                alert = {"hospitalId": hid, "districtId": d["districtId"], "date": p["date"], "category": p["category"],
                         "capacityRatio": p["capacityRatio"], "drivers": p["drivers"], "createdAt": stamp["generatedAt"]}
                put("SurgeForecast", alert | {"scope": f"alert#{hid}", "sk": f"{sk}#{stamp['generatedAt']}",
                                              "expiresAt": stamp["expiresAt"]})
                events.publish("surge.alert", alert)
                alerted, sent = p["capacityRatio"], sent + 1
            put("SurgeForecast", p | stamp | {"scope": f"hospital#{hid}", "sk": sk, "alertedRatio": alerted})
    return sent


def run(now: datetime | None = None, events=None) -> dict:
    now = now or datetime.now(IST)
    events = events or event_port()
    snaps = {s["hospitalId"]: s for s in scan("HospitalSnapshot")}
    alerts, failed = 0, []
    for d in DISTRICTS:
        try:
            alerts += run_district(d, snaps, now, events)
        except Exception:  # one district failing must not stop the rest
            logger.exception("surge failed", extra={"districtId": d["districtId"]})
            failed.append(d["districtId"])
    return {"districts": len(DISTRICTS) - len(failed), "alerts": alerts, "failed": failed}


def _window(items: list[dict], days: int) -> list[dict]:
    today = datetime.now(IST).date()
    last = (today + timedelta(days=days - 1)).isoformat()
    return sorted((i for i in items if today.isoformat() <= i.get("date", "") <= last),
                  key=lambda i: (i["date"], i["category"]))


def handler(event, context):
    route = event.get("routeKey")
    if not route:
        return run()
    try:
        user = identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    params = event.get("pathParameters") or {}
    try:
        days = max(1, min(int((event.get("queryStringParameters") or {}).get("days", 7)), 7))
        if route == "GET /forecast/hospitals/{hospitalId}":
            hid = params["hospitalId"]
            a = attrs(hid)
            if not is_allowed(user, "readForecast", "Hospital", hid, a):
                return resp(403, {"error": "forbidden"})
            items = _window(_items(f"hospital#{hid}"), days)
            alerts = sorted(_items(f"alert#{hid}"), key=lambda i: i["createdAt"], reverse=True)[:20]
            keys = ("hospitalId", "districtId", "date", "category", "capacityRatio", "drivers", "createdAt")
            return resp(200, {"hospitalId": hid, "generatedAt": max((i["generatedAt"] for i in items), default=None),
                              "series": [_point(i) for i in items],
                              "alerts": [{k: x[k] for k in keys} for x in alerts]})
        did = params["districtId"]
        if not DISTRICT.match(did):
            raise ValueError("bad districtId")
        if not is_allowed(user, "readForecast", "District", did, {"districtId": did, "stateId": did[:2]}):
            return resp(403, {"error": "forbidden"})
        items = _window(_items(f"district#{did}"), days)
        ranking = []
        for h in plain(query("Hospitals", "districtId", did)):
            ratios = [i for i in _window(_items(f"hospital#{h['hospitalId']}"), days) if i.get("capacityRatio") is not None]
            peak = max(ratios, key=lambda i: i["capacityRatio"], default=None)
            ranking.append({"hospitalId": h["hospitalId"], "name": h.get("name", h["hospitalId"]),
                            "peakRatio": peak and peak["capacityRatio"], "peakDate": peak and peak["date"],
                            "peakCategory": peak and peak["category"]})
        ranking.sort(key=lambda r: -1 if r["peakRatio"] is None else r["peakRatio"], reverse=True)
        return resp(200, {"districtId": did, "generatedAt": max((i["generatedAt"] for i in items), default=None),
                          "series": [_point(i) for i in items], "hospitals": ranking})
    except ValueError as e:
        return resp(400, {"error": str(e)})
