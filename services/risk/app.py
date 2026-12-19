"""GET /households/{id}/risk, GET /meta/scoring and GET /districts/{id}/readings."""
import json
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path

from aarohan_core.adapters.dynamo import query
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.ingest import IST
from aarohan_core.risk import household_risk, scoring_meta

TERRAIN = {d["districtId"]: d["terrain"]
           for d in json.loads((Path(__file__).parent / "districts.json").read_text())["districts"]}


def _resp(code: int, body) -> dict:
    return {"statusCode": code, "headers": {"content-type": "application/json"},
            "body": json.dumps(body, default=lambda o: int(o) if o == int(o) else float(o))}


def _readings(district_id: str, start: str, end: str) -> list[dict]:
    items = query("Readings", "districtId", district_id, (start, end))
    return [{k: (float(v) if isinstance(v, Decimal) else v) for k, v in item.items()} for item in items]


def handler(event, context):
    route = event.get("routeKey", "")
    if route == "GET /meta/scoring":
        return _resp(200, scoring_meta())
    try:
        user = identity(event)
    except Unauthorized:
        return _resp(401, {"error": "unauthorized"})
    params = event.get("pathParameters") or {}
    now = datetime.now(UTC).astimezone(IST).replace(minute=0, second=0, microsecond=0)

    if route == "GET /districts/{districtId}/readings":
        q = event.get("queryStringParameters") or {}
        start = q.get("from") or now.isoformat()
        end = q.get("to") or (now + timedelta(hours=72)).isoformat()
        return _resp(200, _readings(params["districtId"], start, end))

    hid = params["householdId"]
    items = query("Households", "householdId", hid)
    meta = next((i for i in items if i["sk"] == "meta"), None)
    if meta is None:
        return _resp(404, {"error": "household not found"})
    if not is_allowed(user, "readHousehold", "Household", hid, {"ownerId": meta.get("ownerUserId", "")}):
        return _resp(403, {"error": "forbidden"})
    members = [i | {"memberId": i["sk"].split("#", 1)[1]} for i in items if i["sk"].startswith("member#")]
    hours = min(int((event.get("queryStringParameters") or {}).get("hours", 72)), 72)
    readings = _readings(meta["districtId"], now.isoformat(), (now + timedelta(hours=hours - 1)).isoformat())
    if not readings:
        return _resp(503, {"error": "no readings yet for district"})
    # shortcut: RiskSnapshots write skipped (table not in template yet); add when Phase 5/12 needs history.
    return _resp(200, household_risk(meta | {"householdId": hid}, members, readings,
                                     TERRAIN.get(meta["districtId"], "plains"), now))
