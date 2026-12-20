"""Medical documents per member: real PDF/JPEG/PNG only, size-capped, owner only, removed with the member."""
import base64
import json
from decimal import Decimal

import pytest
from test_c2 import ev
from test_handlers_contract import check, load

from aarohan_core.documents import MAX_BYTES, check_document

PDF = base64.b64encode(b"%PDF-1.4 report").decode()
META = {"householdId": "h1", "sk": "meta", "ownerUserId": "u1", "districtId": "UP-LKO", "heating": "none"}
MEMBER = {"householdId": "h1", "sk": "member#m1", "nickname": "Priya", "relation": "self", "ageBand": "18-59",
          "conditions": ["asthma"], "linkedUserId": None}


def test_check_document():
    meta, _ = check_document({"memberId": "m1", "name": " cbc.pdf ", "contentType": "application/pdf", "data": PDF})
    assert meta == {"memberId": "m1", "name": "cbc.pdf", "contentType": "application/pdf", "size": 15}
    for bad in ({"memberId": "m1", "name": "x", "contentType": "image/png", "data": PDF},  # not really a PNG
                {"memberId": "m1", "name": "x", "contentType": "text/html", "data": PDF},
                {"memberId": "m1", "name": "x", "contentType": "application/pdf", "data": "%%%"},
                {"memberId": "m1", "name": "x", "contentType": "application/pdf",
                 "data": base64.b64encode(b"%PDF" + b"0" * MAX_BYTES).decode()},
                {"memberId": "m1", "name": "", "contentType": "application/pdf", "data": PDF},
                {"memberId": "m1", "name": "x", "contentType": "application/pdf", "data": PDF, "extra": 1}):
        with pytest.raises(ValueError):
            check_document(bad)


@pytest.fixture
def app(monkeypatch):
    mod = load("households")
    db = {"Households": {"meta": META, "member#m1": MEMBER}, "Documents": {}}

    def query(name, k, v, sk_between=None, sk_name="ts"):
        assert not sk_between or sk_name == "sk"  # Households/Documents sort keys are named sk
        items = db[name].values()
        return [i for i in items if not sk_between or sk_between[0] <= i["sk"] <= sk_between[1]]

    monkeypatch.setattr(mod, "query", query)
    monkeypatch.setattr(mod, "get", lambda name, key: db[name].get(key["sk"]))
    def put(name, item, **kw):  # DynamoDB hands numbers back as Decimal
        db[name][item["sk"]] = {k: Decimal(v) if type(v) is int else v for k, v in item.items()}

    monkeypatch.setattr(mod, "put", put)
    monkeypatch.setattr(mod, "delete", lambda name, key: db[name].pop(key["sk"], None))
    mod.db = db
    return mod


def call(app, route, sub="u1", body=None, **path):
    return app.handler(ev(route, "citizen", sub, body=body, path={"householdId": "h1", **path}), None)


def test_upload_list_get_delete(app):
    up = {"memberId": "m1", "name": "cbc.pdf", "contentType": "application/pdf", "data": PDF}
    r = call(app, "POST /households/{householdId}/documents", body=up)
    assert r["statusCode"] == 201, r
    check("uploadDocument", r)
    doc_id = json.loads(r["body"])["documentId"]

    r = call(app, "GET /households/{householdId}/documents")
    check("listDocuments", r)
    items = json.loads(r["body"])["items"]
    assert [d["name"] for d in items] == ["cbc.pdf"] and "data" not in items[0]

    r = call(app, "GET /households/{householdId}/documents/{documentId}", documentId=doc_id)
    check("getDocument", r)
    assert json.loads(r["body"])["data"] == PDF

    assert call(app, "GET /households/{householdId}/documents", sub="someone-else")["statusCode"] == 403
    assert call(app, "DELETE /households/{householdId}/documents/{documentId}", documentId=doc_id)["statusCode"] == 204
    assert app.db["Documents"] == {}


def test_unknown_member_and_removing_a_member_removes_their_documents(app):
    up = {"memberId": "nobody", "name": "x.pdf", "contentType": "application/pdf", "data": PDF}
    assert call(app, "POST /households/{householdId}/documents", body=up)["statusCode"] == 404
    call(app, "POST /households/{householdId}/documents", body=up | {"memberId": "m1"})
    assert len(app.db["Documents"]) == 2  # metadata + file
    assert call(app, "DELETE /households/{householdId}/members/{memberId}", memberId="m1")["statusCode"] == 204
    assert app.db["Documents"] == {}
