"""Cedar permission checks: is_allowed(user, "updateCapacity", "Hospital", "UP-KNP-H01", {...attrs})."""
import json
from functools import cache
from pathlib import Path

import cedarpy


@cache
def _policies() -> str:
    return (Path(__file__).parent / "policies" / "aarohan.cedar").read_text()


def is_allowed(user: dict, action: str, resource_type: str, resource_id: str, resource_attrs: dict | None = None) -> bool:
    entities = [
        {"uid": {"type": "User", "id": user["sub"]}, "parents": [],
         "attrs": {"sub": user["sub"], "role": user["role"], "scopeId": user["scopeId"], "status": user["status"]}},
        {"uid": {"type": resource_type, "id": resource_id}, "parents": [], "attrs": resource_attrs or {}},
    ]
    request = {
        "principal": "User::" + json.dumps(user["sub"]),
        "action": f'Action::"{action}"',
        "resource": f"{resource_type}::" + json.dumps(resource_id),
        "context": {},
    }
    return cedarpy.is_authorized(request, _policies(), entities).allowed
