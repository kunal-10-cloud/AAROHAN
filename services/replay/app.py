"""Time Machine: GET /replay/events and GET /replay?eventId=... (any signed-in user).

history/ is a copy of data/history/ (written by scripts/backfill_history.py); test_replay checks they match.
"""
import json
from functools import cache
from pathlib import Path

from aarohan_core.auth import Unauthorized, identity
from aarohan_core.http import resp
from aarohan_core.replay import event_replay

HISTORY = Path(__file__).parent / "history"


def _public(ev: dict) -> dict:
    return {k: v for k, v in ev.items() if k != "districts"} | {"districtIds": [d["districtId"] for d in ev["districts"]]}


@cache
def events() -> dict[str, dict]:
    return {e["eventId"]: e for e in json.loads((HISTORY / "events.json").read_text())["events"]}


@cache
def replay(event_id: str) -> dict:
    # All replay districts are plains; terrain from districts.json would matter for hill events.
    return event_replay(_public(events()[event_id]), json.loads((HISTORY / f"{event_id}.json").read_text()), {})


def handler(event, context):
    try:
        identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    if event.get("routeKey") == "GET /replay/events":
        return resp(200, {"events": [_public(e) for e in events().values()]})
    eid = (event.get("queryStringParameters") or {}).get("eventId", "")
    if eid not in events():
        return resp(404, {"error": "unknown eventId"})
    return resp(200, replay(eid))
