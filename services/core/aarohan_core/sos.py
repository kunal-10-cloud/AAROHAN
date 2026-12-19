"""SOS: input validation, geohash, routing to a hospital, and status transitions."""
from aarohan_core.hospitals import capacity, haversine_km
from aarohan_core.validate import number, only, string

FIELDS = ("sosId", "householdId", "memberId", "ageBand", "type", "geohash6", "lat", "lon",
          "routedHospitalId", "routedHospitalName", "status", "note", "createdAt", "history")
_B32 = "0123456789bcdefghjkmnpqrstuvwxyz"


class Conflict(Exception):
    pass


def check_input(data: dict) -> dict:
    keys = {"memberId", "type", "lat", "lon", "preciseLocation"}
    only(data, keys, keys)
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


def route(hospitals: list[dict], snapshots: dict[str, dict], lat: float, lon: float) -> dict | None:
    """Nearest hospital with free beds; if none has any, the nearest at all. None if there are no hospitals."""
    # shortcut: ignores emergency department and data freshness (Phase 11 spec); add once Hospitals carries departments[].
    ranked = sorted(hospitals, key=lambda h: haversine_km(lat, lon, h["lat"], h["lon"]))
    with_beds = [h for h in ranked if (capacity(snapshots.get(h["hospitalId"])) or {}).get("bedsFree", 0) > 0]
    return (with_beds or ranked or [None])[0]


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
