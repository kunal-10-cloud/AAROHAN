"""Care access: for each household member's needs, is the nearest suitable hospital fine for the next 3 days?"""
from datetime import date, datetime, timedelta

from aarohan_core.uplifts import THRESHOLD, is_stale

FILLING = 0.70
DAYS = 3
NEED_CATEGORY = {"icu": "cardiac", "paeds": "paeds", "oxygen": "resp"}  # need -> surge forecast category


def needs(member: dict) -> set[str]:
    c = set(member.get("conditions", []))
    out = {"oxygen"} if c & {"asthma", "copd"} else set()
    if c & {"cardiac", "copd"}:
        out.add("icu")
    if member.get("ageBand") in ("0-4", "5-17"):
        out.add("paeds")
    return out


def suitable(snap: dict | None, need: str) -> bool:
    """Structural fit from the latest snapshot; no snapshot means we cannot tell, so not suitable."""
    if not snap:
        return False
    if need == "icu":
        return "icu" in snap
    if need == "paeds":
        return "paeds" in snap.get("beds", {})
    return True  # every snapshot reports oxygen


def peak(points: list[dict], category: str | None, today: date) -> dict | None:
    """Highest capacityRatio over today..today+2, for one category (or all when None)."""
    last = (today + timedelta(days=DAYS - 1)).isoformat()
    rows = [p for p in points if p.get("capacityRatio") is not None and today.isoformat() <= p["date"] <= last
            and (category is None or p["category"] == category)]
    return max(rows, key=lambda p: p["capacityRatio"], default=None)


def status(snap: dict | None, points: list[dict], now: datetime) -> str:
    if is_stale(snap, now):
        return "stale"
    p = peak(points, None, now.date())
    r = p["capacityRatio"] if p else 0
    return "nearFull" if r >= THRESHOLD else "filling" if r >= FILLING else "ok"


def problem(snap: dict | None, points: list[dict], need: str, now: datetime) -> dict | None:
    if is_stale(snap, now):
        return {"reason": "stale"}
    if need == "oxygen" and snap["oxygen"]["status"] != "ok":
        return {"reason": "oxygenLow"}
    p = peak(points, NEED_CATEGORY[need], now.date())
    if p and p["capacityRatio"] >= THRESHOLD:
        return {"reason": "forecastFull", "peakRatio": p["capacityRatio"], "peakDate": p["date"]}
    return None


def care_access(members: list[dict], ranked: list[dict], snaps: dict[str, dict], forecasts: dict[str, list[dict]],
                now: datetime) -> dict:
    """ranked: public hospital rows sorted by distance. Returns hospitals with status and one warning per need."""
    hospitals = [h | {"status": status(snaps.get(h["hospitalId"]), forecasts.get(h["hospitalId"], []), now)}
                 for h in ranked]
    by_need: dict[str, list[str]] = {}
    for m in members:
        for n in needs(m):
            by_need.setdefault(n, []).append(m["memberId"])
    warnings = []
    for need in sorted(by_need):
        fits = [h for h in ranked if suitable(snaps.get(h["hospitalId"]), need)]
        if not fits:
            continue
        hid = fits[0]["hospitalId"]
        issue = problem(snaps.get(hid), forecasts.get(hid, []), need, now)
        if not issue:
            continue
        alt = next((h for h in fits[1:] if not problem(snaps.get(h["hospitalId"]),
                                                       forecasts.get(h["hospitalId"], []), need, now)), None)
        warnings.append({"need": need, "memberIds": by_need[need], "hospitalId": hid, "hospitalName": fits[0]["name"],
                         **issue, "alternative": alt and {k: alt[k] for k in ("hospitalId", "name", "distanceKm")}})
    return {"hospitals": hospitals, "warnings": warnings}
