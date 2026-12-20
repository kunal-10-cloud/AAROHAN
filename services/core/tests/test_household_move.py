"""Moving home to another district drops the old GPS point, so 'near my home' does not keep the old town."""
import json

from test_c2 import ev
from test_handlers_contract import load

META = {"householdId": "h1", "sk": "meta", "ownerUserId": "u1", "districtId": "UP-LKO", "heating": "none",
        "lat": 26.85, "lon": 80.95}


def run(monkeypatch, body):
    app = load("households")
    store = {"meta": dict(META)}
    monkeypatch.setattr(app, "query", lambda name, k, v: list(store.values()))
    monkeypatch.setattr(app, "get", lambda name, key: store.get(key["sk"]))
    monkeypatch.setattr(app, "put", lambda name, item, **kw: store.__setitem__(item["sk"], item))
    r = app.handler(ev("PATCH /households/{householdId}", "citizen", "u1", body=body, path={"householdId": "h1"}), None)
    assert r["statusCode"] == 200, r
    return json.loads(r["body"])


def test_new_district_without_gps_drops_the_old_point(monkeypatch):
    h = run(monkeypatch, {"districtId": "UP-KNP", "heating": "none"})
    assert h["districtId"] == "UP-KNP" and "lat" not in h and "lon" not in h


def test_new_district_with_gps_keeps_the_new_point(monkeypatch):
    h = run(monkeypatch, {"districtId": "UP-KNP", "heating": "none", "lat": 26.45, "lon": 80.33})
    assert (h["lat"], h["lon"]) == (26.45, 80.33)


def test_same_district_keeps_the_point(monkeypatch):
    h = run(monkeypatch, {"districtId": "UP-LKO", "heating": "angithi"})
    assert (h["lat"], h["lon"], h["heating"]) == (26.85, 80.95, "angithi")
