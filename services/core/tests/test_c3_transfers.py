"""C3: logistics validation, transfer ranking/reservation, and hospitals handler routes against the contract."""
from datetime import datetime

import pytest
from test_handlers_contract import HOSPITAL, SNAP, check, event, load

from aarohan_core.auth import issue_dev_token
from aarohan_core.hospitals import candidates, check_shift_update, check_transfer, reserve

NOW = datetime.fromisoformat("2026-12-19T15:00:00+05:30")
NEAR = HOSPITAL | {"hospitalId": "UP-KNP-H02", "name": "Near", "lat": 26.49, "lon": 80.31}
FAR = HOSPITAL | {"hospitalId": "UP-KNP-H03", "name": "Far", "lat": 26.70, "lon": 80.31}
SHIFT = {k: SNAP[k] for k in ("beds", "icu", "oxygen")} | {"shift": "evening"}


def test_shift_update_accepts_optional_logistics():
    assert check_shift_update(dict(SHIFT))
    full = SHIFT | {"staffOnDuty": {"er": {"doctors": 2, "nurses": 5}}, "blood": {"O+": 4}, "supplies": {"blankets": 9}}
    assert check_shift_update(full)
    for bad in ({"blood": {"Z+": 1}}, {"supplies": {"gold": 1}}, {"staffOnDuty": {"er": {"doctors": -1, "nurses": 0}}}):
        with pytest.raises(ValueError):
            check_shift_update(SHIFT | bad)


def test_candidates_rank_by_score_and_skip_self_far_and_full():
    stale = SNAP | {"lastShiftUpdate": "2026-12-18T01:00:00+05:30"}
    snaps = {"UP-KNP-H01": SNAP, "UP-KNP-H02": stale, "UP-KNP-H03": SNAP}
    rows = candidates(HOSPITAL, [HOSPITAL, NEAR, FAR], snaps, "general", NOW)
    assert [r["hospitalId"] for r in rows] == ["UP-KNP-H03", "UP-KNP-H02"]  # fresh beats near-but-stale
    assert candidates(HOSPITAL, [HOSPITAL, NEAR], {"UP-KNP-H02": SNAP | {"icu": {"free": 0, "ventilatorsFree": 0}}},
                      "icu", NOW) == []
    crit = SNAP | {"oxygen": SNAP["oxygen"] | {"status": "critical"}}
    assert candidates(HOSPITAL, [HOSPITAL, NEAR], {"UP-KNP-H02": crit}, "oxygen", NOW) == []


def test_reserve_and_release():
    held = reserve(SNAP, "general", 1)
    assert held["beds"]["general"] == {"occupied": 10, "free": 2, "reserved": 1} and SNAP["beds"]["general"]["free"] == 3
    assert reserve(held, "general", -1)["beds"]["general"] == {"occupied": 10, "free": 3, "reserved": 0}
    assert reserve(held, "general", -1, arrived=True)["beds"]["general"] == {"occupied": 11, "free": 2, "reserved": 0}
    with pytest.raises(ValueError):
        reserve(SNAP | {"icu": {"free": 0, "ventilatorsFree": 0}}, "icu", 1)


def test_check_transfer():
    ok = {"toHospitalId": "UP-KNP-H02", "ageBand": "60-74", "need": "icu", "urgency": "critical"}
    assert check_transfer(dict(ok))
    for bad in ({"need": "ventilator"}, {"toHospitalId": "x"}, {"name": "Ram"}):
        with pytest.raises(ValueError):
            check_transfer(ok | bad)


def test_transfer_flow_matches_contract(monkeypatch):
    app = load("hospitals")
    db = {("Hospitals", "UP-KNP-H01"): HOSPITAL, ("Hospitals", "UP-KNP-H02"): NEAR,
          ("HospitalSnapshot", "UP-KNP-H02"): dict(SNAP, hospitalId="UP-KNP-H02")}

    def get(name, key):
        return db.get((name, key.get("hospitalId") or key.get("transferId")))

    def put(name, item, **kw):
        db[(name, item.get("transferId") or item["hospitalId"])] = item

    monkeypatch.setattr(app, "get", get)
    monkeypatch.setattr(app, "put", put)
    monkeypatch.setattr(app, "transact_put", lambda writes: [put(n, i) for n, i in writes])
    monkeypatch.setattr(app, "scan", lambda name: [HOSPITAL, NEAR] if name == "Hospitals" else
                        [db[("HospitalSnapshot", "UP-KNP-H02")]])
    sender, receiver = ("s1", "UP-KNP-H01"), ("s2", "UP-KNP-H02")

    def call(route, who, body=None, path=None, query=None):
        e = event(route, "hospital_staff", who[0], body, query)
        e["headers"]["authorization"] = "Bearer " + issue_dev_token(who[0], "hospital_staff", who[1])
        return app.handler(e | {"pathParameters": path or {}}, None)

    r = call("GET /hospitals/{hospitalId}/transfer-candidates", sender, path={"hospitalId": "UP-KNP-H01"},
             query={"need": "general"})
    assert r["statusCode"] == 200, r
    check("getTransferCandidates", r)
    r = call("POST /transfers", sender, {"toHospitalId": "UP-KNP-H02", "ageBand": "60-74", "need": "general",
                                         "urgency": "urgent"})
    assert r["statusCode"] == 201, r
    check("createTransfer", r)
    tid = {"transferId": next(k[1] for k in db if k[0] == "Transfers")}
    assert call("POST /transfers/{transferId}/accept", sender, {}, tid)["statusCode"] == 403
    r = call("POST /transfers/{transferId}/accept", receiver, {"bedReadyAt": "16:00"}, tid)
    check("acceptTransfer", r)
    assert db[("HospitalSnapshot", "UP-KNP-H02")]["beds"]["general"]["reserved"] == 1
    assert call("POST /transfers/{transferId}/reject", receiver, {"reason": "noBed"}, tid)["statusCode"] == 409
    r = call("POST /transfers/{transferId}/status", sender, {"status": "cancelled"}, tid)
    check("updateTransferStatus", r)
    assert db[("HospitalSnapshot", "UP-KNP-H02")]["beds"]["general"] == {"occupied": 10, "free": 3, "reserved": 0}
    assert [h["status"] for h in db[("Transfers", tid["transferId"])]["history"]] == ["requested", "accepted", "cancelled"]


def test_list_shift_updates_matches_contract(monkeypatch):
    app = load("hospitals")
    row = {"hospitalId": "UP-KNP-H01", "ts": "ts#2026-12-19T08:00:00+05:30#full", "shift": "morning",
           "values": SHIFT, "userId": "s1", "isSynthetic": True}
    seen = []
    monkeypatch.setattr(app, "query", lambda name, pk, v, between: seen.append(between) or [row])
    ev = event("GET /hospitals/{hospitalId}/updates", "hospital_staff", "s1")
    ev["pathParameters"] = {"hospitalId": "UP-KNP-H01"}
    ev["headers"]["authorization"] = "Bearer " + issue_dev_token("s1", "hospital_staff", "UP-KNP-H01")
    r = app.handler(ev, None)
    assert r["statusCode"] == 200, r
    check("listShiftUpdates", r)
    assert seen[0][1] == "ts#~"
    assert app.handler(ev | {"queryStringParameters": {"days": "99"}}, None)["statusCode"] == 400
    other = ev | {"headers": {"authorization": "Bearer " + issue_dev_token("s2", "hospital_staff", "UP-KNP-H09")}}
    assert app.handler(other, None)["statusCode"] == 403
