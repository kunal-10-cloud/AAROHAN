"""SOS: input validation, geohash, routing to a hospital, escalation, rate limit and status transitions."""
from datetime import datetime, timedelta

from aarohan_core.hospitals import capacity, haversine_km
from aarohan_core.validate import HOSPITAL, number, only, string

FIELDS = ("sosId", "householdId", "memberId", "ageBand", "type", "geohash6", "lat", "lon",
          "routedHospitalId", "routedHospitalName", "status", "note", "createdAt", "history")
STALE_AFTER = timedelta(hours=8)  # older than one shift is stale (Phase 11 P11-FR12)
REROUTE_AFTER = timedelta(minutes=5)  # not acknowledged in 5 min -> next hospital (Phase 11 P11-FR15, Q-19)
RATE_LIMIT = 3  # SOS per household per hour (Phase 3 P3-FR27)
_B32 = "0123456789bcdefghjkmnpqrstuvwxyz"


class Conflict(Exception):
    pass


def check_input(data: dict) -> dict:
    keys = {"memberId", "type", "lat", "lon", "preciseLocation"}
    only(data, keys | {"hospitalId"}, keys)
    if "hospitalId" in data and not (isinstance(data["hospitalId"], str) and HOSPITAL.match(data["hospitalId"])):
        raise ValueError("bad hospitalId")
    string(data["memberId"], "memberId", 64, 1)
    string(data["type"], "type", 30, 1)
    number(data["lat"], "lat")
    number(data["lon"], "lon")
    if not (-90 <= data["lat"] <= 90 and -180 <= data["lon"] <= 180):
        raise ValueError("lat/lon out of range")
    if not isinstance(data["preciseLocation"], bool):
        raise ValueError("preciseLocation must be a boolean")
    return data


def geohash(lat: float, lon: float, precision: int = 6) -> str:
    lat_r, lon_r, out, bits, ch, even = [-90.0, 90.0], [-180.0, 180.0], "", 0, 0, True
    while len(out) < precision:
        rng, v = (lon_r, lon) if even else (lat_r, lat)
        mid = (rng[0] + rng[1]) / 2
        ch = ch * 2 + (v >= mid)
        rng[0 if v >= mid else 1] = mid
        even, bits = not even, bits + 1
        if bits == 5:
            out, bits, ch = out + _B32[ch], 0, 0
    return out


def geohash_center(gh: str) -> tuple[float, float]:
    lat_r, lon_r, even = [-90.0, 90.0], [-180.0, 180.0], True
    for c in gh:
        n = _B32.index(c)
        for bit in (16, 8, 4, 2, 1):
            rng = lon_r if even else lat_r
            rng[0 if n & bit else 1] = (rng[0] + rng[1]) / 2
            even = not even
    return (lat_r[0] + lat_r[1]) / 2, (lon_r[0] + lon_r[1]) / 2


def _fresh(snapshot: dict | None, now: datetime) -> bool:
    return bool(snapshot) and now - datetime.fromisoformat(snapshot["lastShiftUpdate"]) <= STALE_AFTER


def _has_ed(hospital: dict) -> bool:
    # shortcut: no seed row carries departments yet, so this only reorders once data has them.
    return "emergency" in (hospital.get("departments") or [])


def route(hospitals: list[dict], snapshots: dict[str, dict], lat: float, lon: float,
          now: datetime | None = None, exclude: frozenset | set = frozenset(), preferred: str | None = None) -> dict | None:
    """Best hospital not in `exclude`: fresh data first, then emergency department, then free beds, then nearest.
    Stale hospitals are ranked last rather than dropped, so an SOS is never left unrouted when all data is old."""
    now = now or datetime.now().astimezone()

    def rank(h):
        snap = snapshots.get(h["hospitalId"])
        return (not _fresh(snap, now), not _has_ed(h), (capacity(snap) or {}).get("bedsFree", 0) <= 0,
                haversine_km(lat, lon, h["lat"], h["lon"]))
    ranked = sorted((h for h in hospitals if h["hospitalId"] not in exclude), key=rank)
    # the family's chosen hospital, only while its data is fresh and it has beds; otherwise the best one
    pick = next((h for h in ranked if h["hospitalId"] == preferred), None)
    if pick and _fresh(snapshots.get(preferred), now) and (capacity(snapshots.get(preferred)) or {}).get("bedsFree", 0) > 0:
        return pick
    return ranked[0] if ranked else None


def tried(sos: dict) -> set[str]:
    return set(sos.get("triedHospitalIds") or []) | ({sos["routedHospitalId"]} if sos.get("routedHospitalId") else set())


def due_for_escalation(sos: dict, now: datetime) -> bool:
    """Routed or escalated, and the latest routing is older than REROUTE_AFTER."""
    if sos.get("status") not in ("routed", "escalated"):
        return False
    last = next(h["ts"] for h in reversed(sos["history"]) if h["status"] in ("routed", "escalated"))
    return now - datetime.fromisoformat(last) >= REROUTE_AFTER


def escalate(sos: dict, hospital: dict | None, now: str) -> dict | None:
    """Re-route to `hospital` (the next best). None if there is no other hospital left to try."""
    if hospital is None:
        return None
    entry = {"status": "escalated", "ts": now, "by": "sos_escalator"}
    return sos | {"status": "escalated", "routedHospitalId": hospital["hospitalId"],
                  "routedHospitalName": hospital["name"], "triedHospitalIds": sorted(tried(sos)),
                  "history": sos["history"] + [entry]}


def rate_key(household_id: str, now: datetime) -> dict:
    """Households counter item for one clock hour (fixed window)."""
    return {"householdId": household_id, "sk": "sosrate#" + now.strftime("%Y%m%d%H")}


def new_sos(sos_id: str, household_id: str, member: dict, data: dict, hospital: dict | None, now: str) -> dict:
    sos = {"sosId": sos_id, "householdId": household_id, "memberId": data["memberId"], "ageBand": member["ageBand"],
           "type": data["type"], "geohash6": geohash(data["lat"], data["lon"]), "routedHospitalId": None,
           "routedHospitalName": None, "status": "sent", "note": None, "createdAt": now,
           "history": [{"status": "sent", "ts": now}]}
    if data["preciseLocation"]:
        sos |= {"lat": round(data["lat"], 4), "lon": round(data["lon"], 4)}
    if hospital:
        sos |= {"routedHospitalId": hospital["hospitalId"], "routedHospitalName": hospital["name"], "status": "routed"}
        sos["history"].append({"status": "routed", "ts": now, "by": "sos_router"})
    return sos


def ack(sos: dict, by: str, note: str | None, now: str) -> dict:
    """Acknowledge a routed/escalated SOS. Already acknowledged -> unchanged (idempotent). Other states -> Conflict."""
    if sos["status"] == "acknowledged":
        return sos
    if sos["status"] not in ("routed", "escalated"):
        raise Conflict(f"cannot acknowledge an SOS that is {sos['status']}")
    entry = {"status": "acknowledged", "ts": now, "by": by} | ({"note": note} if note else {})
    return sos | {"status": "acknowledged", "note": note, "history": sos["history"] + [entry]}


def view(item: dict) -> dict:
    """Stored item -> API shape (drops internal fields, fills nullable ones)."""
    out = {k: item[k] for k in FIELDS if k in item}
    return {"routedHospitalId": None, "routedHospitalName": None, "note": None} | out
