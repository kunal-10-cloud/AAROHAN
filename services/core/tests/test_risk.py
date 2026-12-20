import pytest

from aarohan_core.risk import (
    CURVES,
    actions,
    combine,
    curve,
    hazards,
    level,
    member_risk,
    member_timeline,
    multipliers,
    scoring_meta,
    slots,
)


def reading(ts="2026-12-19T06:00:00+05:30", aqi=50, chill=20.0, vis=5000, temp=20.0, wind=10.0):
    return {"ts": ts, "aqiIn": aqi, "windChillC": chill, "visibilityM": vis, "tempC": temp, "windKmh": wind}


@pytest.mark.parametrize("x,y", [(0, 0), (100, 0), (175, 25), (250, 50), (401, 100), (500, 100)])
def test_air_curve(x, y):
    assert curve(CURVES["air"], x) == pytest.approx(y)


@pytest.mark.parametrize("terrain,chill,y", [("plains", 15, 0), ("plains", 6, 50), ("plains", 4, 75), ("plains", 2, 100),
                                             ("hills", 6, 30), ("hills", 0, 50), ("hills", -10, 100)])
def test_cold_curve_terrain(terrain, chill, y):
    assert hazards(reading(chill=chill), terrain, "none")["cold"] == pytest.approx(y)


@pytest.mark.parametrize("vis,y", [(1000, 0), (200, 50), (50, 100), (10, 100)])
def test_fog_curve(vis, y):
    assert hazards(reading(vis=vis), "plains", "none")["fog"] == pytest.approx(y)


@pytest.mark.parametrize("heating,temp,wind,ts,y", [
    ("electric", 2, 1, "2026-12-19T23:00:00+05:30", 0),
    ("angithi", 10, 10, "2026-12-19T14:00:00+05:30", 50),
    ("gasGeyser", 3, 1, "2026-12-19T23:00:00+05:30", 50),
    ("angithi", 5, 4, "2026-12-19T23:00:00+05:30", 100),
    ("angithi", 5, 4, "2026-12-19T12:00:00+05:30", 50),
])
def test_co_rule(heating, temp, wind, ts, y):
    assert hazards(reading(ts=ts, temp=temp, wind=wind), "plains", heating)["co"] == y


def test_infection_season():
    assert hazards(reading(), "plains", "none")["infection"] == 50
    assert hazards(reading(ts="2026-07-01T06:00:00+05:30"), "plains", "none")["infection"] == 0
    assert hazards(reading(), "plains", "none", flu_alert=True)["infection"] == 100


def test_multiplier_product_and_cap():
    m = multipliers({"ageBand": "75+", "conditions": ["cardiac", "hypertension", "asthma"]})
    assert m["cold"] == 2.0  # 1.6 * 1.6 * 1.2 capped; cardiac+hypertension counted once -> 1.6*1.6*1.2 > 2
    assert m["air"] == pytest.approx(min(2.0, 1.3 * 1.3 * 1.7))
    assert multipliers({"ageBand": "18-59", "conditions": []}) == dict.fromkeys(m, 1.0)
    assert multipliers({"ageBand": "18-59", "conditions": ["diabetes"]})["cold"] == pytest.approx(1.2)


def test_combine_and_levels():
    assert combine({"air": 60, "cold": 50, "fog": 40, "co": 0, "infection": 10}) == 72  # 60 + 0.25*50
    assert combine({"air": 100, "cold": 100, "fog": 0, "co": 0, "infection": 0}) == 100
    assert [level(s) for s in (0, 24, 25, 49, 50, 74, 75, 100)] == [
        "safe", "safe", "caution", "caution", "high", "high", "danger", "danger"]


def test_severe_cold_elderly_cardiac_is_danger_with_action_and_reason():
    papa = {"memberId": "m_1", "nickname": "Papa", "ageBand": "75+", "conditions": ["cardiac"]}
    rs = [reading(ts=f"2026-12-19T{h:02d}:00:00+05:30", chill=3.0 if h < 10 else 12.0, aqi=150, vis=800)
          for h in range(6, 18)]
    out = member_risk(papa, rs, "plains", "none")
    assert out["now"] == {"score": 100, "level": "danger", "top": "cold"}
    assert out["actions"][0]["id"] == "cold_morning_walk" and "10 AM" in out["actions"][0]["text"]
    assert "hazard:cold" in out["why"] and "trait:cardiac_hypertension:cold" in out["why"]
    assert out["peak"]["ts"] == rs[0]["ts"]


def test_same_weather_lower_for_young_adult():
    rs = [reading(chill=5.0)]
    old = member_timeline({"ageBand": "75+", "conditions": ["cardiac"]}, rs, "plains", "none")[0]["score"]
    young = member_timeline({"ageBand": "18-59", "conditions": []}, rs, "plains", "none")[0]["score"]
    assert young < old


def test_clean_air_child_is_safe_with_no_air_actions():
    child = {"ageBand": "5-17", "conditions": ["asthma"], "nickname": "Riya"}
    rs = [reading(ts="2026-11-15T10:00:00+05:30", aqi=40, chill=22, vis=8000)]
    out = member_risk(child, rs, "plains", "none")
    assert out["now"]["level"] == "safe" and out["actions"] == [] and out["why"] == []


def test_asthma_child_bad_air_gets_inhaler_and_indoor_play():
    child = {"ageBand": "5-17", "conditions": ["asthma"], "nickname": "Riya"}
    rs = [reading(ts=f"2026-12-19T{h:02d}:00:00+05:30", aqi=320 if h < 14 else 180) for h in range(6, 18)]
    ids = [a["id"] for a in member_risk(child, rs, "plains", "none")["actions"]]
    assert ids == ["meds_inhaler", "air_indoor_child", "air_mask"]


def test_angithi_household_gets_co_action_in_hindi():
    m = {"ageBand": "18-59", "conditions": [], "nickname": "Pooja", "lang": "hi"}
    rs = [reading(ts="2026-12-19T23:00:00+05:30", temp=4, wind=2)]
    out = member_risk(m, rs, "plains", "angithi")
    assert out["actions"][0]["id"] == "co_ventilate" and "angithi" in out["actions"][0]["text"]


def test_danger_always_has_action():
    m = {"ageBand": "18-59", "conditions": [], "nickname": "X"}
    tl = [{"ts": "2026-12-19T06:00:00+05:30", "score": 80, "level": "danger",
           "hazards": {"air": 45, "cold": 45, "fog": 45, "co": 0, "infection": 45}}]  # no rule matches
    assert actions(m, tl)[0]["id"] == "check_in"


def test_scoring_meta_shape():
    meta = scoring_meta()
    assert set(meta["multipliers"]["age:75+"]) == {"air", "cold", "fog", "co", "infection"}


def test_household_risk_matches_contract_schema():
    import json
    from datetime import datetime
    from pathlib import Path

    import jsonschema
    import yaml

    from aarohan_core.ingest import IST, to_readings
    from aarohan_core.risk import household_risk

    root = Path(__file__).resolve().parents[3] / "contracts"
    spec = yaml.safe_load((root / "openapi.yaml").read_text())
    schema = {"$ref": "#/components/schemas/HouseholdRisk", "components": spec["components"]}
    fx = root / "fixtures" / "open-meteo"
    now = datetime(2026, 12, 19, 6, 0, tzinfo=IST)
    rs = to_readings("UP-KNP", json.loads((fx / "forecast-UP-KNP.json").read_text()),
                     json.loads((fx / "air-UP-KNP.json").read_text()), now)
    members = [{"memberId": "m_1", "nickname": "Papa", "relation": "father", "ageBand": "75+", "conditions": ["cardiac"]},
               {"memberId": "m_2", "nickname": "Riya", "relation": "child", "ageBand": "5-17", "conditions": ["asthma"]}]
    out = household_risk({"householdId": "h_1", "districtId": "UP-KNP", "heating": "angithi"}, members, rs, "plains", now)
    jsonschema.Draft202012Validator(schema, format_checker=jsonschema.FormatChecker()).validate(out)


def test_season_alone_does_not_make_danger():
    from aarohan_core.risk import member_timeline
    dadi = {"memberId": "m", "nickname": "Dadi", "ageBand": "75+", "conditions": ["copd", "cardiac"]}
    calm = {"ts": "2026-12-20T14:00:00+05:30", "aqiIn": 80, "windChillC": 18, "visibilityM": 5000, "tempC": 18, "windKmh": 8}
    assert member_timeline(dadi, [calm], "plains", "none")[0]["level"] == "high"
    assert member_timeline(dadi, [calm], "plains", "none", flu_alert=True)[0]["level"] == "danger"


def _day(start_h=11, hours=24, cold_at=(5, 6, 7, 8)):
    """Hourly readings from 20 Dec start_h:00; wind chill 3°C at the cold_at hours next morning, mild otherwise."""
    from datetime import datetime, timedelta
    t0 = datetime(2026, 12, 20, start_h)
    out = []
    for i in range(hours):
        t = t0 + timedelta(hours=i)
        cold = t.day == 21 and t.hour in cold_at
        out.append(reading(ts=t.strftime("%Y-%m-%dT%H:00:00+05:30"), aqi=150, chill=3.0 if cold else 14.0))
    return out


def test_actions_warn_about_tomorrow_morning_cold_now():
    # The pitch: at 11 AM, Ramesh (60-74, cardiac) is told to skip tomorrow's early walk.
    ramesh = {"ageBand": "60-74", "conditions": ["cardiac"], "nickname": "Ramesh"}
    out = member_risk(ramesh, _day(), "plains", "none")
    assert out["now"]["level"] != "danger"
    assert out["actions"][0]["id"] == "cold_morning_walk"


def test_peak_names_its_hazard_and_level():
    ramesh = {"ageBand": "60-74", "conditions": ["cardiac"], "nickname": "Ramesh"}
    peak = member_risk(ramesh, _day(), "plains", "none")["peak"]
    assert peak["ts"].startswith("2026-12-21T05") and peak["top"] == "cold" and peak["level"] == "danger"


def test_winter_season_alone_gives_infection_action():
    adult = {"ageBand": "18-59", "conditions": [], "nickname": "Sunita"}
    rs = [reading(ts=f"2026-12-20T{h:02d}:00:00+05:30", aqi=80, chill=18) for h in range(10, 20)]
    ids = [a["id"] for a in member_risk(adult, rs, "plains", "none")["actions"]]
    assert ids == ["flu_season"]


def test_household_risk_lang_overrides_member_lang():
    from datetime import datetime

    from aarohan_core.risk import household_risk
    m = {"memberId": "m", "nickname": "Pooja", "ageBand": "18-59", "conditions": [], "lang": "hi"}
    rs = [reading(ts="2026-12-19T23:00:00+05:30", temp=4, wind=2)]
    out = household_risk({"householdId": "h", "districtId": "UP-KNP", "heating": "angithi"}, [m], rs, "plains",
                         datetime(2026, 12, 19, 23), lang="en")
    assert out["members"][0]["actions"][0]["text"].startswith("Don't sleep")


def test_fog_clear_hour_is_after_the_fog_not_now():
    from datetime import datetime, timedelta

    from aarohan_core.ingest import IST

    # 11:00 now, clear until 05:00-08:00 tomorrow: the action must say "before 9 AM", not "before 11 AM".
    base = datetime(2026, 12, 19, 11, tzinfo=IST)
    tl = [{"ts": (base + timedelta(hours=i)).isoformat(), "score": 20, "level": "safe",
           "hazards": {"air": 0, "cold": 0, "fog": 80 if 18 <= i <= 21 else 0, "co": 0, "infection": 0}} for i in range(24)]
    assert slots(tl, "X")["clearHour"] == "9 AM"
