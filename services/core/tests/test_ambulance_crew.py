"""Ambulance crew: sees its own hospital's ambulances and switches their status; nothing else."""
import json

import pytest

from test_c2 import can_approve, ev, who
from test_handlers_contract import load

from aarohan_core.accounts import check_signup
from aarohan_core.authz import is_allowed
from aarohan_core.hospitals import attrs

H, OTHER = "UP-KNP-H01", "UP-KNP-H02"
ROUTE = "PUT /hospitals/{hospitalId}/ambulances/{ambulanceId}"
AMB = {"hospitalId": H, "sk": "amb#UP78AB1234", "ambulanceId": "UP78AB1234", "regNo": "UP 78 AB 1234", "type": "ALS",
       "status": "available", "updatedAt": "2026-12-20T09:00:00+05:30", "updatedBy": "staff-1"}


def can(user, action, hid=H):
    return is_allowed(user, action, "Hospital", hid, attrs(hid))


def test_crew_permissions_are_narrow():
    crew = who("ambulance_crew", H)
    assert can(crew, "readAmbulances") and can(crew, "setAmbulanceStatus")
    for action in ("updateCapacity", "readCapacity", "readSos", "ackSos", "handleTransfers", "readForecast"):
        assert not can(crew, action), action
    assert not can(crew, "setAmbulanceStatus", OTHER)
    assert not can(who("ambulance_crew", H, "pending"), "setAmbulanceStatus")
    staff = who("hospital_staff", H)
    assert can(staff, "readAmbulances") and can(staff, "setAmbulanceStatus")


def test_hospital_admin_approves_own_crew_only():
    assert can_approve(who("hospital_admin", H), "ambulance_crew", H)
    assert not can_approve(who("hospital_admin", OTHER), "ambulance_crew", H)
    with pytest.raises(ValueError):  # crew is no longer offered at sign-up
        check_signup({"role": "ambulance_crew", "scopeId": H, "name": "Ravi"})


def fake_ambulances(monkeypatch, app):
    store = {AMB["sk"]: dict(AMB)}
    monkeypatch.setattr(app, "get", lambda name, key: store.get(key["sk"]) if name == "Ambulances" else None)
    monkeypatch.setattr(app, "put", lambda name, item, **kw: store.__setitem__(item["sk"], item))
    monkeypatch.setattr(app, "query", lambda name, key, value, *a: list(store.values()))
    return store


def test_crew_switches_status_but_cannot_edit_or_add(monkeypatch):
    app = load("hospitals")
    store = fake_ambulances(monkeypatch, app)
    path = {"hospitalId": H, "ambulanceId": "UP78AB1234"}
    same = {"regNo": AMB["regNo"], "type": AMB["type"]}

    r = app.handler(ev(ROUTE, "ambulance_crew", "crew-1", H, body=same | {"status": "out"}, path=path), None)
    assert r["statusCode"] == 200 and json.loads(r["body"])["status"] == "out"
    assert store[AMB["sk"]]["status"] == "out" and store[AMB["sk"]]["updatedBy"] == "crew-1"

    edit = {"regNo": "UP 78 ZZ 0001", "type": AMB["type"], "status": "available"}
    assert app.handler(ev(ROUTE, "ambulance_crew", "crew-1", H, body=edit, path=path), None)["statusCode"] == 403
    new = {"hospitalId": H, "ambulanceId": "NEW1"}
    assert app.handler(ev(ROUTE, "ambulance_crew", "crew-1", H, body=same | {"status": "available"}, path=new),
                       None)["statusCode"] == 404
    assert app.handler(ev(ROUTE, "ambulance_crew", "crew-1", H, body=same | {"status": "available"},
                          path={"hospitalId": OTHER, "ambulanceId": "UP78AB1234"}), None)["statusCode"] == 403

    r = app.handler(ev("GET /hospitals/{hospitalId}/ambulances", "ambulance_crew", "crew-1", H, path={"hospitalId": H}),
                    None)
    assert r["statusCode"] == 200 and json.loads(r["body"])["items"][0]["status"] == "out"
