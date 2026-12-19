"""GET /hospitals (near a point or in a district) and POST /hospitals/{id}/updates (shift update)."""
from aarohan_core.adapters.dynamo import get, plain, query, scan, transact_put
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.hospitals import attrs, check_shift_update, nearest, public
from aarohan_core.http import body, now_iso, resp
from aarohan_core.validate import DISTRICT

SNAPSHOT_FIELDS = ("hospitalId", "beds", "icu", "oxygen", "lastShiftUpdate")


def snapshots() -> dict[str, dict]:
    return {s["hospitalId"]: s for s in scan("HospitalSnapshot")}


def handler(event, context):
    try:
        user = identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    try:
        if event.get("routeKey") == "GET /hospitals":
            if not is_allowed(user, "findHospitals", "Hospital", "*", {}):
                return resp(403, {"error": "forbidden"})
            q = event.get("queryStringParameters") or {}
            if q.get("lat") is not None and q.get("lon") is not None:
                lat, lon = float(q["lat"]), float(q["lon"])
                # shortcut: returns the 10 nearest; the contract has no page size, add one if the UI needs more.
                return resp(200, {"hospitals": nearest(scan("Hospitals"), snapshots(), lat, lon)})
            if DISTRICT.match(q.get("districtId") or ""):
                snaps = snapshots()
                rows = plain(query("Hospitals", "districtId", q["districtId"]))
                return resp(200, {"hospitals": [public(h, snaps.get(h["hospitalId"])) for h in rows]})
            return resp(400, {"error": "give lat and lon, or districtId"})

        hid = event["pathParameters"]["hospitalId"]
        a = attrs(hid)
        if not is_allowed(user, "updateCapacity", "Hospital", hid, a):
            return resp(403, {"error": "forbidden"})
        data = check_shift_update(body(event))
        if get("Hospitals", {"districtId": a["districtId"], "hospitalId": hid}) is None:
            return resp(404, {"error": "hospital not found"})
        now = now_iso()
        snap = {"hospitalId": hid, "beds": data["beds"], "icu": data["icu"], "oxygen": data["oxygen"], "lastShiftUpdate": now}
        transact_put([
            ("HospitalUpdates", {"hospitalId": hid, "ts": f"ts#{now}#full", "shift": data["shift"], "values": data,
                                 "userId": user["sub"]}),
            ("HospitalSnapshot", snap | {"sk": "latest", "updatedBy": user["sub"]}),
        ])
        return resp(200, snap)
    except ValueError as e:
        return resp(400, {"error": str(e)})
