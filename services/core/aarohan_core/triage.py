"""Child symptom triage (Phase 8c, X-05): a fixed decision tree, no AI. Ages 0-12 years.

Sources:
- WHO IMCI Chart Booklet (2014): general danger signs (not able to drink or breastfeed, vomits everything,
  convulsions, lethargic or unconscious), chest indrawing, fast-breathing cut-offs by age, young infant (<2 months)
  fever and fast breathing, fever for 7 days or more.
- WHO Pocket Book of Hospital Care for Children (2013): SpO2 < 90% needs oxygen (emergency).
- NICE NG143 (fever in under 5s): non-blanching rash is a red flag; children over 5 use a 30/min cut-off here.
Not a diagnosis. Any danger sign always returns "go_now".
"""
from aarohan_core.validate import enum, only

URGENCIES = ("go_now", "see_doctor_24h", "home_care")
DRINKING = {"normal", "less", "unable"}  # unable = cannot drink/breastfeed or vomits everything
ALERTNESS = {"alert", "sleepy", "unresponsive"}  # unresponsive = very hard to wake, floppy, or had a fit
RASH = {"none", "blanching", "nonBlanching"}
SOURCE = "WHO IMCI Chart Booklet 2014; WHO Pocket Book of Hospital Care for Children 2013; NICE NG143"


def fast_breathing_cutoff(age_months: int) -> int:
    """Breaths per minute at or above which breathing is fast (IMCI; >= 5 years per WHO pocket book)."""
    if age_months < 2:
        return 60
    if age_months < 12:
        return 50
    if age_months < 60:
        return 40
    return 30


def check_input(data: dict) -> dict:
    required = {"ageMonths", "feverDays", "chestIndrawing", "drinking", "alertness", "rash"}
    only(data, required | {"breathsPerMinute", "spo2"}, required)
    for k, lo, hi in (("ageMonths", 0, 155), ("feverDays", 0, 30), ("breathsPerMinute", 5, 150), ("spo2", 50, 100)):
        v = data.get(k)
        if v is None and k in ("breathsPerMinute", "spo2"):
            continue
        if not isinstance(v, int) or isinstance(v, bool) or not lo <= v <= hi:
            raise ValueError(f"{k} must be an integer from {lo} to {hi}")
    if not isinstance(data["chestIndrawing"], bool):
        raise ValueError("chestIndrawing must be a boolean")
    for k, allowed in (("drinking", DRINKING), ("alertness", ALERTNESS), ("rash", RASH)):
        enum(data[k], k, allowed)
    return data


def triage(d: dict) -> dict:
    """Validated answers -> {urgency, reasons, source}. Reasons are codes the UI turns into plain advice."""
    age, bpm, spo2 = d["ageMonths"], d.get("breathsPerMinute"), d.get("spo2")
    fast = bpm is not None and bpm >= fast_breathing_cutoff(age)
    go_now = [code for code, hit in (
        ("cannotDrink", d["drinking"] == "unable"),
        ("unresponsive", d["alertness"] == "unresponsive"),
        ("chestIndrawing", d["chestIndrawing"]),
        ("lowOxygen", spo2 is not None and spo2 < 90),
        ("nonBlanchingRash", d["rash"] == "nonBlanching"),
        ("youngInfantFever", age < 2 and d["feverDays"] > 0),
        ("youngInfantFastBreathing", age < 2 and fast),
    ) if hit]
    if go_now:
        return {"urgency": "go_now", "reasons": go_now, "source": SOURCE}
    see = [code for code, hit in (
        ("fastBreathing", fast),
        ("longFever", d["feverDays"] >= 7),
        ("fever3Days", 3 <= d["feverDays"] < 7),
        ("drinkingLess", d["drinking"] == "less"),
        ("sleepy", d["alertness"] == "sleepy"),
        ("feverRash", d["rash"] == "blanching" and d["feverDays"] > 0),
        ("borderlineOxygen", spo2 is not None and spo2 < 95),
    ) if hit]
    if see:
        return {"urgency": "see_doctor_24h", "reasons": see, "source": SOURCE}
    return {"urgency": "home_care", "reasons": [], "source": SOURCE}
