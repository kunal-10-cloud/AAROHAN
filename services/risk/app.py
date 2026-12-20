"""GET /households/{id}/risk, GET /meta/scoring, GET /districts/{id}/readings, GET /districts/{id}/trend, GET /air."""
import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

from aarohan_core.adapters.dynamo import get, put, query
from aarohan_core.air import air_at_point, place_readings
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.ingest import IST
from aarohan_core.risk import household_risk, scoring_meta
from aarohan_core.trend import MAX_DAYS, SOURCE_NOTE, daily, fetch

DISTRICTS = {d["districtId"]: d for d in json.loads((Path(__file__).parent / "districts.json").read_text())["districts"]}
TERRAIN = {k: d["terrain"] for k, d in DISTRICTS.items()}


def _resp(code: int, body) -> dict:
    return {"statusCode": code, "headers": {"content-type": "application/json"},
            "body": json.dumps(body, default=lambda o: int(o) if o == int(o) else float(o))}


def _readings(district_id: str, start: str, end: str) -> list[dict]:
    items = query("Readings", "districtId", district_id, (start, end))
    return [{k: (float(v) if isinstance(v, Decimal) else v) for k, v in item.items()} for item in items]


def _trend(did: str, days: str, now: datetime) -> dict:
    """Public environmental data, so any signed-in user may read it (no Cedar check, like /readings)."""
    district = DISTRICTS.get(did)
    if district is None or not (days or "30").isdigit() or not 1 <= int(days or 30) <= MAX_DAYS:
        return _resp(400, {"error": "unknown districtId or days not 1..30"})
    key = {"districtId": did, "ts": f"trend#{now.date().isoformat()}"}  # one cached row per district per IST day
    cached = get("Readings", key)
    if cached:
        points = json.loads(cached["points"])
    else:
        try:
            points = daily(*fetch(district, now.date()), now.date(), MAX_DAYS)
        except Exception:  # noqa: BLE001 - upstream down and no snapshot
            return _resp(503, {"error": "trend source unavailable"})
        put("Readings", key | {"points": json.dumps(points), "expiresAt": int(now.timestamp()) + 2 * 86400})
    return _resp(200, {"districtId": did, "source": SOURCE_NOTE, "dataKind": "modelled",
                       "points": points[MAX_DAYS - int(days or 30):]})


def _ist(text: str) -> datetime:
    t = datetime.fromisoformat(text)
    return t.replace(tzinfo=IST) if t.tzinfo is None else t.astimezone(IST)


def handler(event, context):
    route = event.get("routeKey", "")
    if route == "GET /meta/scoring":
        return _resp(200, scoring_meta())
    now = datetime.now(UTC).astimezone(IST).replace(minute=0, second=0, microsecond=0)
    if route == "GET /districts/{districtId}/readings":  # public: modelled weather/AQI, no personal data
        q = event.get("queryStringParameters") or {}
        try:  # stored ts are +05:30 strings and compared as strings, so normalise to IST (no zone = IST)
            start = _ist(q["from"]) if q.get("from") else now
            end = min(_ist(q["to"]) if q.get("to") else now + timedelta(hours=72),
                      start + timedelta(days=7))  # bounded: anyone can call this
        except ValueError:
            return _resp(400, {"error": "from/to must be ISO timestamps"})
        if end < start:
            return _resp(400, {"error": "to must not be before from"})
        return _resp(200, _readings((event.get("pathParameters") or {}).get("districtId", ""),
                                    start.isoformat(), end.isoformat()))
    try:
        user = identity(event)
    except Unauthorized:
        return _resp(401, {"error": "unauthorized"})
    params = event.get("pathParameters") or {}

    if route == "GET /air":  # public environmental data: any signed-in user
        q = event.get("queryStringParameters") or {}
        try:
            lat, lon = float(q["lat"]), float(q["lon"])
        except (KeyError, TypeError, ValueError):
            return _resp(400, {"error": "lat and lon are required numbers"})
        if not (6 <= lat <= 38 and 68 <= lon <= 98):
            return _resp(400, {"error": "lat/lon must be within India"})
        try:
            return _resp(200, air_at_point(lat, lon, now))
        except Exception:  # noqa: BLE001 - upstream down
            return _resp(503, {"error": "air source unavailable"})

    if route == "GET /districts/{districtId}/trend":
        return _trend(params.get("districtId", ""), (event.get("queryStringParameters") or {}).get("days", ""), now)

    hid = params["householdId"]
    items = query("Households", "householdId", hid)
    meta = next((i for i in items if i["sk"] == "meta"), None)
    if meta is None:
        return _resp(404, {"error": "household not found"})
    if not is_allowed(user, "readHousehold", "Household", hid, {"ownerId": meta.get("ownerUserId", "")}):
        return _resp(403, {"error": "forbidden"})
    members = [i | {"memberId": i["sk"].split("#", 1)[1]} for i in items if i["sk"].startswith("member#")]
    q = event.get("queryStringParameters") or {}
    hours = min(int(q.get("hours", 72)), 72)
    if q.get("lang") in ("en", "hi", "hinglish"):  # the reader's screen language wins over the member's stored one
        members = [m | {"lang": "en" if q["lang"] == "en" else "hi"} for m in members]
    d = DISTRICTS.get(meta["districtId"], {})
    readings, place = place_readings(
        meta, (d.get("lat"), d.get("lon")), now, hours,
        lambda: _readings(meta["districtId"], now.isoformat(), (now + timedelta(hours=hours - 1)).isoformat()))
    if not readings:
        return _resp(503, {"error": "no readings yet for district"})
    # shortcut: RiskSnapshots write skipped (table not in template yet); add when Phase 5/12 needs history.
    return _resp(200, household_risk(meta | {"householdId": hid}, members, readings,
                                     TERRAIN.get(meta["districtId"], "plains"), now) | {"place": place})
