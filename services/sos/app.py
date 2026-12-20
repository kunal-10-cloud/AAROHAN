"""POST /sos, GET /sos/{id}, GET /hospitals/{id}/sos (inbox), POST /sos/{id}/ack."""
import time
import uuid
from datetime import datetime

from aarohan_core.adapters.dynamo import get, increment, put, query_index, scan
from aarohan_core.adapters.events import publish
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.hospitals import attrs
from aarohan_core.http import body, now_iso, resp
from aarohan_core.ingest import IST
from aarohan_core.sos import (
    RATE_LIMIT,
    Conflict,
    ack,
    check_input,
    new_sos,
    rate_key,
    route,
    view,
)

TTL_SECONDS = 90 * 24 * 3600


def _save(sos: dict, created_by: str) -> None:
    # routedHospitalId is a GSI key, so it is omitted (not null) while unrouted.
    put("Sos", {k: v for k, v in sos.items() if v is not None}
        | {"createdBy": created_by, "expiresAt": int(time.time()) + TTL_SECONDS})


def _staff_ok(user: dict, action: str, hospital_id: str | None) -> bool:
    return bool(hospital_id) and is_allowed(user, action, "Hospital", hospital_id, attrs(hospital_id))


def handler(event, context):
    try:
        user = identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    r = event.get("routeKey", "")
    p = event.get("pathParameters") or {}
    try:
        if r == "POST /sos":
            if not is_allowed(user, "createSos", "Sos", "new", {}):
                return resp(403, {"error": "forbidden"})
            data = check_input(body(event))
            hid = (get("Users", {"userId": user["sub"]}) or {}).get("householdId")
            member = get("Households", {"householdId": hid, "sk": "member#" + data["memberId"]}) if hid else None
            if member is None:
                return resp(400, {"error": "memberId is not in your household"})
            # shortcut: Households has no TTL enabled, so old hourly counters stay (one tiny item per SOS hour).
            if increment("Households", rate_key(hid, datetime.now(IST)), "sosCount", int(time.time()) + 7200) > RATE_LIMIT:
                return resp(429, {"error": f"at most {RATE_LIMIT} SOS per household per hour; call 112 or 108"})
            snaps = {s["hospitalId"]: s for s in scan("HospitalSnapshot")}
            hospital = route(scan("Hospitals"), snaps, data["lat"], data["lon"], preferred=data.get("hospitalId"))
            sos = new_sos("sos_" + uuid.uuid4().hex[:12], hid, member, data, hospital, now_iso())
            _save(sos, user["sub"])
            publish("sos.created", {"sosId": sos["sosId"], "householdId": hid, "hospitalId": sos.get("routedHospitalId"),
                                    "createdBy": user["sub"], "type": sos["type"]}, f"sos.created#{sos['sosId']}")
            return resp(201, view(sos))

        if r == "GET /hospitals/{hospitalId}/sos":
            if not _staff_ok(user, "readSos", p["hospitalId"]):
                return resp(403, {"error": "forbidden"})
            items = query_index("Sos", "byHospital", "routedHospitalId", p["hospitalId"])
            return resp(200, {"items": [view(i) for i in items]})

        item = get("Sos", {"sosId": p["sosId"]})
        if item is None:
            return resp(404, {"error": "sos not found"})
        if r == "GET /sos/{sosId}":
            if item.get("createdBy") != user["sub"] and not _staff_ok(user, "readSos", item.get("routedHospitalId")):
                return resp(403, {"error": "forbidden"})
            return resp(200, view(item))

        # POST /sos/{sosId}/ack
        if not _staff_ok(user, "ackSos", item.get("routedHospitalId")):
            return resp(403, {"error": "forbidden"})
        data = body(event)
        note = data.get("note")
        if set(data) - {"note"} or (note is not None and (not isinstance(note, str) or len(note) > 500)):
            return resp(400, {"error": "body is {note?: string of at most 500 chars}"})
        current = view(item)
        try:
            updated = ack(current, user["sub"], note, now_iso())
        except Conflict as e:
            return resp(409, {"error": str(e)})
        if updated is not current:
            _save(updated, item["createdBy"])
            publish("sos.acknowledged", {"sosId": item["sosId"], "householdId": item["householdId"],
                                         "createdBy": item["createdBy"], "note": note or ""}, f"sos.ack#{item['sosId']}")
        return resp(200, view(updated))
    except ValueError as e:
        return resp(400, {"error": str(e)})
