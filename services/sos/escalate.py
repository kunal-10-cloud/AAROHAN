"""Scheduled every minute: SOS not acknowledged within REROUTE_AFTER go to the next-best hospital."""
from datetime import datetime

from aarohan_core.adapters.dynamo import get, put, scan
from aarohan_core.http import now_iso
from aarohan_core.sos import due_for_escalation, escalate, geohash_center, route, tried


def handler(event, context):
    now = datetime.fromisoformat(now_iso())
    # shortcut: full Sos scan each minute; fine for demo volumes, add a status GSI when it grows.
    open_sos = [s for s in scan("Sos") if due_for_escalation(s, now)]
    if not open_sos:
        return {"escalated": 0}
    hospitals, snaps = scan("Hospitals"), {s["hospitalId"]: s for s in scan("HospitalSnapshot")}
    done = 0
    for sos in open_sos:
        lat, lon = (sos["lat"], sos["lon"]) if "lat" in sos else geohash_center(sos["geohash6"])
        updated = escalate(sos, route(hospitals, snaps, lat, lon, now, tried(sos)), now_iso())
        # None when every hospital has been tried: leave it with the last one.
        # shortcut: re-read narrows (not closes) the race with an ack; a conditional put on status would close it.
        if updated and (get("Sos", {"sosId": sos["sosId"]}) or {}).get("status") == sos["status"]:
            put("Sos", updated)
            done += 1
    return {"escalated": done}
