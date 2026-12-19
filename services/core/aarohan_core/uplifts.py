"""Phase 5 surge forecast (pure): district baseline x weather/AQI uplifts with lags, split to hospitals by beds,
capacity ratio and the alert rule. Inputs and their sources are in surge_params.json.

expected(d,t,c) = baseline(d,c) x product over drivers i of (1 + uplift(i,c) x activation(i, d, t - lag(i,c)))
"""
import json
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path

from aarohan_core.risk import hazards

PARAMS = json.loads((Path(__file__).parent / "surge_params.json").read_text())
CATEGORIES = ("resp", "cardiac", "paeds")
BED_CATEGORY = {"resp": "general", "cardiac": "general", "paeds": "paeds"}  # snapshot has no ICU occupancy
DRIVERS = ("air", "cold", "infection")
THRESHOLD = 0.85
REALERT_STEP = 0.05
STALE_HOURS = 8  # one shift


def daily_activation(readings: list[dict], terrain: str) -> dict[str, dict[str, float]]:
    """{"YYYY-MM-DD": {driver: 0..1}}: the Phase 2 hazard curves averaged over each day's hourly readings."""
    by_day = defaultdict(list)
    for r in readings:
        by_day[r["ts"][:10]].append(hazards(r, terrain, "none"))
    return {d: {k: sum(h[k] for h in hs) / len(hs) / 100 for k in DRIVERS} for d, hs in by_day.items()}


def activation_on(acts: dict[str, dict[str, float]], day: date) -> dict[str, float]:
    """That day's activation; beyond the readings (72 h) the last known day persists. Assumption, see method."""
    key = day.isoformat()
    earlier = [k for k in acts if k <= key]
    if earlier:
        return acts[max(earlier)]
    return acts[min(acts)] if acts else dict.fromkeys(DRIVERS, 0.0)


def district_forecast(acts: dict[str, dict[str, float]], start: date, days: int = 7) -> list[dict]:
    """One point per day and category: baseline, expected (midpoint uplift), low, high and the top 2 drivers."""
    out = []
    for i in range(days):
        t = start + timedelta(days=i)
        for c in CATEGORIES:
            base = PARAMS["baseline"]["perDistrictPerDay"][c]
            mid = lo = hi = 1.0
            contrib = []
            for u in PARAMS["uplifts"]:
                if u["category"] != c:
                    continue
                a = activation_on(acts, t - timedelta(days=u["lagDays"]))[u["driver"]]
                mid *= 1 + (u["low"] + u["high"]) / 2 * a
                lo *= 1 + u["low"] * a
                hi *= 1 + u["high"] * a
                if a > 0:
                    contrib.append(((u["low"] + u["high"]) / 2 * a, u["label"]))
            out.append({"date": t.isoformat(), "category": c, "baseline": base, "expected": round(base * mid, 1),
                        "low": round(base * lo, 1), "high": round(base * hi, 1),
                        "drivers": [label for _, label in sorted(contrib, reverse=True)[:2]]})
    return out


def beds(snapshot: dict | None, category: str) -> tuple[int, int]:
    """(occupied, total) of the bed category serving a forecast category."""
    b = ((snapshot or {}).get("beds") or {}).get(BED_CATEGORY[category])
    return (b["occupied"], b["occupied"] + b["free"]) if b else (0, 0)


def shares(snapshots: dict[str, dict | None]) -> dict[str, dict[str, float]]:
    """{hospitalId: {category: share}}: each hospital's part of the district's relevant beds (sums to 1 per category)."""
    out = {h: {} for h in snapshots}
    for c in CATEGORIES:
        total = sum(beds(s, c)[1] for s in snapshots.values())
        for h, s in snapshots.items():
            out[h][c] = beds(s, c)[1] / total if total else 0.0
    return out


def capacity_ratio(occupied: int, expected: float, baseline: float, total: int) -> float | None:
    """(occupied now + expected extra over normal) / total beds. Extra daily admissions are counted as extra occupied
    beds for that day (assumption: no length-of-stay model)."""
    return round((occupied + expected - baseline) / total, 3) if total else None


def is_stale(snapshot: dict | None, now: datetime) -> bool:
    if not snapshot or not snapshot.get("lastShiftUpdate"):
        return True
    return now - datetime.fromisoformat(snapshot["lastShiftUpdate"]) > timedelta(hours=STALE_HOURS)


def hospital_forecast(district_points: list[dict], snapshot: dict | None, share: dict[str, float],
                      now: datetime) -> list[dict]:
    """District points scaled to one hospital, with capacity ratio and the low-confidence flag."""
    low_conf = is_stale(snapshot, now)
    out = []
    for p in district_points:
        k = share.get(p["category"], 0.0)
        occ, total = beds(snapshot, p["category"])
        hp = p | {k2: round(p[k2] * k, 2) for k2 in ("baseline", "expected", "low", "high")}
        out.append(hp | {"capacityRatio": capacity_ratio(occ, hp["expected"], hp["baseline"], total),
                         "lowConfidence": low_conf})
    return out


def should_alert(ratio: float | None, alerted_ratio: float | None) -> bool:
    """At or over THRESHOLD; again for the same hospital/day/category only after a rise of REALERT_STEP or more."""
    if ratio is None or ratio < THRESHOLD:
        return False
    return alerted_ratio is None or ratio >= alerted_ratio + REALERT_STEP - 1e-9

