"""Households: POST /households, GET /households/me, PATCH /households/{id}, member add/edit/delete,
GET /households/{id}/care-access, medical documents per member (owner only)."""
import json
import uuid
from datetime import datetime
from pathlib import Path

from aarohan_core.adapters.dynamo import delete, get, plain, put, query, scan, table
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.care_access import care_access
from aarohan_core.documents import MAX_PER_MEMBER, check_document, document_view
from aarohan_core.hospitals import nearest
from aarohan_core.households import (
    MAX_MEMBERS,
    check_household,
    check_member,
    household_view,
    member_view,
)
from aarohan_core.http import body, now_iso, resp
from aarohan_core.ingest import IST

HQ = {d["districtId"]: (d["lat"], d["lon"])
      for d in json.loads((Path(__file__).parent / "districts.json").read_text())["districts"]}


def _household(hid: str) -> dict | None:
    return household_view(plain(query("Households", "householdId", hid)))  # plain: lat/lon come back as Decimal


def _member_docs(hid: str, mid: str) -> list[dict]:
    return plain(query("Documents", "householdId", hid, sk_between=(f"meta#{mid}#", f"meta#{mid}#~"), sk_name="sk"))


def _drop_document(hid: str, meta: dict) -> None:
    delete("Documents", {"householdId": hid, "sk": meta["sk"]})
    delete("Documents", {"householdId": hid, "sk": "file#" + meta["documentId"]})


def _documents(route: str, hid: str, hh: dict, p: dict, event: dict) -> dict:
    """Metadata items meta#<memberId>#<documentId> are listed without the files; file#<documentId> holds the bytes."""
    if route == "GET /households/{householdId}/documents":
        items = plain(query("Documents", "householdId", hid, sk_between=("meta#", "meta#~"), sk_name="sk"))
        return resp(200, {"items": [document_view(m) for m in sorted(items, key=lambda m: m["uploadedAt"])]})
    if route == "POST /households/{householdId}/documents":
        meta, data = check_document(body(event))
        if not any(m["memberId"] == meta["memberId"] for m in hh["members"]):
            return resp(404, {"error": "member not found"})
        if len(_member_docs(hid, meta["memberId"])) >= MAX_PER_MEMBER:
            return resp(400, {"error": f"at most {MAX_PER_MEMBER} documents per person"})
        doc_id = "d_" + uuid.uuid4().hex[:12]
        meta |= {"documentId": doc_id, "uploadedAt": now_iso()}
        put("Documents", {"householdId": hid, "sk": "file#" + doc_id, "memberId": meta["memberId"], "data": data})
        put("Documents", {"householdId": hid, "sk": f"meta#{meta['memberId']}#{doc_id}"} | meta)
        return resp(201, document_view(meta))
    doc_id = p.get("documentId", "")
    file = get("Documents", {"householdId": hid, "sk": "file#" + doc_id})
    meta = file and plain(get("Documents", {"householdId": hid, "sk": f"meta#{file['memberId']}#{doc_id}"}))
    if not meta:
        return resp(404, {"error": "document not found"})
    if route == "DELETE /households/{householdId}/documents/{documentId}":
        _drop_document(hid, meta)
        return resp(204)
    return resp(200, document_view(meta) | {"data": file["data"]})


def _care_access(hh: dict, q: dict) -> dict:
    lat, lon = (float(q["lat"]), float(q["lon"])) if q.get("lat") and q.get("lon") else HQ[hh["districtId"]]
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("lat/lon out of range")
    snaps = {s["hospitalId"]: s for s in plain(scan("HospitalSnapshot"))}
    ranked = nearest(plain(scan("Hospitals")), snaps, lat, lon, limit=20)
    now = datetime.now(IST)
    forecasts = {h["hospitalId"]: plain(query("SurgeForecast", "scope", f"hospital#{h['hospitalId']}"))
                 for h in ranked}
    return care_access(hh["members"], ranked, snaps, forecasts, now)


def handler(event, context):
    try:
        user = identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    route = event.get("routeKey", "")
    p = event.get("pathParameters") or {}
    try:
        if route == "POST /households":
            data = check_household(body(event))
            if not is_allowed(user, "writeHousehold", "Household", "new", {"ownerId": user["sub"]}):
                return resp(403, {"error": "forbidden"})
            if (get("Users", {"userId": user["sub"]}) or {}).get("householdId"):
                return resp(409, {"error": "you already have a household"})
            hid = "h_" + uuid.uuid4().hex[:12]
            put("Households", {"householdId": hid, "sk": "meta", "ownerUserId": user["sub"]} | data)
            # shortcut: two writes, not a transaction; a crash between them leaves an orphan household (harmless).
            table("Users").update_item(Key={"userId": user["sub"]}, UpdateExpression="SET householdId = :h",
                                       ExpressionAttributeValues={":h": hid})
            return resp(201, _household(hid))

        if route == "GET /households/me":
            hid = (get("Users", {"userId": user["sub"]}) or {}).get("householdId")
            hh = _household(hid) if hid else None
            if hh is None:
                return resp(404, {"error": "no household yet"})
            if not is_allowed(user, "readHousehold", "Household", hid, {"ownerId": hh["ownerUserId"]}):
                return resp(403, {"error": "forbidden"})  # shortcut: linked members (not owner) are refused until Cedar allows them
            return resp(200, hh)

        hid = p["householdId"]
        hh = _household(hid)
        if hh is None:
            return resp(404, {"error": "household not found"})
        if route == "GET /households/{householdId}/care-access":
            if not is_allowed(user, "readHousehold", "Household", hid, {"ownerId": hh["ownerUserId"]}):
                return resp(403, {"error": "forbidden"})
            return resp(200, _care_access(hh, event.get("queryStringParameters") or {}))
        if not is_allowed(user, "writeHousehold", "Household", hid, {"ownerId": hh["ownerUserId"]}):
            return resp(403, {"error": "forbidden"})

        if "/documents" in route:
            return _documents(route, hid, hh, p, event)

        if route == "PATCH /households/{householdId}":
            data = check_household(body(event), patch=True)
            meta = get("Households", {"householdId": hid, "sk": "meta"})
            new = meta | data
            if new["districtId"] != meta["districtId"] and "lat" not in data:
                new.pop("lat", None)  # the old GPS point belongs to the old home
                new.pop("lon", None)
            put("Households", new)
            return resp(200, _household(hid))

        if route == "POST /households/{householdId}/members":
            data = check_member(body(event))
            if len(hh["members"]) >= MAX_MEMBERS:
                return resp(400, {"error": f"a household can have at most {MAX_MEMBERS} members"})
            item = {"householdId": hid, "sk": "member#m_" + uuid.uuid4().hex[:8], "linkedUserId": None} | data
            put("Households", item)
            return resp(201, member_view(item))

        key = {"householdId": hid, "sk": "member#" + p["memberId"]}
        existing = get("Households", key)
        if existing is None:
            return resp(404, {"error": "member not found"})
        if route == "DELETE /households/{householdId}/members/{memberId}":
            for meta in _member_docs(hid, p["memberId"]):
                _drop_document(hid, meta)
            delete("Households", key)
            return resp(204)
        item = existing | check_member(body(event))
        put("Households", item)
        return resp(200, member_view(item))
    except ValueError as e:
        return resp(400, {"error": str(e)})
