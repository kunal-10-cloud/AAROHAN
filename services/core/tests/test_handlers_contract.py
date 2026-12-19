"""Handler responses for listHospitals and createSos validate against the contract schemas (DynamoDB stubbed)."""
import importlib.util
import json
from pathlib import Path

import jsonschema
from test_contract import OPS, SPEC, success_schema

from aarohan_core.auth import issue_dev_token

SERVICES = Path(__file__).resolve().parents[2]
HOSPITAL = {"districtId": "UP-KNP", "hospitalId": "UP-KNP-H01", "name": "LLR", "type": "government",
            "lat": 26.4845, "lon": 80.3087, "isDemoData": True}
SNAP = {"hospitalId": "UP-KNP-H01", "sk": "latest", "lastShiftUpdate": "2026-12-19T14:05:00+05:30",
        "beds": {"general": {"occupied": 10, "free": 3}}, "icu": {"free": 1, "ventilatorsFree": 0},
        "oxygen": {"status": "ok", "cylindersFull": 1, "cylindersEmpty": 0, "concentrators": 0}}


def load(svc):
    spec = importlib.util.spec_from_file_location(f"{svc}_app", SERVICES / svc / "app.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def check(op_id, response):
    schema = {**success_schema(OPS[op_id]), "components": SPEC["components"]}
    jsonschema.Draft202012Validator(schema, format_checker=jsonschema.FormatChecker()).validate(json.loads(response["body"]))


def event(route, role, sub, body=None, query=None):
    return {"routeKey": route, "headers": {"authorization": "Bearer " + issue_dev_token(sub, role)},
            "queryStringParameters": query, "body": json.dumps(body) if body else None}


def test_list_hospitals_matches_contract(monkeypatch):
    app = load("hospitals")
    monkeypatch.setattr(app, "scan", lambda name: [HOSPITAL] if name == "Hospitals" else [SNAP])
    r = app.handler(event("GET /hospitals", "citizen", "u1", query={"lat": "26.47", "lon": "80.32"}), None)
    assert r["statusCode"] == 200
    check("listHospitals", r)
    assert app.handler(event("GET /hospitals", "citizen", "u1", query={}), None)["statusCode"] == 400
    assert app.handler({"routeKey": "GET /hospitals", "headers": {}}, None)["statusCode"] == 401


def test_create_sos_matches_contract(monkeypatch):
    app = load("sos")
    saved = []
    member = {"householdId": "h1", "sk": "member#M1", "nickname": "Papa", "relation": "father", "ageBand": "60-74",
              "conditions": []}
    monkeypatch.setattr(app, "get", lambda name, key: {"userId": "u1", "householdId": "h1"} if name == "Users" else member)
    monkeypatch.setattr(app, "scan", lambda name: [HOSPITAL] if name == "Hospitals" else [SNAP])
    monkeypatch.setattr(app, "put", lambda name, item, **kw: saved.append(item))
    monkeypatch.setattr(app, "publish", lambda *a: None)
    monkeypatch.setattr(app, "increment", lambda *a: 1)
    body = {"memberId": "M1", "type": "chestPain", "lat": 26.47, "lon": 80.32, "preciseLocation": False}
    r = app.handler(event("POST /sos", "citizen", "u1", body), None)
    assert r["statusCode"] == 201
    check("createSos", r)
    assert saved[0]["routedHospitalId"] == "UP-KNP-H01" and saved[0]["createdBy"] == "u1"
    assert app.handler(event("POST /sos", "hospital_staff", "s1", body), None)["statusCode"] == 403


def test_care_access_matches_contract(monkeypatch):
    app = load("households")
    items = [{"householdId": "h1", "sk": "meta", "ownerUserId": "u1", "districtId": "UP-KNP", "heating": "none"},
             {"householdId": "h1", "sk": "member#m1", "nickname": "Papa", "relation": "father", "ageBand": "60-74",
              "conditions": ["copd"]}]
    o2_low = SNAP | {"oxygen": SNAP["oxygen"] | {"status": "low"}}
    monkeypatch.setattr(app, "query", lambda name, pk_name, pk: items if name == "Households" else [])
    monkeypatch.setattr(app, "scan", lambda name: [HOSPITAL] if name == "Hospitals" else [o2_low])
    route = "GET /households/{householdId}/care-access"
    ev = event(route, "citizen", "u1") | {"pathParameters": {"householdId": "h1"}}
    r = app.handler(ev, None)
    assert r["statusCode"] == 200
    check("getCareAccess", r)
    assert json.loads(r["body"])["warnings"][0]["need"] in ("icu", "oxygen")
    assert app.handler(event(route, "citizen", "u2") | {"pathParameters": {"householdId": "h1"}}, None)["statusCode"] == 403
