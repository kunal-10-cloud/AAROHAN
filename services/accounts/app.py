"""POST /accounts/signup, GET /me, GET /accounts/pending, GET /accounts/decided, POST /accounts/{userId}/approve|reject."""
import json
from datetime import datetime, timedelta
from pathlib import Path

from aarohan_core.accounts import check_signup, new_user, view
from aarohan_core.adapters.dynamo import get, put, query, scan
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.http import body, now_iso, resp
from aarohan_core.ingest import IST

DISTRICTS = {d["districtId"] for d in json.loads((Path(__file__).parent / "districts.json").read_text())["districts"]}


def _can_decide(user: dict, target: dict) -> bool:
    return is_allowed(user, "approveAccount", "Account", target["userId"],
                      {"role": target.get("role", ""), "scopeId": target.get("scopeId", "")})


def decided_within(users: list[dict], viewer: dict, hours: int, now: datetime) -> list[dict]:
    """Decisions (approved/rejected) made in the last `hours` that the viewer may decide, newest first."""
    since = now - timedelta(hours=hours)
    out = [u for u in users if u.get("status") in ("approved", "rejected") and u.get("decidedAt")
           and datetime.fromisoformat(u["decidedAt"]) >= since and _can_decide(viewer, u)]
    return sorted(out, key=lambda u: datetime.fromisoformat(u["decidedAt"]), reverse=True)


def create_hospital(new: dict, admin_id: str) -> str | None:
    """Gives the new hospital the first free id in its district (H01-H99); the conditional put settles a race."""
    used = {h["hospitalId"] for h in query("Hospitals", "districtId", new["districtId"])}
    for n in range(1, 100):
        hid = f"{new['districtId']}-H{n:02d}"
        row = {"districtId": new["districtId"], "hospitalId": hid, "name": new["name"], "lat": new["lat"],
               "lon": new["lon"], "type": "hospital", "adminUserId": admin_id, "isDemoData": False}
        if hid not in used and put("Hospitals", row, if_absent="hospitalId"):
            return hid
    return None


def handler(event, context):
    try:
        user = identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    r = event.get("routeKey", "")
    try:
        if r == "POST /accounts/signup":
            data = check_signup(body(event))
            if data.get("newHospital") and data["newHospital"]["districtId"] not in DISTRICTS:
                return resp(400, {"error": "unknown district"})
            hid = data["scopeId"] if data["role"] in ("hospital_staff", "hospital_admin") else ""
            if hid and get("Hospitals", {"districtId": hid[:6], "hospitalId": hid}) is None:
                return resp(400, {"error": f"hospital {hid} not found"})
            existing = get("Users", {"userId": user["sub"]}) or {}
            if existing.get("role"):
                return resp(409, {"error": "you have already signed up"})
            item = existing | new_user(user["sub"], data, now_iso())  # keeps householdId if one was made first
            put("Users", item)
            return resp(201, view(item))

        if r == "GET /me":
            item = get("Users", {"userId": user["sub"]})
            if not item or not item.get("role"):
                return resp(404, {"error": "not signed up yet"})
            return resp(200, view(item))

        if r == "GET /accounts/pending":
            # shortcut: full scan of Users; add a status GSI when there are thousands of users.
            items = [u for u in scan("Users") if u.get("status") == "pending" and _can_decide(user, u)]
            return resp(200, {"items": [view(u) for u in sorted(items, key=lambda u: u.get("createdAt", ""))]})

        if r == "GET /accounts/decided":
            raw = (event.get("queryStringParameters") or {}).get("hours", "72")
            if not raw.isdigit() or not 1 <= int(raw) <= 720:
                return resp(400, {"error": "hours is a whole number from 1 to 720"})
            # shortcut: full scan of Users, as for /pending; decisions live on the Users item, which has no TTL.
            items = decided_within(scan("Users"), user, int(raw), datetime.now(IST))
            return resp(200, {"items": [view(u) for u in items]})

        # POST /accounts/{userId}/approve | /reject
        target = get("Users", {"userId": (event.get("pathParameters") or {}).get("userId", "")})
        if not target or not target.get("role"):
            return resp(404, {"error": "account not found"})
        if not _can_decide(user, target):
            return resp(403, {"error": "forbidden"})
        if target.get("status") != "pending":
            return resp(409, {"error": f"account is already {target.get('status')}"})
        data = body(event) if event.get("body") else {}
        reason = data.get("reason")
        if set(data) - {"reason"} or (reason is not None and (not isinstance(reason, str) or len(reason) > 500)):
            return resp(400, {"error": "body is {reason?: string of at most 500 chars}"})
        # shortcut: decision kept on the Users item (decidedBy/decidedAt/reason); no separate AuditLog table yet.
        target |= {"status": "approved" if r.endswith("/approve") else "rejected",
                   "decidedBy": user["sub"], "decidedAt": now_iso(), "reason": reason}
        # Only the request that moves the account out of "pending" decides (double clicks, two admins at once).
        if not put("Users", {k: v for k, v in target.items() if v is not None}, only_if=("status", "pending")):
            return resp(409, {"error": "account was already decided"})
        if target["status"] == "approved" and target.get("newHospital"):
            hid = create_hospital(target.pop("newHospital"), target["userId"])
            if hid is None:
                put("Users", target | {"status": "pending", "decidedBy": None, "decidedAt": None})  # undo: retry later
                return resp(409, {"error": "this district has no free hospital id left"})
            target["scopeId"] = hid
            put("Users", {k: v for k, v in target.items() if v is not None})
        return resp(200, view(target))
    except ValueError as e:
        return resp(400, {"error": str(e)})
