"""Catchment demand (pure): registered household members near a hospital, by vulnerability group and current risk
level, plus a bounded weight that nudges the surge forecast toward hospitals with more vulnerable people nearby.

Privacy: only aggregates leave this module (see public_counts); any count below MIN_COUNT is shown as "<5".
"""
from collections import defaultdict

from aarohan_core.hospitals import haversine_km
from aarohan_core.households import household_view
from aarohan_core.risk import level, member_timeline

RADIUS_KM = 10.0
MIN_COUNT = 5
WEIGHT_BOUNDS = (0.8, 1.2)
# Age bands are 0-4 / 5-17, so "children" is 0-17: the stored bands cannot split at 12.
GROUPS = {
    "elderly": lambda m: m.get("ageBand") in ("60-74", "75+"),
    "children": lambda m: m.get("ageBand") in ("0-4", "5-17"),
    "asthmaCopd": lambda m: bool({"asthma", "copd"} & set(m.get("conditions", []))),
    "cardiacHypertension": lambda m: bool({"cardiac", "hypertension"} & set(m.get("conditions", []))),
    "pregnant": lambda m: "pregnant" in m.get("conditions", []),
}


def households(items: list[dict]) -> list[dict]:
    """Flat Households table items (meta + member rows) -> household views."""
    by_id = defaultdict(list)
    for i in items:
        by_id[i["householdId"]].append(i)
    return [h for h in map(household_view, by_id.values()) if h]


def members_near(hospital: dict, hhs: list[dict], radius_km: float = RADIUS_KM) -> list[tuple[dict, str]]:
    """(member, heating) for every member of a household located within radius_km. Households without lat/lon are
    left out: their district alone is too coarse to place them."""
    return [(m, h.get("heating", "none")) for h in hhs if "lat" in h
            and haversine_km(hospital["lat"], hospital["lon"], h["lat"], h["lon"]) <= radius_km for m in h["members"]]


def is_vulnerable(member: dict) -> bool:
    return any(f(member) for f in GROUPS.values())


def counts(near: list[tuple[dict, str]], readings: list[dict], terrain: str) -> dict:
    """Raw counts per group and in total: members, high now, danger now, danger at any hour of the readings given."""
    zero = {"members": 0, "highNow": 0, "dangerNow": 0, "dangerTonight": 0}
    out = {g: dict(zero) for g in [*GROUPS, "total"]}
    for m, heating in near:
        tl = member_timeline(m, readings, terrain, heating) if readings else []
        now = tl[0]["level"] if tl else "safe"
        peak = level(max(p["score"] for p in tl)) if tl else "safe"
        hit = {"members": 1, "highNow": now == "high", "dangerNow": now == "danger", "dangerTonight": peak == "danger"}
        for g in [g for g, f in GROUPS.items() if f(m)] + ["total"]:
            for k, v in hit.items():
                out[g][k] += v
    return out


def public_counts(raw: dict) -> dict:
    """Suppress small numbers so no household can be singled out."""
    return {g: {k: v if v >= MIN_COUNT else "<5" for k, v in c.items()} for g, c in raw.items()}


def weights(hospitals: list[dict], hhs: list[dict], radius_km: float = RADIUS_KM) -> dict[str, float]:
    """{hospitalId: w}: vulnerable members near the hospital / district-hospital average, clamped to WEIGHT_BOUNDS.
    1.0 everywhere when nobody is registered. Estimated: registered users are a sample, not the population."""
    v = {h["hospitalId"]: sum(is_vulnerable(m) for m, _ in members_near(h, hhs, radius_km)) for h in hospitals}
    mean = sum(v.values()) / len(v) if v else 0
    lo, hi = WEIGHT_BOUNDS
    return {h: round(min(hi, max(lo, n / mean)), 2) if mean else 1.0 for h, n in v.items()}
