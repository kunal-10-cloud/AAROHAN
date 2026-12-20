"""Hospitals: list, shift update, latest snapshot, ambulances, and patient transfers (Phase 11)."""
import uuid
from datetime import datetime, timedelta

from aarohan_core.adapters.dynamo import (
    get,
    plain,
    put,
    query,
    query_index,
    scan,
    transact_put,
)
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.hospitals import (
    LOGISTICS,
    TRANSFER_MOVES,
    attrs,
    candidates,
    check_ambulance,
    check_shift_update,
    check_transfer,
    nearest,
    public,
    reserve,
)
from aarohan_core.http import body, now_iso, resp
from aarohan_core.validate import DISTRICT, enum

SNAPSHOT_FIELDS = ("hospitalId", "beds", "icu", "oxygen", "lastShiftUpdate", *LOGISTICS)
AMB_FIELDS = ("ambulanceId", "regNo", "type", "status", "updatedAt")


def snapshots() -> dict[str, dict]:
    return {s["hospitalId"]: s for s in scan("HospitalSnapshot")}


def snapshot_view(s: dict) -> dict:
    return {k: s[k] for k in SNAPSHOT_FIELDS if k in s}


def update_view(x: dict) -> dict:
    v = x["values"]
    out = {"ts": x["ts"].split("#")[1], "shift": x["shift"], "isSynthetic": bool(x.get("isSynthetic"))}
    return out | {k: v[k] for k in ("beds", "icu", "oxygen", "supplies") if k in v}


def transfer_view(t: dict) -> dict:
    return {k: v for k, v in t.items() if k != "createdBy"}


def allowed(user: dict, action: str, hid: str) -> bool:
    return is_allowed(user, action, "Hospital", hid, attrs(hid))


def transfer_route(user, r, p, event):
    t = get("Transfers", {"transferId": p["transferId"]})
    if t is None:
        return resp(404, {"error": "transfer not found"})
    data = body(event) if event.get("body") else {}  # accept has an optional body
    now = now_iso()
    if r == "POST /transfers/{transferId}/accept":
        side, new = t["toHospitalId"], "accepted"
    elif r == "POST /transfers/{transferId}/reject":
        side, new = t["toHospitalId"], "rejected"
        enum(data.get("reason"), "reason", {"noBed", "noSpecialist", "other"})
    else:
        new = data.get("status")
        enum(new, "status", {"in_transit", "arrived", "cancelled"})
        side = t["toHospitalId"] if new == "arrived" else t["fromHospitalId"]
    if not allowed(user, "handleTransfers", side):
        return resp(403, {"error": "forbidden"})
    if new not in TRANSFER_MOVES.get(t["status"], set()):
        return resp(409, {"error": f"cannot go from {t['status']} to {new}"})
    prev = t["status"]
    t = t | {"status": new, "history": [*t["history"], {"status": new, "ts": now, "by": user["sub"]}]}
    if new in ("accepted", "rejected"):
        t["decidedAt"] = now
    t |= {k: data[k][:200] for k in ("reason", "note", "bedReadyAt") if isinstance(data.get(k), str)}
    writes = [("Transfers", t)]
    # P11-FR22: accepting reserves one bed at the receiver; arrived/cancelled after acceptance releases it.
    delta = 1 if new == "accepted" else -1 if prev in ("accepted", "in_transit") and new != "in_transit" else 0
    if delta:
        snap = get("HospitalSnapshot", {"hospitalId": t["toHospitalId"]})
        if snap is None:
            return resp(409, {"error": "receiver has no capacity snapshot"})
        writes.append(("HospitalSnapshot", reserve(snap, t["need"], delta, arrived=new == "arrived")))
    transact_put(writes)
    return resp(200, transfer_view(t))


def handler(event, context):
    try:
        user = identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    r = event.get("routeKey", "")
    p = event.get("pathParameters") or {}
    q = event.get("queryStringParameters") or {}
    try:
        if r == "GET /hospitals":
            if not is_allowed(user, "findHospitals", "Hospital", "*", {}):
                return resp(403, {"error": "forbidden"})
            if q.get("lat") is not None and q.get("lon") is not None:
                lat, lon = float(q["lat"]), float(q["lon"])
                # shortcut: returns the 10 nearest; the contract has no page size, add one if the UI needs more.
                return resp(200, {"hospitals": nearest(scan("Hospitals"), snapshots(), lat, lon)})
            if DISTRICT.match(q.get("districtId") or ""):
                snaps = snapshots()
                rows = plain(query("Hospitals", "districtId", q["districtId"]))
                return resp(200, {"hospitals": [public(h, snaps.get(h["hospitalId"])) for h in rows]})
            return resp(400, {"error": "give lat and lon, or districtId"})

        if r.startswith("POST /transfers/"):
            return transfer_route(user, r, p, event)

        if r == "POST /transfers":
            hid = user.get("scopeId") or ""
            if not hid or not allowed(user, "handleTransfers", hid):
                return resp(403, {"error": "forbidden"})
            data = check_transfer(body(event))
            if data["toHospitalId"] == hid:
                return resp(400, {"error": "cannot transfer to the same hospital"})
            names = {}
            for h_id in (hid, data["toHospitalId"]):
                h = get("Hospitals", {"districtId": h_id[:6], "hospitalId": h_id})
                if h is None:
                    return resp(404, {"error": f"hospital {h_id} not found"})
                names[h_id] = h["name"]
            now = now_iso()
            t = data | {"transferId": "tr_" + uuid.uuid4().hex[:12], "fromHospitalId": hid,
                        "fromName": names[hid], "toName": names[data["toHospitalId"]], "districtFrom": hid[:6],
                        "districtTo": data["toHospitalId"][:6], "status": "requested", "requestedAt": now,
                        "history": [{"status": "requested", "ts": now, "by": user["sub"]}], "createdBy": user["sub"]}
            put("Transfers", t)
            return resp(201, transfer_view(t))

        hid = p["hospitalId"]
        a = attrs(hid)
        if r == "GET /hospitals/{hospitalId}/snapshot":
            if not allowed(user, "readCapacity", hid):
                return resp(403, {"error": "forbidden"})
            snap = get("HospitalSnapshot", {"hospitalId": hid})
            return resp(200, snapshot_view(snap)) if snap else resp(404, {"error": "no shift update yet"})

        if r == "GET /hospitals/{hospitalId}/updates":
            if not allowed(user, "readCapacity", hid):
                return resp(403, {"error": "forbidden"})
            days = int(q.get("days") or 14)
            if not 1 <= days <= 30:
                return resp(400, {"error": "days must be 1-30"})
            since = (datetime.fromisoformat(now_iso()) - timedelta(days=days)).isoformat()
            rows = query("HospitalUpdates", "hospitalId", hid, ("ts#" + since, "ts#~"))
            return resp(200, {"items": [update_view(x) for x in plain(rows)]})

        if r == "GET /hospitals/{hospitalId}/ambulances":
            if not (allowed(user, "readCapacity", hid) or allowed(user, "readAmbulances", hid)):
                return resp(403, {"error": "forbidden"})
            rows = query("Ambulances", "hospitalId", hid)
            return resp(200, {"items": [{k: x[k] for k in AMB_FIELDS} for x in plain(rows)]})

        if r == "PUT /hospitals/{hospitalId}/ambulances/{ambulanceId}":
            full = allowed(user, "updateCapacity", hid)  # staff/admin add and edit; crew only switch status
            if not full and not allowed(user, "setAmbulanceStatus", hid):
                return resp(403, {"error": "forbidden"})
            amb_id = p["ambulanceId"]
            if not amb_id.isalnum() or len(amb_id) > 20:
                return resp(400, {"error": "ambulanceId must be 1-20 letters or digits"})
            item = check_ambulance(body(event)) | {"ambulanceId": amb_id, "updatedAt": now_iso()}
            if not full:
                old = get("Ambulances", {"hospitalId": hid, "sk": "amb#" + amb_id})
                if old is None:
                    return resp(404, {"error": "ambulance not found"})
                if (old["regNo"], old["type"]) != (item["regNo"], item["type"]):
                    return resp(403, {"error": "crew can change only the status"})
            put("Ambulances", item | {"hospitalId": hid, "sk": "amb#" + amb_id, "updatedBy": user["sub"]})
            return resp(200, item)

        if r == "GET /hospitals/{hospitalId}/transfer-candidates":
            if not allowed(user, "handleTransfers", hid):
                return resp(403, {"error": "forbidden"})
            enum(q.get("need"), "need", {"icu", "oxygen", "general"})
            hospitals = scan("Hospitals")
            origin = next((h for h in hospitals if h["hospitalId"] == hid), None)
            if origin is None:
                return resp(404, {"error": "hospital not found"})
            now = datetime.fromisoformat(now_iso())
            return resp(200, {"candidates": candidates(origin, hospitals, snapshots(), q["need"], now)})

        if r == "GET /hospitals/{hospitalId}/transfers":
            if not allowed(user, "readCapacity", hid):
                return resp(403, {"error": "forbidden"})
            direction = q.get("direction", "incoming")
            enum(direction, "direction", {"incoming", "outgoing"})
            index, key = ("byTo", "toHospitalId") if direction == "incoming" else ("byFrom", "fromHospitalId")
            return resp(200, {"items": [transfer_view(t) for t in query_index("Transfers", index, key, hid)]})

        # POST /hospitals/{hospitalId}/updates
        if not is_allowed(user, "updateCapacity", "Hospital", hid, a):
            return resp(403, {"error": "forbidden"})
        data = check_shift_update(body(event))
        if get("Hospitals", {"districtId": a["districtId"], "hospitalId": hid}) is None:
            return resp(404, {"error": "hospital not found"})
        now = now_iso()
        snap = {"hospitalId": hid, "beds": data["beds"], "icu": data["icu"], "oxygen": data["oxygen"], "lastShiftUpdate": now}
        snap |= {k: data[k] for k in LOGISTICS if k in data}
        transact_put([
            ("HospitalUpdates", {"hospitalId": hid, "ts": f"ts#{now}#full", "shift": data["shift"], "values": data,
                                 "userId": user["sub"]}),
            ("HospitalSnapshot", snap | {"sk": "latest", "updatedBy": user["sub"]}),
        ])
        return resp(200, snap)
    except ValueError as e:
        return resp(400, {"error": str(e)})
