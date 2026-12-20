"""C2: approval chain (Cedar), sign-up/approve handlers, notification recipients, idempotency, notifications API."""
import json

from test_handlers_contract import check, load

from aarohan_core import notify
from aarohan_core.auth import issue_dev_token
from aarohan_core.authz import is_allowed


def who(role, scope="", status="approved", sub="x"):
    return {"sub": sub, "role": role, "scopeId": scope, "status": status}


def can_approve(user, role, scope):
    return is_allowed(user, "approveAccount", "Account", "t", {"role": role, "scopeId": scope})


def test_approval_chain():
    sa = who("super_admin")
    for role, scope in [("hospital_admin", "UP-KNP-H01"), ("district_officer", "UP-KNP"), ("health_authority", "UP")]:
        assert can_approve(sa, role, scope)
    admin = who("hospital_admin", "UP-KNP-H01")
    assert can_approve(admin, "hospital_staff", "UP-KNP-H01")
    assert not can_approve(admin, "hospital_staff", "UP-KNP-H02")
    assert not can_approve(admin, "hospital_admin", "UP-KNP-H01")
    assert not can_approve(admin, "district_officer", "UP-KNP")
    assert not can_approve(who("hospital_admin", "UP-KNP-H01", "pending"), "hospital_staff", "UP-KNP-H01")
    assert not can_approve(who("hospital_staff", "UP-KNP-H01"), "hospital_staff", "UP-KNP-H01")


def ev(route, role, sub, scope="", status="approved", body=None, path=None):
    return {"routeKey": route, "headers": {"authorization": "Bearer " + issue_dev_token(sub, role, scope, status)},
            "pathParameters": path, "body": json.dumps(body) if body else None}


HOSPITALS = {"UP-KNP-H01": {"districtId": "UP-KNP", "hospitalId": "UP-KNP-H01", "name": "LLR Hallet"}}


def fake_users(monkeypatch, app, users):
    """Like DynamoDB: get returns a copy; put honours only_if=(attribute, value)."""
    def put(name, item, only_if=None, **kw):
        if only_if and users.get(item["userId"], {}).get(only_if[0]) != only_if[1]:
            return False
        users[item["userId"]] = dict(item)
        return True

    def get(name, key):  # copies, like DynamoDB
        if name == "Users":
            return dict(users[key["userId"]]) if key["userId"] in users else None
        return HOSPITALS.get(key["hospitalId"])

    monkeypatch.setattr(app, "get", get)
    monkeypatch.setattr(app, "put", put)
    monkeypatch.setattr(app, "scan", lambda name: list(users.values()))


def test_signup_pending_then_admin_approves(monkeypatch):
    app = load("accounts")
    users = {"c1": {"userId": "c1", "householdId": "h1"}}
    fake_users(monkeypatch, app, users)
    r = app.handler(ev("POST /accounts/signup", "citizen", "s2", status="new",
                       body={"role": "hospital_staff", "scopeId": "UP-KNP-H01", "name": "Sunita"}), None)
    assert r["statusCode"] == 201 and users["s2"]["status"] == "pending"
    check("signUp", r)
    r = app.handler(ev("POST /accounts/signup", "citizen", "c1", body={"role": "citizen", "name": "Ravi"}), None)
    assert users["c1"] == users["c1"] | {"status": "approved", "householdId": "h1"} and r["statusCode"] == 201
    assert app.handler(ev("POST /accounts/signup", "citizen", "c1", body={"role": "citizen", "name": "R"}), None)[
        "statusCode"] == 409
    bad = {"role": "hospital_staff", "scopeId": "UP-KNP", "name": "x"}
    assert app.handler(ev("POST /accounts/signup", "citizen", "s3", body=bad), None)["statusCode"] == 400
    unknown = {"role": "hospital_admin", "scopeId": "UP-KNP-H99", "name": "x"}
    r = app.handler(ev("POST /accounts/signup", "citizen", "s4", status="new", body=unknown), None)
    assert r["statusCode"] == 400 and "s4" not in users

    other = ev("GET /accounts/pending", "hospital_admin", "a2", "UP-KNP-H02")
    assert json.loads(app.handler(other, None)["body"]) == {"items": []}
    r = app.handler(ev("GET /accounts/pending", "hospital_admin", "a1", "UP-KNP-H01"), None)
    check("listPendingAccounts", r)
    assert [u["userId"] for u in json.loads(r["body"])["items"]] == ["s2"]
    assert app.handler(ev("POST /accounts/{userId}/approve", "hospital_admin", "a2", "UP-KNP-H02",
                          path={"userId": "s2"}), None)["statusCode"] == 403
    r = app.handler(ev("POST /accounts/{userId}/approve", "hospital_admin", "a1", "UP-KNP-H01", path={"userId": "s2"}), None)
    assert r["statusCode"] == 200 and users["s2"]["status"] == "approved" and users["s2"]["decidedBy"] == "a1"
    check("approveAccount", r)
    assert app.handler(ev("POST /accounts/{userId}/reject", "hospital_admin", "a1", "UP-KNP-H01",
                          path={"userId": "s2"}), None)["statusCode"] == 409


def test_super_admin_rejects_with_reason(monkeypatch):
    app = load("accounts")
    users = {"o1": {"userId": "o1", "name": "Amit", "role": "district_officer", "scopeId": "UP-LKO", "status": "pending"}}
    fake_users(monkeypatch, app, users)
    r = app.handler(ev("POST /accounts/{userId}/reject", "super_admin", "sa", path={"userId": "o1"},
                       body={"reason": "not verified"}), None)
    assert r["statusCode"] == 200 and users["o1"]["status"] == "rejected" and users["o1"]["reason"] == "not verified"
    check("rejectAccount", r)


USERS = [
    {"userId": "staff1", "role": "hospital_staff", "scopeId": "UP-KNP-H01", "status": "approved"},
    {"userId": "admin1", "role": "hospital_admin", "scopeId": "UP-KNP-H01", "status": "approved"},
    {"userId": "staffP", "role": "hospital_staff", "scopeId": "UP-KNP-H01", "status": "pending"},
    {"userId": "staff2", "role": "hospital_staff", "scopeId": "UP-KNP-H02", "status": "approved"},
    {"userId": "dio", "role": "district_officer", "scopeId": "UP-KNP", "status": "approved"},
    {"userId": "dio2", "role": "district_officer", "scopeId": "UP-LKO", "status": "approved"},
    {"userId": "auth", "role": "health_authority", "scopeId": "UP", "status": "approved"},
]
HOUSE = [{"householdId": "h1", "sk": "meta", "ownerUserId": "owner"},
         {"householdId": "h1", "sk": "contact#1", "userId": "cousin"},
         {"householdId": "h1", "sk": "member#m1", "linkedUserId": "son"},
         {"householdId": "h1", "sk": "member#m2", "linkedUserId": None}]


def test_recipient_rules():
    created = {"type": "sos.created", "payload": {"hospitalId": "UP-KNP-H01", "householdId": "h1", "createdBy": "son"}}
    assert notify.recipients(created, USERS, HOUSE) == {"staff1", "admin1", "owner", "cousin"}
    ack = {"type": "sos.acknowledged", "payload": {"householdId": "h1", "createdBy": "son"}}
    assert notify.recipients(ack, USERS, HOUSE) == {"owner", "cousin", "son"}
    surge = {"type": "surge.alert", "payload": {"hospitalId": "UP-KNP-H01"}}
    assert notify.recipients(surge, USERS, []) == {"staff1", "admin1", "dio", "auth"}


def test_same_event_twice_notifies_once(monkeypatch):
    stored, logged = {}, []

    def put(name, item, if_absent=None):
        key = (item["userId"], item["ts"])
        if key in stored:
            return False
        stored[key] = item
        return True

    monkeypatch.setattr(notify.channels, "put", put)
    monkeypatch.setattr(notify, "scan", lambda name: USERS)
    monkeypatch.setattr(notify, "query", lambda *a: [])
    monkeypatch.setitem(notify.channels.CHANNELS, "log", lambda u, n: logged.append(u["userId"]))
    event = {"type": "surge.alert", "payload": {"hospitalId": "UP-KNP-H01"}, "ts": "2026-12-19T08:00:00+05:30",
             "idempotencyKey": "surge#UP-KNP-H01#2026-12-19"}
    assert notify.handle(event) == 4 and notify.handle(event) == 0
    assert sorted(logged) == ["admin1", "auth", "dio", "staff1"]


def test_notifications_api(monkeypatch):
    app = load("notify")
    items = [{"userId": "u1", "ts": "ts#a#n1", "notificationId": "n1", "type": "surge.alert", "title": "t", "body": "b",
              "link": "/hospital", "read": False, "createdAt": "2026-12-19T08:00:00+05:30", "expiresAt": 1}]
    monkeypatch.setattr(app, "query", lambda *a: items)
    r = app.handler(ev("GET /notifications", "hospital_staff", "u1", "UP-KNP-H01"), None)
    check("listNotifications", r)
    assert json.loads(r["body"])["unread"] == 1
    path = {"notificationId": "nope"}
    assert app.handler(ev("POST /notifications/{notificationId}/read", "citizen", "u1", path=path), None)[
        "statusCode"] == 404
    saved = []
    monkeypatch.setattr(app, "put", lambda name, item, **kw: saved.append(item))
    sub = {"endpoint": "https://push.example/abc", "keys": {"p256dh": "k", "auth": "a"}}
    assert app.handler(ev("POST /me/push-subscriptions", "citizen", "u1", body=sub), None)["statusCode"] == 204
    assert saved[0]["endpointHash"] and saved[0]["userId"] == "u1"
    assert app.handler(ev("POST /me/push-subscriptions", "citizen", "u1", body={"endpoint": "x"}), None)["statusCode"] == 400


def test_decided_window_authz_and_order(monkeypatch):
    from datetime import datetime, timedelta

    from aarohan_core.ingest import IST
    app = load("accounts")
    now = datetime.now(IST)
    at = lambda h: (now - timedelta(hours=h)).isoformat(timespec="seconds")  # noqa: E731
    users = {
        "old": {"userId": "old", "name": "Old", "role": "hospital_staff", "scopeId": "UP-KNP-H01", "status": "approved", "decidedAt": at(80)},
        "s1": {"userId": "s1", "name": "S1", "role": "hospital_staff", "scopeId": "UP-KNP-H01", "status": "rejected", "decidedAt": at(2), "reason": "no"},
        "s2": {"userId": "s2", "name": "S2", "role": "hospital_staff", "scopeId": "UP-KNP-H01", "status": "approved", "decidedAt": at(30)},
        "o1": {"userId": "o1", "name": "O1", "role": "district_officer", "scopeId": "UP-LKO", "status": "approved", "decidedAt": at(1)},
        "p1": {"userId": "p1", "name": "P1", "role": "hospital_staff", "scopeId": "UP-KNP-H01", "status": "pending"},
    }
    fake_users(monkeypatch, app, users)

    def get(role, sub, scope="", hours=None):
        e = ev("GET /accounts/decided", role, sub, scope) | {"queryStringParameters": {"hours": hours} if hours else None}
        return app.handler(e, None)

    r = get("super_admin", "sa")
    check("listDecidedAccounts", r)
    assert [u["userId"] for u in json.loads(r["body"])["items"]] == ["o1", "s1", "s2"]  # newest first, 80 h old left out
    assert [u["userId"] for u in json.loads(get("super_admin", "sa", hours="100")["body"])["items"]] == ["o1", "s1", "s2", "old"]
    # Hospital admin sees only decisions about its own staff; other hospitals and staff see nothing.
    assert [u["userId"] for u in json.loads(get("hospital_admin", "a1", "UP-KNP-H01")["body"])["items"]] == ["s1", "s2"]
    assert json.loads(get("hospital_admin", "a2", "UP-KNP-H02")["body"]) == {"items": []}
    assert json.loads(get("hospital_staff", "x", "UP-KNP-H01")["body"]) == {"items": []}
    for bad in ("0", "721", "abc", "-5"):
        assert get("super_admin", "sa", hours=bad)["statusCode"] == 400
