"""Catchment demand: radius filter, groups, suppression, surge weights, Cedar and the handler."""
import json
from datetime import datetime, timedelta

from test_handlers_contract import check, load
from test_surge import FakeDb, ev, snap, wire

from aarohan_core.adapters.events import LocalEvents
from aarohan_core.auth import issue_dev_token
from aarohan_core.authz import is_allowed
from aarohan_core.catchment import counts, households, members_near, public_counts, weights
from aarohan_core.households import check_household
from aarohan_core.ingest import IST

H1 = {"hospitalId": "UP-KNP-H01", "districtId": "UP-KNP", "name": "LLR", "lat": 26.48, "lon": 80.31}
H2 = {"hospitalId": "UP-KNP-H02", "districtId": "UP-KNP", "name": "Far", "lat": 26.80, "lon": 80.31}  # ~35 km north


def items(hid, lat, lon, *members):
    meta = {"householdId": hid, "sk": "meta", "ownerUserId": "u", "districtId": "UP-KNP", "heating": "none"}
    if lat is not None:
        meta |= {"lat": lat, "lon": lon}
    return [meta] + [{"householdId": hid, "sk": f"member#m{i}", "nickname": "x", "relation": "x", "ageBand": a,
                      "conditions": c} for i, (a, c) in enumerate(members)]


NEAR = households(
    items("h1", 26.49, 80.32, ("75+", ["cardiac"]), ("5-17", ["asthma"]), ("18-59", []))
    + items("h2", 26.47, 80.30, ("60-74", []), ("18-59", ["pregnant"]))
    + items("far", 26.80, 80.31, ("0-4", []))
    + items("nowhere", None, None, ("75+", []))
)


def test_radius_and_location_filter():
    assert len(members_near(H1, NEAR)) == 5  # far (35 km) and unlocated households left out
    assert len(members_near(H2, NEAR)) == 1


def test_counts_by_group_and_level():
    now = datetime(2026, 12, 19, 20, tzinfo=IST)
    readings = [{"ts": (now + timedelta(hours=h)).isoformat(), "aqiIn": 450, "windChillC": 2} for h in range(12)]
    c = counts(members_near(H1, NEAR), readings, "plains")
    assert c["total"]["members"] == 5
    assert c["elderly"]["members"] == 2 and c["children"]["members"] == 1 and c["pregnant"]["members"] == 1
    assert c["cardiacHypertension"]["members"] == 1 and c["asthmaCopd"]["members"] == 1
    assert c["total"]["dangerNow"] == 5  # AQI 450 + wind chill 2 is danger for everyone
    assert counts(members_near(H1, NEAR), [], "plains")["total"]["dangerNow"] == 0


def test_small_counts_suppressed():
    out = public_counts({"g": {"members": 4, "highNow": 5, "dangerNow": 0, "dangerTonight": 12}})
    assert out == {"g": {"members": "<5", "highNow": 5, "dangerNow": "<5", "dangerTonight": 12}}


def test_weights_bounded_and_neutral_without_users():
    w = weights([H1, H2], NEAR)
    assert w == {"UP-KNP-H01": 1.2, "UP-KNP-H02": 0.8}  # 3 vs 1 vulnerable; mean 2 -> 1.5 / 0.5, clamped
    assert weights([H1, H2], []) == {"UP-KNP-H01": 1.0, "UP-KNP-H02": 1.0}


def test_household_location_validated_and_rounded():
    assert check_household({"districtId": "UP-KNP", "heating": "none", "lat": 26.48456, "lon": 80.30871})["lat"] == 26.48
    assert check_household({"districtId": "UP-KNP", "heating": "none", "placeName": "Govind Nagar, Kanpur"})["placeName"]
    for bad in ({"lat": 26.4}, {"lat": 51.5, "lon": 0.1}, {"lat": "26", "lon": 80}, {"placeName": "x" * 81}):
        try:
            check_household({"districtId": "UP-KNP", "heating": "none"} | bad)
            raise AssertionError(bad)
        except ValueError:
            pass


def test_cedar_read_catchment():
    a = {"hospitalId": "UP-KNP-H01", "districtId": "UP-KNP", "stateId": "UP"}

    def ok(role, scope):
        return is_allowed({"sub": "u", "role": role, "scopeId": scope, "status": "approved"}, "readCatchment",
                          "Hospital", "UP-KNP-H01", a)
    assert ok("hospital_staff", "UP-KNP-H01") and ok("hospital_admin", "UP-KNP-H01")
    assert ok("district_officer", "UP-KNP") and ok("health_authority", "UP")
    assert not ok("hospital_staff", "UP-KNP-H02") and not ok("district_officer", "UP-LKO")
    assert not ok("health_authority", "DL") and not ok("citizen", "UP-KNP")


def test_handler_matches_contract_and_surge_uses_weights(monkeypatch):
    app = load("surge")
    now = datetime.now(IST).replace(minute=0, second=0, microsecond=0)
    readings = [{"districtId": "UP-KNP", "ts": (now + timedelta(hours=h)).isoformat(), "aqiIn": 450, "windChillC": 2}
                for h in range(-24, 72)]
    db = wire(app, monkeypatch, readings)
    hh_items = [i for n in range(6) for i in items(f"h{n}", 26.49, 80.32, ("75+", ["asthma"]))]
    monkeypatch.setattr(app, "query", lambda name, *a, **k: [H1, H2] if name == "Hospitals" else FakeDb.query(db, name, *a))
    monkeypatch.setattr(app, "scan", lambda name: hh_items if name == "Households" else [
        {"hospitalId": h} | snap(general=(90, 10), paeds=(18, 2)) for h in ("UP-KNP-H01", "UP-KNP-H02")])

    r = app.handler(ev("GET /hospitals/{hospitalId}/catchment", "hospital_staff", "UP-KNP-H01",
                       {"hospitalId": "UP-KNP-H01"}), None)
    assert r["statusCode"] == 200
    check("getHospitalCatchment", r)
    body = json.loads(r["body"])
    assert body["total"]["members"] == 6 and body["groups"]["pregnant"]["members"] == "<5"
    assert body["surgeWeight"] == 1.2 and "householdId" not in r["body"]
    assert app.handler(ev("GET /hospitals/{hospitalId}/catchment", "hospital_staff", "UP-KNP-H02",
                          {"hospitalId": "UP-KNP-H01"}), None)["statusCode"] == 403

    app.run(now, LocalEvents())
    sk = f"date#{now.date().isoformat()}#resp"
    near, far = db.items[("hospital#UP-KNP-H01", sk)], db.items[("hospital#UP-KNP-H02", sk)]
    assert near["expected"] > far["expected"]  # same beds; more vulnerable users nearby -> larger share


def test_nearby_counts_within_5km_suppresses_small_and_is_owner_only(monkeypatch):
    from aarohan_core.sos import geohash
    app = load("surge")
    now = datetime.now(IST).replace(minute=0, second=0, microsecond=0)
    readings = [{"districtId": "UP-KNP", "ts": (now + timedelta(hours=h)).isoformat(), "aqiIn": 450, "windChillC": 2}
                for h in range(12)]
    home = items("mine", 26.48, 80.31, ("18-59", []))
    crowd = [i for n in range(6) for i in items(f"n{n}", 26.49, 80.32, ("75+", ["asthma"]))]
    far = items("far", 26.80, 80.31, ("75+", []))  # ~35 km
    sos = [{"geohash6": geohash(26.49, 80.32), "createdAt": now.isoformat()}]
    monkeypatch.setattr(app, "cell_readings", lambda *a: (readings, now.isoformat()))
    monkeypatch.setattr(app, "query", lambda name, *a, **k: home if name == "Households" else readings)
    tables = {"Households": home + crowd + far, "Sos": sos, "Hospitals": [H1, H2]}
    monkeypatch.setattr(app, "scan", lambda name: tables[name])
    monkeypatch.setattr(app, "DISTRICTS", [{"districtId": "UP-KNP", "terrain": "plains", "lat": 26.45, "lon": 80.33}])

    r = app.handler(ev("GET /households/{householdId}/nearby", "citizen", "", {"householdId": "mine"}), None)
    assert r["statusCode"] == 200
    check("getNearby", r)
    b = json.loads(r["body"])
    assert b["registered"] == 7 and b["atRiskNow"] >= 6  # far household left out; elderly asthmatics in severe air
    assert b["sos24h"] == "<5" and b["hospitals"] == 1 and "mine" not in r["body"]

    other = ev("GET /households/{householdId}/nearby", "citizen", "", {"householdId": "mine"})
    other["headers"]["authorization"] = "Bearer " + issue_dev_token("someone", "citizen", "")
    assert app.handler(other, None)["statusCode"] == 403
