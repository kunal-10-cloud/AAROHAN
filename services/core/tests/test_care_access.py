from datetime import datetime

from aarohan_core.care_access import care_access, needs
from aarohan_core.ingest import IST

NOW = datetime(2026, 12, 19, 15, 0, tzinfo=IST)
FRESH, OLD = "2026-12-19T14:00:00+05:30", "2026-12-18T20:00:00+05:30"


def snap(updated=FRESH, o2="ok", paeds=False):
    beds = {"general": {"occupied": 5, "free": 5}} | ({"paeds": {"occupied": 1, "free": 1}} if paeds else {})
    return {"lastShiftUpdate": updated, "beds": beds, "icu": {"free": 1, "ventilatorsFree": 0},
            "oxygen": {"status": o2}}


def row(hid, km):
    return {"hospitalId": hid, "name": hid, "distanceKm": km}


def point(day, cat, ratio):
    return {"date": day, "category": cat, "capacityRatio": ratio}


def test_needs():
    assert needs({"ageBand": "60-74", "conditions": ["copd"]}) == {"icu", "oxygen"}
    assert needs({"ageBand": "0-4", "conditions": []}) == {"paeds"}
    assert needs({"ageBand": "18-59", "conditions": ["diabetes"]}) == set()


def test_forecast_full_warns_and_suggests_next():
    members = [{"memberId": "m1", "ageBand": "60-74", "conditions": ["cardiac"]}]
    snaps = {"A": snap(), "B": snap()}
    fc = {"A": [point("2026-12-21", "cardiac", 0.9)], "B": [point("2026-12-21", "cardiac", 0.5)]}
    out = care_access(members, [row("A", 1), row("B", 4)], snaps, fc, NOW)
    w = out["warnings"]
    assert len(w) == 1 and w[0]["reason"] == "forecastFull" and w[0]["peakRatio"] == 0.9
    assert w[0]["alternative"]["hospitalId"] == "B" and w[0]["memberIds"] == ["m1"]
    assert [h["status"] for h in out["hospitals"]] == ["nearFull", "ok"]


def test_beyond_three_days_or_other_category_is_fine():
    members = [{"memberId": "m1", "ageBand": "60-74", "conditions": ["cardiac"]}]
    fc = {"A": [point("2026-12-22", "cardiac", 0.95), point("2026-12-20", "paeds", 0.95)]}
    assert care_access(members, [row("A", 1)], {"A": snap()}, fc, NOW)["warnings"] == []


def test_stale_oxygen_and_paeds_suitability():
    members = [{"memberId": "m1", "ageBand": "18-59", "conditions": ["asthma"]},
               {"memberId": "k", "ageBand": "5-17", "conditions": []}]
    snaps = {"A": snap(o2="low"), "B": snap(updated=OLD, paeds=True), "C": snap(paeds=True)}
    out = care_access(members, [row("A", 1), row("B", 2), row("C", 3)], snaps, {}, NOW)
    w = {x["need"]: x for x in out["warnings"]}
    assert w["oxygen"]["reason"] == "oxygenLow" and w["oxygen"]["alternative"]["hospitalId"] == "C"
    assert w["paeds"]["hospitalId"] == "B" and w["paeds"]["reason"] == "stale"
    assert w["paeds"]["alternative"]["hospitalId"] == "C"
    assert out["hospitals"][1]["status"] == "stale"


def test_no_alternative_is_none():
    members = [{"memberId": "m1", "ageBand": "18-59", "conditions": ["copd"]}]
    out = care_access(members, [row("A", 1)], {"A": snap(o2="critical")}, {}, NOW)
    assert out["warnings"][0]["alternative"] is None


def test_outlook_is_daily_peak_over_categories_from_today():
    fc = {"A": [point("2026-12-18", "cardiac", 0.99), point("2026-12-19", "cardiac", 0.5),
                point("2026-12-19", "resp", 0.8), point("2026-12-25", "paeds", 0.6), point("2026-12-26", "paeds", 0.9)]}
    out = care_access([], [row("A", 1)], {"A": snap()}, fc, NOW)
    assert out["hospitals"][0]["outlook"] == [{"date": "2026-12-19", "ratio": 0.8}, {"date": "2026-12-25", "ratio": 0.6}]
