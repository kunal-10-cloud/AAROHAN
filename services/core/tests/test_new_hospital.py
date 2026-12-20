"""'My hospital is not listed': a hospital admin signs up with a new hospital; it is created only on approval."""
import json

import pytest
from test_c2 import ev
from test_handlers_contract import check, load

from aarohan_core.accounts import check_signup

NEW = {"name": "Shanti Nursing Home", "districtId": "UP-KNP", "lat": 26.45, "lon": 80.33}


def test_check_signup_new_hospital_only_for_admins():
    d = check_signup({"role": "hospital_admin", "scopeId": "", "name": "Asha", "newHospital": NEW})
    assert d["newHospital"] == NEW and d["scopeId"] == ""
    for bad in (
        {"role": "hospital_staff", "scopeId": "", "name": "A", "newHospital": NEW},  # staff join existing hospitals
        {"role": "hospital_admin", "scopeId": "UP-KNP-H01", "name": "A", "newHospital": NEW},  # one or the other
        {"role": "hospital_admin", "scopeId": "", "name": "A", "newHospital": NEW | {"districtId": "kanpur"}},
        {"role": "hospital_admin", "scopeId": "", "name": "A", "newHospital": NEW | {"name": "x"}},
        {"role": "hospital_admin", "scopeId": "", "name": "A", "newHospital": NEW | {"lat": 51.5}},  # outside India
        {"role": "hospital_admin", "scopeId": "", "name": "A", "newHospital": NEW | {"extra": 1}},
    ):
        with pytest.raises(ValueError):
            check_signup(bad)


def fake_tables(monkeypatch, app, hospitals):
    users = {}

    def put(name, item, if_absent=None, only_if=None):
        if name == "Users":
            if only_if and users.get(item["userId"], {}).get(only_if[0]) != only_if[1]:
                return False
            users[item["userId"]] = dict(item)
            return True
        if if_absent and item["hospitalId"] in hospitals:
            return False
        hospitals[item["hospitalId"]] = item
        return True

    def get(name, key):  # copies, like DynamoDB
        if name == "Users":
            return dict(users[key["userId"]]) if key["userId"] in users else None
        return hospitals.get(key["hospitalId"])

    monkeypatch.setattr(app, "get", get)
    monkeypatch.setattr(app, "put", put)
    monkeypatch.setattr(app, "query", lambda name, key, value, *a: [h for h in hospitals.values()
                                                                    if h["districtId"] == value])
    monkeypatch.setattr(app, "scan", lambda name: list(users.values()))
    return users


def test_new_hospital_is_created_with_the_next_free_id_on_approval(monkeypatch):
    app = load("accounts")
    hospitals = {h: {"districtId": "UP-KNP", "hospitalId": h, "name": h} for h in ("UP-KNP-H01", "UP-KNP-H02")}
    users = fake_tables(monkeypatch, app, hospitals)
    body = {"role": "hospital_admin", "scopeId": "", "name": "Asha", "newHospital": NEW}
    r = app.handler(ev("POST /accounts/signup", "citizen", "a9", status="new", body=body), None)
    assert r["statusCode"] == 201 and len(hospitals) == 2  # nothing public until approved
    check("signUp", r)

    pending = json.loads(app.handler(ev("GET /accounts/pending", "super_admin", "sa"), None)["body"])["items"]
    assert pending[0]["newHospital"]["name"] == NEW["name"]

    r = app.handler(ev("POST /accounts/{userId}/approve", "super_admin", "sa", path={"userId": "a9"}), None)
    assert r["statusCode"] == 200
    check("approveAccount", r)
    h = hospitals["UP-KNP-H03"]
    assert h["name"] == NEW["name"] and (h["lat"], h["lon"]) == (26.45, 80.33) and h["type"] == "hospital"
    assert users["a9"]["scopeId"] == "UP-KNP-H03" and "newHospital" not in users["a9"]


def test_a_second_approval_of_the_same_sign_up_creates_no_second_hospital(monkeypatch):
    """Double click / two admins at once: both read 'pending', only the first decision may create the hospital."""
    app = load("accounts")
    hospitals = {}
    users = fake_tables(monkeypatch, app, hospitals)
    app.handler(ev("POST /accounts/signup", "citizen", "a9", status="new",
                   body={"role": "hospital_admin", "scopeId": "", "name": "Asha", "newHospital": NEW}), None)
    stale = dict(users["a9"])  # what the second request read before the first one wrote
    approve = ev("POST /accounts/{userId}/approve", "super_admin", "sa", path={"userId": "a9"})
    assert app.handler(approve, None)["statusCode"] == 200
    get = app.get
    app.get = lambda name, key: dict(stale) if name == "Users" else get(name, key)
    assert app.handler(approve, None)["statusCode"] == 409
    assert list(hospitals) == ["UP-KNP-H01"] and users["a9"]["scopeId"] == "UP-KNP-H01"


def test_new_hospital_in_an_unknown_district_is_refused(monkeypatch):
    app = load("accounts")
    fake_tables(monkeypatch, app, {})
    body = {"role": "hospital_admin", "scopeId": "", "name": "Asha", "newHospital": NEW | {"districtId": "ZZ-ZZZ"}}
    assert app.handler(ev("POST /accounts/signup", "citizen", "a9", status="new", body=body), None)["statusCode"] == 400


def test_rejecting_creates_nothing(monkeypatch):
    app = load("accounts")
    hospitals = {}
    fake_tables(monkeypatch, app, hospitals)
    body = {"role": "hospital_admin", "scopeId": "", "name": "Asha", "newHospital": NEW}
    app.handler(ev("POST /accounts/signup", "citizen", "a9", status="new", body=body), None)
    r = app.handler(ev("POST /accounts/{userId}/reject", "super_admin", "sa", path={"userId": "a9"}), None)
    assert r["statusCode"] == 200 and hospitals == {}
