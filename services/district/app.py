"""GET /district/{districtId}/overview: open SOS counts and hospital alerts for a district officer (read-only)."""
from datetime import datetime, timedelta

from aarohan_core.adapters.dynamo import plain, query, scan
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.authz import is_allowed
from aarohan_core.http import resp
from aarohan_core.ingest import IST
from aarohan_core.uplifts import THRESHOLD
from aarohan_core.validate import DISTRICT

OPEN = ("sent", "routed", "escalated")
STALE = timedelta(hours=8)


def alerts(hospitals: list[dict], snaps: dict[str, dict], now: datetime) -> list[dict]:
    out = []
    for h in hospitals:
        s, hid, name = snaps.get(h["hospitalId"]), h["hospitalId"], h["name"]
        if s is None or now - datetime.fromisoformat(s["lastShiftUpdate"]) > STALE:
            out.append({"hospitalId": hid, "hospitalName": name, "kind": "staleUpdate"})
            continue
        if s["oxygen"]["status"] in ("low", "critical"):
            out.append({"hospitalId": hid, "hospitalName": name, "kind": "oxygen" + s["oxygen"]["status"].title()})
        if s["icu"]["free"] == 0:
            out.append({"hospitalId": hid, "hospitalName": name, "kind": "icuFull"})
    return out


def surge_alerts(hospitals: list[dict], today: str) -> list[dict]:
    """Phase 5 forecast alerts: per hospital the highest capacity ratio at or over the alert line still ahead, from its
    latest forecast (hospital# rows are rewritten every run; alert# rows are only added, so they can be out of date)."""
    out = []
    for h in hospitals:
        # shortcut: one query per hospital; fine for a district's few dozen hospitals.
        ahead = [a for a in plain(query("SurgeForecast", "scope", f"hospital#{h['hospitalId']}"))
                 if a["date"] >= today and (a.get("capacityRatio") or 0) >= THRESHOLD]
        if ahead:
            a = max(ahead, key=lambda a: a["capacityRatio"])
            out.append({"hospitalId": h["hospitalId"], "hospitalName": h["name"], "kind": "surgeForecast",
                        "capacityRatio": a["capacityRatio"], "date": a["date"]})
    return out


def handler(event, context):
    try:
        user = identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    did = (event.get("pathParameters") or {}).get("districtId", "")
    if not DISTRICT.match(did):
        return resp(400, {"error": "bad districtId"})
    if not is_allowed(user, "readDistrict", "District", did, {"districtId": did, "stateId": did[:2]}):
        return resp(403, {"error": "forbidden"})
    hospitals = plain(query("Hospitals", "districtId", did))
    ids = {h["hospitalId"] for h in hospitals}
    snaps = {s["hospitalId"]: s for s in plain(scan("HospitalSnapshot")) if s["hospitalId"] in ids}
    # shortcut: full Sos scan filtered by hospital; add a byDistrict GSI when SOS volume grows.
    now = datetime.now(IST)
    mine = [s for s in plain(scan("Sos")) if s.get("routedHospitalId") in ids]
    sos = [s for s in mine if s["status"] in OPEN]
    since = (now - timedelta(hours=24)).isoformat()
    names = {h["hospitalId"]: h["name"] for h in hospitals}
    recent = [{"kind": "sos", "id": s["sosId"], "status": s["status"], "at": s["createdAt"], "need": s["type"],
               "hospitalName": names[s["routedHospitalId"]]} for s in mine if s["createdAt"] >= since]
    # shortcut: full Transfers scan; add a byDistrict GSI when volume grows.
    recent += [{"kind": "transfer", "id": t["transferId"], "status": t["status"], "at": t["requestedAt"], "need": t["need"],
                "hospitalName": f'{t["fromName"]} → {t["toName"]}'}
               for t in plain(scan("Transfers")) if did in (t["districtFrom"], t["districtTo"]) and t["requestedAt"] >= since]
    return resp(200, {"districtId": did, "openSos": len(sos),
                      "escalatedSos": sum(s["status"] == "escalated" for s in sos),
                      "alerts": alerts(hospitals, snaps, now) + surge_alerts(hospitals, now.date().isoformat()),
                      "recent": sorted(recent, key=lambda r: r["at"], reverse=True)[:20]})
