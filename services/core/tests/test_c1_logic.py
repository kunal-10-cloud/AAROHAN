import pytest

from aarohan_core.hospitals import attrs, capacity, check_shift_update, haversine_km, nearest
from aarohan_core.households import check_household, check_member, household_view
from aarohan_core.sos import Conflict, ack, check_input, geohash, new_sos, route, view

H = [{"hospitalId": "UP-KNP-H01", "districtId": "UP-KNP", "name": "Near", "type": "government", "lat": 26.48, "lon": 80.31},
     {"hospitalId": "UP-KNP-H02", "districtId": "UP-KNP", "name": "Far", "type": "government", "lat": 26.40, "lon": 80.40}]
SNAP = {"beds": {"general": {"occupied": 10, "free": 3}, "paeds": {"occupied": 1, "free": 2}},
        "icu": {"free": 1, "ventilatorsFree": 0}, "lastShiftUpdate": "2026-12-19T14:05:00+05:30",
        "oxygen": {"status": "ok", "cylindersFull": 1, "cylindersEmpty": 0, "concentrators": 0}}
MEMBER = {"nickname": "Papa", "relation": "father", "ageBand": "60-74", "conditions": ["cardiac"]}


def test_haversine_known_distance():
    assert haversine_km(28.6139, 77.2090, 26.4499, 80.3319) == pytest.approx(390, abs=5)  # Delhi -> Kanpur


def test_household_validation():
    assert check_household({"districtId": "UP-KNP", "heating": "angithi"})
    ok = {"districtId": "UP-KNP", "heating": "none"}
    for bad in (ok | {"districtId": "kanpur"}, {"heating": "none"}, ok | {"heating": "coal"}, ok | {"extra": 1},
                ok | {"name": "x" * 61}):
        with pytest.raises(ValueError):
            check_household(bad)
    with pytest.raises(ValueError):
        check_household({}, patch=True)
    assert check_household({"name": "Ghar"}, patch=True)


def test_member_validation():
    assert check_member(dict(MEMBER))
    for change in ({"nickname": ""}, {"ageBand": "40"}, {"conditions": ["flu"]}, {"conditions": ["copd", "copd"]}):
        with pytest.raises(ValueError):
            check_member(MEMBER | change)


def test_household_view_strips_internal_fields():
    items = [{"householdId": "h1", "sk": "meta", "ownerUserId": "u", "districtId": "UP-KNP", "heating": "none",
              "isSynthetic": True},
             {"householdId": "h1", "sk": "member#M1", "lang": "hi", **MEMBER}]
    hh = household_view(items)
    assert hh["members"] == [{"memberId": "M1", **MEMBER, "recordCount": 0, "linkedUserId": None}]
    assert "isSynthetic" not in hh
    assert household_view([]) is None


def test_capacity_and_nearest():
    assert capacity(None) is None
    assert capacity(SNAP) == {"bedsFree": 5, "icuFree": 1, "paedsFree": 2, "oxygenStatus": "ok",
                             "lastShiftUpdate": SNAP["lastShiftUpdate"]}
    rows = nearest(H[::-1], {"UP-KNP-H02": SNAP}, 26.48, 80.31)
    assert [r["hospitalId"] for r in rows] == ["UP-KNP-H01", "UP-KNP-H02"]
    assert rows[0]["capacity"] is None and rows[1]["capacity"]["bedsFree"] == 5 and rows[0]["distanceKm"] == 0


def test_attrs():
    assert attrs("UP-KNP-H01") == {"hospitalId": "UP-KNP-H01", "districtId": "UP-KNP", "stateId": "UP"}
    with pytest.raises(ValueError):
        attrs("nope")


def test_shift_update_validation():
    good = {"shift": "night", "beds": SNAP["beds"], "icu": SNAP["icu"], "oxygen": SNAP["oxygen"]}
    assert check_shift_update(good)
    for change in ({"shift": "noon"}, {"beds": {"general": {"free": 1}}}, {"beds": {"general": {"occupied": -1, "free": 1}}},
                   {"icu": {"free": True, "ventilatorsFree": 0}}, {"oxygen": SNAP["oxygen"] | {"status": "fine"}}):
        with pytest.raises(ValueError):
            check_shift_update(good | change)


def test_geohash():
    assert geohash(57.64911, 10.40744, 11) == "u4pruydqqvj"  # reference value from the geohash spec
    assert len(geohash(26.47, 80.32)) == 6


def test_sos_input():
    ok = {"memberId": "M1", "type": "breathing", "lat": 26.4, "lon": 80.3, "preciseLocation": False}
    assert check_input(ok)
    for change in ({"lat": 91}, {"preciseLocation": "yes"}, {"lat": True}):
        with pytest.raises(ValueError):
            check_input(ok | change)


def test_route_prefers_free_beds_then_nearest():
    assert route(H, {"UP-KNP-H02": SNAP}, 26.48, 80.31)["hospitalId"] == "UP-KNP-H02"
    assert route(H, {}, 26.48, 80.31)["hospitalId"] == "UP-KNP-H01"
    assert route([], {}, 26.48, 80.31) is None


def test_route_honours_chosen_hospital_only_when_it_can_take_the_patient():
    from datetime import datetime
    now = datetime.fromisoformat(SNAP["lastShiftUpdate"])
    both = {"UP-KNP-H01": SNAP, "UP-KNP-H02": SNAP}
    assert route(H, both, 26.48, 80.31, now, preferred="UP-KNP-H02")["hospitalId"] == "UP-KNP-H02"
    assert route(H, {"UP-KNP-H02": SNAP}, 26.48, 80.31, now, preferred="UP-KNP-H01")["hospitalId"] == "UP-KNP-H02"  # no data
    full = SNAP | {"beds": {k: v | {"free": 0} for k, v in SNAP["beds"].items()}}
    snaps = {"UP-KNP-H01": SNAP, "UP-KNP-H02": full}
    assert route(H, snaps, 26.48, 80.31, now, preferred="UP-KNP-H02")["hospitalId"] == "UP-KNP-H01"


def test_new_sos_and_ack():
    data = {"memberId": "M1", "type": "chestPain", "lat": 26.471234, "lon": 80.322111, "preciseLocation": True}
    s = new_sos("s1", "h1", MEMBER, data, H[0], "t0")
    assert s["status"] == "routed" and s["lat"] == 26.4712 and [h["status"] for h in s["history"]] == ["sent", "routed"]
    unrouted = new_sos("s2", "h1", MEMBER, data | {"preciseLocation": False}, None, "t0")
    assert unrouted["status"] == "sent" and "lat" not in unrouted and unrouted["routedHospitalId"] is None
    with pytest.raises(Conflict):
        ack(unrouted, "staff", None, "t1")
    done = ack(s, "staff", "on the way", "t1")
    assert done["status"] == "acknowledged" and done["history"][-1] == {"status": "acknowledged", "ts": "t1", "by": "staff",
                                                                       "note": "on the way"}
    assert ack(done, "staff", "again", "t2") is done


def test_view_fills_nullables_and_drops_internal():
    v = view({"sosId": "s", "createdBy": "u", "expiresAt": 1, "status": "sent"})
    assert v["routedHospitalId"] is None and v["note"] is None and "createdBy" not in v


def test_history_questionnaire_fields():
    from aarohan_core.households import check_history
    ok = {"answered": True, "ageYears": 64, "heightCm": 168, "weightKg": 72.5, "bloodGroup": "B+", "injuryHistory": True,
          "regularMedicines": False, "allergies": True, "notes": {"injury": "Knee surgery", "allergies": "Dust"}}
    assert check_history(dict(ok))["bloodGroup"] == "B+"
    for bad in ({"ageYears": 121}, {"ageYears": 30.5}, {"heightCm": 30}, {"weightKg": 301}, {"bloodGroup": "C+"},
                {"allergies": "yes"}, {"notes": {"diagnosis": "x"}}, {"notes": {"age": "x" * 201}}, {"notes": "x"}):
        with pytest.raises(ValueError):
            check_history(ok | bad)
