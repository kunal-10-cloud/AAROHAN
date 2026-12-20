"""Households: POST /households, GET /households/me, PATCH /households/{id}, member add/edit/delete,
GET /households/{id}/care-access and a member's medical records (all owner only)."""
import json
import uuid
from datetime import datetime
from pathlib import Path

from aarohan_core.adapters.dynamo import delete, get, plain, put, query, scan, table
from aarohan_core.adapters.storage import remove, save
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.care_access import care_access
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
from aarohan_core.llm import get_llm
from aarohan_core.records import TooLarge, check_record, extract, record_view

HQ = {d["districtId"]: (d["lat"], d["lon"])
      for d in json.loads((Path(__file__).parent / "districts.json").read_text())["districts"]}


def _household(hid: str) -> dict | None:
    return household_view(plain(query("Households", "householdId", hid)))  # plain: lat/lon come back as Decimal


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
        mid = p["memberId"]
        records = [i for i in query("Households", "householdId", hid) if i["sk"].startswith(f"record#{mid}#")]
        if route == "GET /households/{householdId}/members/{memberId}/records":
            return resp(200, {"items": [record_view(r) for r in records]})
        if route == "POST /households/{householdId}/members/{memberId}/records":
            data = body(event)
            raw = check_record(data)
            rid = "rec_" + uuid.uuid4().hex[:8]
            save(f"{hid}/{mid}/{rid}", raw, data["contentType"])
            status, suggestions = extract(get_llm(), raw, data["contentType"])
            # suggestions are only stored for review; the member changes when the family PATCHes it
            item = {"householdId": hid, "sk": f"record#{mid}#{rid}", "fileName": data["fileName"],
                    "contentType": data["contentType"], "uploadedAt": now_iso(), "status": status,
                    "suggestions": suggestions}
            put("Households", item)
            return resp(201, record_view(item))
        if route == "DELETE /households/{householdId}/members/{memberId}/records/{recordId}":
            rec = next((r for r in records if r["sk"] == f"record#{mid}#{p['recordId']}"), None)
            if rec is None:
                return resp(404, {"error": "record not found"})
            remove(f"{hid}/{mid}/{p['recordId']}")
            delete("Households", {"householdId": hid, "sk": rec["sk"]})
            return resp(204)
        if route == "DELETE /households/{householdId}/members/{memberId}":
            for r in records:
                remove(f"{hid}/{mid}/{r['sk'].rsplit('#', 1)[1]}")
                delete("Households", {"householdId": hid, "sk": r["sk"]})
            delete("Households", key)
            return resp(204)
        item = existing | check_member(body(event))
        put("Households", item)
        return resp(200, member_view(item, len(records)))
    except TooLarge as e:
        return resp(413, {"error": str(e)})
    except ValueError as e:
        return resp(400, {"error": str(e)})
