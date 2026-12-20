"""Phase 2 personal risk engine (pure). Hazard curves, vulnerability multipliers, combination, levels, actions.

Every number here is from docs/phases/phase-2-risk-engine/TECH_SPEC.md and is a transparent heuristic.
"""
from datetime import datetime

# Anchor points (input, score); linear between, flat outside.
CURVES = {
    "air": [(100, 0), (250, 50), (401, 100)],  # Indian AQI; 50 at the middle of Poor (201-300)
    "cold_plains": [(2, 100), (6, 50), (15, 0)],  # wind chill °C
    "cold_hills": [(-10, 100), (0, 50), (15, 0)],
    "fog": [(50, 100), (200, 50), (1000, 0)],  # visibility m
}
MULTIPLIERS = {  # trait -> (air, cold, fog, co, infection)
    "age:0-4": (1.4, 1.3, 1.0, 1.3, 1.5),
    "age:60-74": (1.2, 1.4, 1.1, 1.2, 1.3),
    "age:75+": (1.3, 1.6, 1.2, 1.3, 1.5),
    "asthma_copd": (1.7, 1.2, 1.0, 1.2, 1.3),
    "cardiac_hypertension": (1.3, 1.6, 1.0, 1.3, 1.1),
    "diabetes": (1.1, 1.2, 1.0, 1.0, 1.2),
    "pregnant": (1.3, 1.1, 1.0, 1.4, 1.2),
}
HAZARDS = ("air", "cold", "fog", "co", "infection")
MULT_CAP = 2.0
SEASON_CAP = 60  # seasonal infection is a flat month flag: it may raise a card to "high", never to "danger" alone
LEVELS = [(75, "danger"), (50, "high"), (25, "caution"), (0, "safe")]
_CONDITION_TRAIT = {"asthma": "asthma_copd", "copd": "asthma_copd", "cardiac": "cardiac_hypertension",
                    "hypertension": "cardiac_hypertension", "diabetes": "diabetes", "pregnant": "pregnant"}


def curve(points: list[tuple[float, float]], x: float) -> float:
    if x <= points[0][0]:
        return float(points[0][1])
    for (x0, y0), (x1, y1) in zip(points, points[1:], strict=False):
        if x <= x1:
            return y0 + (x - x0) * (y1 - y0) / (x1 - x0)
    return float(points[-1][1])


def _hour(ts: str) -> int:
    return int(ts[11:13])


def co_hazard(heating: str, temp_c: float, wind_kmh: float, hour: int) -> float:
    """Step rule from the spec table (it has no continuous input to interpolate)."""
    night = hour >= 20 or hour < 6
    if heating == "angithi" and temp_c <= 5 and wind_kmh < 5 and night:
        return 100.0
    if heating in ("angithi", "gasGeyser") and temp_c <= 10:
        return 50.0
    return 0.0


def infection_hazard(ts: str, flu_alert: bool = False) -> float:
    """# shortcut: month-only season flag; upgrade to IDSP weekly ILI counts when available."""
    if flu_alert:
        return 100.0
    return 50.0 if int(ts[5:7]) in (12, 1, 2) else 0.0


def hazards(reading: dict, terrain: str, heating: str, flu_alert: bool = False) -> dict[str, float]:
    """Raw 0-100 hazard sub-scores for one hourly reading. Missing inputs score 0."""
    ts = reading["ts"]
    aqi, chill, vis = reading.get("aqiIn"), reading.get("windChillC"), reading.get("visibilityM")
    return {
        "air": curve(CURVES["air"], aqi) if aqi is not None else 0.0,
        "cold": curve(CURVES["cold_hills" if terrain == "hills" else "cold_plains"], chill) if chill is not None else 0.0,
        "fog": curve(CURVES["fog"], vis) if vis is not None else 0.0,
        "co": co_hazard(heating, reading.get("tempC", 99), reading.get("windKmh", 99), _hour(ts)),
        "infection": infection_hazard(ts, flu_alert),
    }


def traits(member: dict) -> list[str]:
    out = [f"age:{member.get('ageBand')}"] if f"age:{member.get('ageBand')}" in MULTIPLIERS else []
    for c in member.get("conditions", []):
        t = _CONDITION_TRAIT.get(c)
        if t and t not in out:  # asthma+copd (or cardiac+hypertension) count once: they share a row
            out.append(t)
    return out


def multipliers(member: dict) -> dict[str, float]:
    m = dict.fromkeys(HAZARDS, 1.0)
    for t in traits(member):
        for h, f in zip(HAZARDS, MULTIPLIERS[t], strict=True):
            m[h] *= f
    return {h: min(v, MULT_CAP) for h, v in m.items()}


def combine(adjusted: dict[str, float]) -> int:
    vals = sorted(adjusted.values(), reverse=True)
    return round(min(100.0, vals[0] + 0.25 * sum(v for v in vals[1:] if v > 40)))


def level(score: float) -> str:
    return next(name for floor, name in LEVELS if score >= floor)


def member_timeline(member: dict, readings: list[dict], terrain: str, heating: str,
                    flu_alert: bool = False) -> list[dict]:
    mult = multipliers(member)
    out = []
    for r in readings:
        raw = hazards(r, terrain, heating, flu_alert)
        adj = {h: round(min(100.0, raw[h] * mult[h])) for h in HAZARDS}
        if not flu_alert:
            adj["infection"] = min(adj["infection"], SEASON_CAP)
        s = combine(adj)
        out.append({"ts": r["ts"], "score": s, "level": level(s), "hazards": adj})
    return out


def why(member: dict, point: dict) -> list[str]:
    """Machine reason codes for one hour: hazards >= 25 (highest first), then traits that raised the top one."""
    hz = sorted(((v, h) for h, v in point["hazards"].items() if v >= 25), reverse=True)
    codes = [f"hazard:{h}" for _, h in hz]
    if hz:
        top = HAZARDS.index(hz[0][1])
        codes += [f"trait:{t}:{hz[0][1]}" for t in traits(member) if MULTIPLIERS[t][top] > 1.0]
    return codes


# ---- actions (R-04) ----
# (id, priority, condition(hazards, member), en, hi). First 3 matches by priority are returned.
ACTIONS = [
    ("co_ventilate", 1, lambda h, m: h["co"] >= 50,
     "Don't sleep with an angithi in a closed room; keep a window open.",
     "Band kamre mein angithi jala kar na soyein; ek khidki khuli rakhein."),
    ("cold_morning_walk", 2, lambda h, m: h["cold"] >= 50 and (_is_cardiac(m) or _is_60plus(m)),
     "Skip the early walk; go after {warmestHour}.", "Subah ki sair na karein; {warmestHour} ke baad jaayein."),
    ("meds_inhaler", 3, lambda h, m: h["air"] >= 50 and _has(m, "asthma", "copd"),
     "Keep your reliever inhaler on you.", "Apna inhaler saath rakhein."),
    ("air_indoor_child", 4, lambda h, m: h["air"] >= 60 and m.get("ageBand") in ("0-4", "5-17"),
     "Keep outdoor play indoors today; best window is {bestHour}.",
     "Aaj bachchon ko andar khelne dein; sabse achha samay {bestHour} hai."),
    ("fog_drive", 5, lambda h, m: h["fog"] >= 60, "Avoid driving before {clearHour}; use low beams.",
     "{clearHour} se pehle gaadi na chalayein; low beam use karein."),
    ("air_mask", 6, lambda h, m: h["air"] >= 50, "Wear an N95 outdoors; cloth masks don't filter PM2.5.",
     "Bahar N95 mask pehnein; kapde ka mask PM2.5 nahi rokta."),
    ("flu_season", 8, lambda h, m: h["infection"] >= 50,
     "Flu season: wash hands often and avoid crowded indoor places; ask a doctor about a flu shot if 60+.",
     "Flu ka mausam: haath baar baar dhoyein, bheed wali band jagah se bachein; "
     "60+ hain to flu ke teeke ke baare mein poochein."),
    # Not in the spec table: guarantees "every danger level comes with at least one action".
    ("check_in", 9, lambda h, m: True, "Check on {nickname} today and keep them warm and indoors.",
     "Aaj {nickname} ka haal poochein aur unhein garam aur andar rakhein."),
]


def _has(m: dict, *conds: str) -> bool:
    return any(c in m.get("conditions", []) for c in conds)


def _is_cardiac(m: dict) -> bool:
    return _has(m, "cardiac", "hypertension")


def _is_60plus(m: dict) -> bool:
    return m.get("ageBand") in ("60-74", "75+")


def _clock(ts: str) -> str:
    h = _hour(ts)
    return f"{h % 12 or 12} {'AM' if h < 12 else 'PM'}"


def slots(timeline: list[dict], nickname: str) -> dict[str, str]:
    """bestHour: lowest-score daylight (07-17) hour; warmestHour: lowest cold daylight hour; clearHour: first
    hour with fog < 60 after the first foggy hour (actions look 24 hours ahead). Searched over the next 24 hours."""
    next24 = timeline[:24]
    day = [p for p in next24 if 7 <= _hour(p["ts"]) <= 17] or next24
    best = min(day, key=lambda p: p["score"])
    warm = min(day, key=lambda p: p["hazards"]["cold"])
    fog_at = next((i for i, p in enumerate(next24) if p["hazards"]["fog"] >= 60), 0)
    clear = next((p for p in next24[fog_at:] if p["hazards"]["fog"] < 60), next24[-1])
    return {"bestHour": _clock(best["ts"]), "warmestHour": _clock(warm["ts"]), "clearHour": _clock(clear["ts"]),
            "nickname": nickname}


def actions(member: dict, timeline: list[dict], lang: str = "en") -> list[dict]:
    """Actions for the worst of each hazard over the next 24 hours, so tonight's angithi or tomorrow's cold
    morning is acted on today. check_in only fires when that day reaches danger and nothing else did."""
    day = timeline[:24]
    worst = {h: max(p["hazards"][h] for p in day) for h in HAZARDS}
    hit = [a for a in ACTIONS if a[0] != "check_in" and a[2](worst, member)]
    if not hit and any(p["level"] == "danger" for p in day):
        hit = [ACTIONS[-1]]
    s = slots(timeline, member.get("nickname", ""))
    return [{"id": a[0], "priority": a[1], "text": (a[4] if lang == "hi" else a[3]).format(**s)} for a in hit[:3]]


def member_risk(member: dict, readings: list[dict], terrain: str, heating: str, flu_alert: bool = False) -> dict:
    tl = member_timeline(member, readings, terrain, heating, flu_alert)
    now = tl[0]
    peak = max(tl, key=lambda p: p["score"])
    top = max(now["hazards"], key=now["hazards"].get)
    return {
        "memberId": member.get("memberId"), "nickname": member.get("nickname"),
        "now": {"score": now["score"], "level": now["level"], "top": top},
        "timeline": tl,
        "peak": {"ts": peak["ts"], "score": peak["score"], "level": peak["level"],
                 "top": max(peak["hazards"], key=peak["hazards"].get)},
        "actions": actions(member, tl, member.get("lang", "en")),
        "why": why(member, now),
    }


def household_risk(household: dict, members: list[dict], readings: list[dict], terrain: str,
                   now: datetime, lang: str | None = None) -> dict:
    """lang (the reader's UI language) overrides each member's stored language for action text."""
    return {
        "householdId": household["householdId"], "districtId": household["districtId"],
        "generatedAt": now.isoformat(timespec="seconds"),
        "members": [member_risk(m | ({"lang": lang} if lang else {}), readings, terrain, household.get("heating", "none"))
                    for m in members],
    }


def scoring_meta() -> dict:
    """GET /meta/scoring: everything the UI needs for "How we score"."""
    return {"curves": CURVES, "multipliers": {t: dict(zip(HAZARDS, v, strict=True)) for t, v in MULTIPLIERS.items()},
            "multiplierCap": MULT_CAP, "levels": {name: floor for floor, name in LEVELS},
            "combination": "max hazard + 0.25 x sum of other hazards above 40, capped at 100",
            "co": "angithi/gasGeyser and <=10°C: 50; angithi, <=5°C, wind <5 km/h, 20:00-06:00: 100",
            "infection": "Dec-Feb: 50 (adjusted score capped at 60 unless a flu alert); regional flu alert: 100; else 0"}
