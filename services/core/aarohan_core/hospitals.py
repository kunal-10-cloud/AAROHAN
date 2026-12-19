"""Hospital distance ranking, capacity summary and shift-update validation."""
from math import asin, cos, radians, sin, sqrt

from aarohan_core.validate import HOSPITAL, count, enum, only

SHIFTS = {"morning", "evening", "night"}
OXYGEN = {"ok", "low", "critical"}
PUBLIC_FIELDS = ("hospitalId", "districtId", "name", "type", "address", "lat", "lon", "phone",
                 "emergencyPhone", "isDemoData")


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    p1, p2 = radians(lat1), radians(lat2)
    a = sin((p2 - p1) / 2) ** 2 + cos(p1) * cos(p2) * sin(radians(lon2 - lon1) / 2) ** 2
    return 2 * 6371.0 * asin(sqrt(a))


def attrs(hospital_id: str) -> dict:
    """Cedar resource attributes, derived from the id (UP-KNP-H01 -> district UP-KNP, state UP)."""
    if not HOSPITAL.match(hospital_id):
        raise ValueError("bad hospitalId")
    return {"hospitalId": hospital_id, "districtId": hospital_id[:6], "stateId": hospital_id[:2]}


def capacity(snapshot: dict | None) -> dict | None:
    if not snapshot:
        return None
    return {"bedsFree": sum(b["free"] for b in snapshot["beds"].values()), "icuFree": snapshot["icu"]["free"],
            "oxygenStatus": snapshot["oxygen"]["status"], "lastShiftUpdate": snapshot["lastShiftUpdate"]}


def public(hospital: dict, snapshot: dict | None, origin: tuple[float, float] | None = None) -> dict:
    out = {k: hospital[k] for k in PUBLIC_FIELDS if k in hospital}
    # shortcut: seed has no emergencyPhone/isDemoData on every row; default to 108 / False until the CSV carries them.
    out.setdefault("emergencyPhone", "108")
    out.setdefault("isDemoData", False)
    if origin:
        out["distanceKm"] = round(haversine_km(origin[0], origin[1], hospital["lat"], hospital["lon"]), 1)
    return out | {"capacity": capacity(snapshot)}


def nearest(hospitals: list[dict], snapshots: dict[str, dict], lat: float, lon: float, limit: int = 10) -> list[dict]:
    """Public hospital views sorted by distance from (lat, lon)."""
    rows = [public(h, snapshots.get(h["hospitalId"]), (lat, lon)) for h in hospitals]
    return sorted(rows, key=lambda r: r["distanceKm"])[:limit]


def check_shift_update(data: dict) -> dict:
    only(data, {"shift", "beds", "icu", "oxygen"}, {"shift", "beds", "icu", "oxygen"})
    enum(data["shift"], "shift", SHIFTS)
    if not isinstance(data["beds"], dict):
        raise ValueError("beds must be an object keyed by category")
    for cat, b in data["beds"].items():
        if not isinstance(b, dict):
            raise ValueError(f"beds.{cat} must be an object")
        only(b, {"occupied", "free", "reserved"}, {"occupied", "free"})
        for k, v in b.items():
            count(v, f"beds.{cat}.{k}")
    icu, o2 = data["icu"], data["oxygen"]
    if not isinstance(icu, dict) or not isinstance(o2, dict):
        raise ValueError("icu and oxygen must be objects")
    only(icu, {"free", "ventilatorsFree"}, {"free", "ventilatorsFree"})
    for k, v in icu.items():
        count(v, f"icu.{k}")
    o2_keys = {"status", "cylindersFull", "cylindersEmpty", "concentrators"}
    only(o2, o2_keys, o2_keys)
    enum(o2["status"], "oxygen.status", OXYGEN)
    for k in o2_keys - {"status"}:
        count(o2[k], f"oxygen.{k}")
    return data
