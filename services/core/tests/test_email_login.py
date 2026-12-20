"""Email + password sign-up and sign-in (demo auth, D-49): passwords hashed, roles come from the Users item."""
import json

import jwt
import pytest
from test_handlers_contract import check, load

from aarohan_core.auth import DEV_SECRET
from aarohan_core.passwords import hash_password, verify_password


def test_password_hash_round_trip_and_salted():
    h = hash_password("winter-2026")
    assert verify_password("winter-2026", h) and not verify_password("winter-2027", h)
    assert "winter-2026" not in h and hash_password("winter-2026") != h  # salted


@pytest.fixture
def app(monkeypatch):
    mod = load("devlogin")
    db = {"Users": {}, "Credentials": {}}

    def put(name, item, if_absent=None):
        assert name == "Credentials"  # sign-in never writes Users
        if if_absent and item["email"] in db[name]:
            return False
        db[name][item["email"]] = item
        return True

    monkeypatch.setattr(mod, "get", lambda name, key: db[name].get(next(iter(key.values()))))
    monkeypatch.setattr(mod, "put", put)
    mod.users, mod.creds = db["Users"], db["Credentials"]
    return mod


def call(app, route, body):
    return app.handler({"routeKey": route, "body": json.dumps(body)}, None)


def claims(r):
    return jwt.decode(json.loads(r["body"])["token"], DEV_SECRET, algorithms=["HS256"])


def test_register_then_sign_in(app):
    r = call(app, "POST /auth/register", {"email": " Asha@Example.com ", "password": "winter-2026"})
    assert r["statusCode"] == 201
    check("registerWithEmail", r)
    sub = claims(r)["sub"]
    assert claims(r)["role"] == "citizen" and sub.startswith("u-")
    stored = app.creds["asha@example.com"]
    assert stored["sub"] == sub and "winter-2026" not in json.dumps(stored)

    r = call(app, "POST /auth/login", {"email": "asha@example.com", "password": "winter-2026"})
    assert r["statusCode"] == 200 and claims(r)["sub"] == sub
    check("loginWithEmail", r)
    assert json.loads(r["body"])["signedUp"] is False


def test_sign_in_carries_the_approved_role(app):
    call(app, "POST /auth/register", {"email": "nurse@example.com", "password": "winter-2026"})
    sub = app.creds["nurse@example.com"]["sub"]
    app.users[sub] = {"userId": sub, "role": "hospital_staff", "scopeId": "UP-KNP-H01", "status": "pending"}
    r = call(app, "POST /auth/login", {"email": "nurse@example.com", "password": "winter-2026"})
    assert claims(r)["role"] == "citizen" and json.loads(r["body"])["signedUp"] is True  # pending: status page

    app.users[sub]["status"] = "approved"
    c = claims(call(app, "POST /auth/login", {"email": "nurse@example.com", "password": "winter-2026"}))
    assert (c["role"], c["scopeId"], c["sub"]) == ("hospital_staff", "UP-KNP-H01", sub)


def test_rejections(app):
    assert call(app, "POST /auth/register", {"email": "a@example.com", "password": "winter-2026"})["statusCode"] == 201
    assert call(app, "POST /auth/register", {"email": "A@example.com", "password": "other-pass"})["statusCode"] == 409
    for bad in ({"email": "not-an-email", "password": "winter-2026"}, {"email": "b@example.com", "password": "short"},
                {"email": "b@example.com", "password": "x" * 129}, {"email": "b@example.com"},
                {"email": "b@example.com", "password": "winter-2026", "role": "super_admin"}):
        assert call(app, "POST /auth/register", bad)["statusCode"] == 400, bad
    # same answer for an unknown email and a wrong password
    for body in ({"email": "a@example.com", "password": "wrong-pass"}, {"email": "nobody@example.com", "password": "x" * 8}):
        r = call(app, "POST /auth/login", body)
        assert r["statusCode"] == 401 and json.loads(r["body"])["error"] == "wrong email or password"
