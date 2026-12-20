import importlib.util
import json
import pathlib

import pytest

from aarohan_core import auth
from aarohan_core.authz import is_allowed


def event(token):
    return {"headers": {"authorization": f"Bearer {token}"}}


def test_dev_token_round_trip():
    tok = auth.issue_dev_token("staff-1", "hospital_staff", "UP-KNP-H01")
    assert auth.identity(event(tok)) == {"sub": "staff-1", "role": "hospital_staff", "scopeId": "UP-KNP-H01",
                                         "status": "approved"}


def test_tampered_or_missing_token_rejected():
    tok = auth.issue_dev_token("c1", "citizen")
    with pytest.raises(auth.Unauthorized):
        auth.identity(event(tok[:-2] + "xx"))
    with pytest.raises(auth.Unauthorized):
        auth.identity({"headers": {}})


def test_unknown_role_refused():
    with pytest.raises(ValueError):
        auth.issue_dev_token("x", "god")


HOSPITAL = {"hospitalId": "UP-KNP-H01", "districtId": "UP-KNP", "stateId": "UP"}


def user(role, scope="", status="approved", sub="u1"):
    return {"sub": sub, "role": role, "scopeId": scope, "status": status}


@pytest.mark.parametrize("who, action, allowed", [
    (user("citizen"), "updateCapacity", False),                       # citizen gets 403 on hospital APIs
    (user("hospital_staff", "UP-KNP-H01"), "updateCapacity", True),
    (user("hospital_staff", "UP-LKO-H01"), "updateCapacity", False),  # other hospital
    (user("hospital_staff", "UP-KNP-H01", "pending"), "updateCapacity", False),
    (user("hospital_admin", "UP-KNP-H01"), "ackSos", True),
    (user("district_officer", "UP-KNP"), "readSos", True),
    (user("district_officer", "UP-KNP"), "updateCapacity", False),    # read-only
    (user("health_authority", "UP"), "readCapacity", True),
    (user("health_authority", "BR"), "readCapacity", False),
])
def test_hospital_permissions(who, action, allowed):
    assert is_allowed(who, action, "Hospital", "UP-KNP-H01", HOSPITAL) is allowed


def test_household_owner_only():
    assert is_allowed(user("citizen", sub="c1"), "writeHousehold", "Household", "hh1", {"ownerId": "c1"})
    assert not is_allowed(user("citizen", sub="c2"), "readHousehold", "Household", "hh1", {"ownerId": "c1"})


def test_crafted_id_cannot_break_out():
    assert not is_allowed(user("citizen", sub='x" , y'), "updateCapacity", "Hospital", "UP-KNP-H01", HOSPITAL)


def test_dev_login_handler():
    path = pathlib.Path(__file__).parents[2] / "devlogin" / "app.py"
    spec = importlib.util.spec_from_file_location("devlogin", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    ok = mod.handler({"queryStringParameters": {"role": "citizen", "sub": "c1"}}, None)
    assert ok["statusCode"] == 200 and auth.identity(event(json.loads(ok["body"])["token"]))["sub"] == "c1"
    assert mod.handler({"queryStringParameters": {"role": "nope"}}, None)["statusCode"] == 400


def test_identity_reads_authorization_header_in_any_case():
    from aarohan_core.auth import identity, issue_dev_token
    t = issue_dev_token("u1", "citizen")
    assert identity({"headers": {"Authorization": f"Bearer {t}"}})["sub"] == "u1"  # sam local (Flask) title-cases
