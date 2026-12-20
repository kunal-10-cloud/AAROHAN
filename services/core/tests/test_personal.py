"""Medical records, member history, /air, place (home vs district) and rules-only recommendations (no network)."""
import base64
import json

import pytest
from test_handlers_contract import check, event, load

from aarohan_core import air
from aarohan_core.records import MAX_BYTES, TooLarge, check_record, parse_suggestions

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
READINGS = [{"districtId": "UP-KNP", "ts": f"2026-12-20T{h:02d}:00:00+05:30", "aqiIn": 306 if h == 9 else 150,
             "pm25": 90.0, "tempC": 8.0, "windKmh": 6.0, "windChillC": 7.0 if h == 6 else 9.0,
             "visibilityM": 1500.0} for h in range(24)]
META = {"householdId": "h1", "sk": "meta", "ownerUserId": "u1", "districtId": "UP-KNP", "heating": "none"}
DADI = {"householdId": "h1", "sk": "member#M1", "nickname": "Dadi", "relation": "mother", "ageBand": "75+",
        "conditions": ["copd"]}


def rec(ctype="application/pdf", data=PDF, **kw):
    return {"fileName": "r.pdf", "contentType": ctype, "dataBase64": base64.b64encode(data).decode()} | kw


def test_record_validation():
    assert check_record(rec()) == PDF
    with pytest.raises(ValueError, match="does not match"):
        check_record(rec("image/png"))  # PDF bytes declared as PNG
    with pytest.raises(ValueError, match="contentType"):
        check_record(rec("text/plain"))
    with pytest.raises(ValueError, match="base64"):
        check_record(rec() | {"dataBase64": "not base64!!"})
    with pytest.raises(TooLarge):
        check_record(rec(data=b"%PDF-" + b"0" * MAX_BYTES))


def test_suggestions_keep_only_enum_conditions_with_quotes():
    out = parse_suggestions('ok {"conditions": ["copd", "cancer", "asthma"], "evidence": ['
                            '{"condition": "copd", "quote": "Known case of COPD"}, {"condition": "cancer", "quote": "x"}]}')
    assert out == {"conditions": ["copd"], "evidence": [{"condition": "copd", "quote": "Known case of COPD"}]}


@pytest.fixture
def households(monkeypatch, tmp_path):
    app = load("households")
    rows = {i["sk"]: i for i in (META, DADI)}
    monkeypatch.setattr(app, "query", lambda name, pk_name, pk: list(rows.values()))
    monkeypatch.setattr(app, "get", lambda name, key: rows.get(key["sk"]))
    monkeypatch.setattr(app, "put", lambda name, item, **kw: rows.__setitem__(item["sk"], item))
    monkeypatch.setattr(app, "delete", lambda name, key: rows.pop(key["sk"]))
    files = {}
    monkeypatch.setattr(app, "save", lambda key, data, ct: files.__setitem__(key, data))
    monkeypatch.setattr(app, "remove", lambda key: files.pop(key))
    app.rows, app.files = rows, files
    return app


def _ev(route, sub="u1", role="citizen", body=None, **path):
    return event(route, role, sub, body) | {"pathParameters": {"householdId": "h1", "memberId": "M1"} | path}


RECS = "/households/{householdId}/members/{memberId}/records"


def test_upload_list_delete_and_suggestions_never_applied(households, monkeypatch):
    class LLM:
        def converse(self, system, messages, tools):
            assert "document" in messages[0]["content"][0]
            return {"output": {"message": {"content": [{"text": json.dumps(
                {"conditions": ["copd", "hypertension"], "evidence": [
                    {"condition": "copd", "quote": "Known case of COPD"},
                    {"condition": "hypertension", "quote": "BP 152/94"}]})}]}}}

    monkeypatch.setattr(households, "get_llm", lambda: LLM())
    r = households.handler(_ev("POST " + RECS, body=rec()), None)
    assert r["statusCode"] == 201
    check("uploadMedicalRecord", r)
    out = json.loads(r["body"])
    assert out["status"] == "readyForReview" and out["suggestions"]["conditions"] == ["copd", "hypertension"]
    assert households.rows["member#M1"]["conditions"] == ["copd"]  # never applied
    assert list(households.files.values()) == [PDF]

    r = households.handler(_ev("GET " + RECS), None)
    check("listMedicalRecords", r)

    patched = households.handler(_ev("PATCH /households/{householdId}/members/{memberId}", body={
        "nickname": "Dadi", "relation": "mother", "ageBand": "75+", "conditions": ["copd", "hypertension"],
        "history": {"answered": True, "sources": ["records"], "otherNote": "x" * 120}}), None)
    assert patched["statusCode"] == 200
    check("updateMember", patched)
    assert json.loads(patched["body"])["recordCount"] == 1

    rid = out["recordId"]
    assert households.handler(_ev("DELETE " + RECS + "/{recordId}", recordId=rid), None)["statusCode"] == 204
    assert households.files == {}
    assert households.handler(_ev("DELETE " + RECS + "/{recordId}", recordId=rid), None)["statusCode"] == 404


def test_upload_local_is_stored_and_errors(households, monkeypatch):
    monkeypatch.setattr(households, "get_llm", lambda: None)
    out = json.loads(households.handler(_ev("POST " + RECS, body=rec()), None)["body"])
    assert out["status"] == "stored" and out["suggestions"] is None
    assert households.handler(_ev("POST " + RECS, body=rec("image/jpeg")), None)["statusCode"] == 400
    big = rec(data=b"%PDF-" + b"0" * MAX_BYTES)
    assert households.handler(_ev("POST " + RECS, body=big), None)["statusCode"] == 413
    bad_note = {"nickname": "Dadi", "relation": "mother", "ageBand": "75+", "conditions": [],
                "history": {"answered": True, "otherNote": "x" * 121}}
    assert households.handler(_ev("PATCH /households/{householdId}/members/{memberId}", body=bad_note),
                              None)["statusCode"] == 400


def test_records_owner_only(households):
    for sub, role in (("u2", "citizen"), ("s1", "hospital_staff")):
        assert households.handler(_ev("GET " + RECS, sub, role), None)["statusCode"] == 403
        assert households.handler(_ev("POST " + RECS, sub, role, rec()), None)["statusCode"] == 403


@pytest.fixture
def saathi(monkeypatch):
    app = load("saathi")
    monkeypatch.setattr(app, "query", lambda name, *a: READINGS if name == "Readings" else app.items)
    app.items = [META, DADI]
    return app


def _recs(app, lang="en"):
    ev = event("GET /households/{householdId}/recommendations", "citizen", "u1", query={"lang": lang})
    r = app.handler(ev | {"pathParameters": {"householdId": "h1"}}, None)
    assert r["statusCode"] == 200
    check("getRecommendations", r)
    return json.loads(r["body"])


def test_recommendations_general_vs_personalised(saathi):
    out = _recs(saathi)
    assert out["place"]["source"] == "district" and out["place"]["aqiNow"] == 150
    m = out["members"][0]
    assert not m["personalised"]
    assert not any("copd" in i["basis"] for i in m["items"])  # unconfirmed conditions are not used
    saathi.items = [META, DADI | {"history": {"answered": True}}]
    m = _recs(saathi, "hi")["members"][0]
    assert m["personalised"]
    inhaler = next(i for i in m["items"] if "copd" in i["basis"])
    assert "AQI 306 on Sun" in inhaler["basis"] and "इनहेलर" in inhaler["text"]


def test_place_home_uses_cell_readings(saathi, monkeypatch):
    home = [r | {"aqiIn": 99} for r in READINGS]
    monkeypatch.setattr(air, "cell_readings", lambda lat, lon, now: (home, "2026-12-20T00:00:00+05:30"))
    saathi.items = [META | {"lat": 26.47, "lon": 80.32}, DADI]
    assert _recs(saathi)["place"] == {"source": "home", "lat": 26.47, "lon": 80.32, "aqiNow": 99}
    monkeypatch.setattr(air, "cell_readings", lambda *a: 1 / 0)  # Open-Meteo down -> district fallback
    assert _recs(saathi)["place"]["source"] == "district"


def test_air_at_point(monkeypatch):
    app = load("risk")
    monkeypatch.setattr(air, "cell_readings", lambda lat, lon, now: (READINGS, "2026-12-20T00:00:00+05:30"))
    r = app.handler(event("GET /air", "citizen", "u1", query={"lat": "26.47", "lon": "80.32"}), None)
    assert r["statusCode"] == 200
    check("getAirAtPoint", r)
    assert json.loads(r["body"])["lat"] == 26.5
    assert app.handler(event("GET /air", "citizen", "u1", query={"lat": "50", "lon": "80"}), None)["statusCode"] == 400
