"""Households: POST /households, GET /households/me, PATCH /households/{id}, member add/edit/delete (owner only)."""
import uuid

from aarohan_core.adapters.dynamo import delete, get, plain, put, query, table
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.households import (
    MAX_MEMBERS,
    check_household,
    check_member,
    household_view,
    member_view,
)
from aarohan_core.http import body, resp


def _household(hid: str) -> dict | None:
    return household_view(plain(query("Households", "householdId", hid)))  # plain: lat/lon come back as Decimal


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
        if not is_allowed(user, "writeHousehold", "Household", hid, {"ownerId": hh["ownerUserId"]}):
            return resp(403, {"error": "forbidden"})

        if route == "PATCH /households/{householdId}":
            data = check_household(body(event), patch=True)
            meta = get("Households", {"householdId": hid, "sk": "meta"})
            put("Households", meta | data)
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
            delete("Households", key)
            return resp(204)
        item = existing | check_member(body(event))
        put("Households", item)
        return resp(200, member_view(item))
    except ValueError as e:
        return resp(400, {"error": str(e)})
