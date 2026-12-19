"""Hospital distance ranking, capacity summary and shift-update validation."""
from datetime import datetime
from math import asin, cos, radians, sin, sqrt

from aarohan_core.validate import AGE_BANDS, HOSPITAL, count, enum, only, string

SHIFTS = {"morning", "evening", "night"}
OXYGEN = {"ok", "low", "critical"}
BLOOD_GROUPS = {"A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"}
SUPPLIES = {"nebulisers", "inhalers", "fluVaccines", "antivirals", "blankets", "warmers"}
LOGISTICS = ("staffOnDuty", "blood", "supplies")  # optional shift-update sections (P11 logistics, D-18/D-19)
AMB_TYPES = {"BLS", "ALS", "PTV"}
AMB_STATUS = {"available", "onTrip", "out"}
NEEDS = {"icu", "oxygen", "general"}
URGENCY = {"critical", "urgent", "routine"}
TRANSFER_MOVES = {"requested": {"accepted", "rejected", "cancelled"}, "accepted": {"in_transit", "cancelled"},
                  "in_transit": {"arrived"}}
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
            "oxygenStatus": snapshot["oxygen"]["status"], "lastShiftUpdate": snapshot["lastShiftUpdate"]} | (
        {"paedsFree": snapshot["beds"]["paeds"]["free"]} if "paeds" in snapshot["beds"] else {})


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
    only(data, {"shift", "beds", "icu", "oxygen", *LOGISTICS}, {"shift", "beds", "icu", "oxygen"})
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
    only(icu, {"free", "ventilatorsFree", "reserved"}, {"free", "ventilatorsFree"})
    for k, v in icu.items():
        count(v, f"icu.{k}")
    o2_keys = {"status", "cylindersFull", "cylindersEmpty", "concentrators"}
    only(o2, o2_keys, o2_keys)
    enum(o2["status"], "oxygen.status", OXYGEN)
    for k in o2_keys - {"status"}:
        count(o2[k], f"oxygen.{k}")
    for dept, s in data.get("staffOnDuty", {}).items():
        if not isinstance(s, dict):
            raise ValueError(f"staffOnDuty.{dept} must be an object")
        only(s, {"doctors", "nurses"}, {"doctors", "nurses"})
        for k, v in s.items():
            count(v, f"staffOnDuty.{dept}.{k}")
    for section, keys in (("blood", BLOOD_GROUPS), ("supplies", SUPPLIES)):
        only(data.get(section, {}), keys)
        for k, v in data.get(section, {}).items():
            count(v, f"{section}.{k}")
    return data


def check_ambulance(data: dict) -> dict:
    only(data, {"regNo", "type", "status"}, {"regNo", "type", "status"})
    string(data["regNo"], "regNo", 20, 1)
    enum(data["type"], "type", AMB_TYPES)
    enum(data["status"], "status", AMB_STATUS)
    return data


# ---- transfers (P11-FR17..22) ----

def check_transfer(data: dict) -> dict:
    only(data, {"toHospitalId", "ageBand", "need", "urgency", "note", "sosId"},
         {"toHospitalId", "ageBand", "need", "urgency"})
    attrs(data["toHospitalId"])
    enum(data["ageBand"], "ageBand", AGE_BANDS)
    enum(data["need"], "need", NEEDS)
    enum(data["urgency"], "urgency", URGENCY)
    for k in ("note", "sosId"):
        if k in data:
            string(data[k], k, 200)
    return data


def _need_counts(snap: dict, need: str) -> tuple[int, int]:
    """(free, total) for a need. ICU has no total in the snapshot, so total = free + reserved."""
    if need == "icu":
        return snap["icu"]["free"], snap["icu"]["free"] + snap["icu"].get("reserved", 0)
    b = snap["beds"].get("general") or {"occupied": 0, "free": 0}
    if need == "oxygen" and snap["oxygen"]["status"] == "critical":
        return 0, 1
    return b["free"], b["occupied"] + b["free"] + b.get("reserved", 0)


def _freshness(updated: str, now: datetime) -> float:
    hours = (now - datetime.fromisoformat(updated)).total_seconds() / 3600
    return 1.0 if hours <= 8 else 0.5 if hours <= 16 else 0.2  # this shift / last shift / older


def candidates(origin: dict, hospitals: list[dict], snapshots: dict[str, dict], need: str, now: datetime) -> list[dict]:
    """TECH_SPEC score = matchesNeed × free/total × freshness × 1/(1 + km/20); top 5 within 100 km."""
    out = []
    for h in hospitals:
        snap = snapshots.get(h["hospitalId"])
        if h["hospitalId"] == origin["hospitalId"] or not snap:
            continue
        km = haversine_km(origin["lat"], origin["lon"], h["lat"], h["lon"])
        free, total = _need_counts(snap, need)
        if km > 100 or free <= 0:
            continue
        score = free / max(total, 1) * _freshness(snap["lastShiftUpdate"], now) / (1 + km / 20)
        out.append({"hospitalId": h["hospitalId"], "name": h["name"], "distanceKm": round(km, 1), "freeOfNeed": free,
                    "lastShiftUpdate": snap["lastShiftUpdate"], "score": round(score, 4)})
    return sorted(out, key=lambda c: -c["score"])[:5]


def reserve(snap: dict, need: str, delta: int, arrived: bool = False) -> dict:
    """Move one bed of the need between free and reserved (delta=+1 reserve, -1 release); arrived keeps it taken."""
    snap = {**snap, "icu": dict(snap["icu"]), "beds": {k: dict(v) for k, v in snap["beds"].items()}}
    row = snap["icu"] if need == "icu" else snap["beds"].setdefault("general", {"occupied": 0, "free": 0})
    if delta > 0 and row["free"] < 1:
        raise ValueError("no free bed of that need")
    row["reserved"] = max(0, row.get("reserved", 0) + delta)
    if arrived and need != "icu":
        row["occupied"] += 1
    elif not arrived:
        row["free"] = max(0, row["free"] - delta)
    return snap
