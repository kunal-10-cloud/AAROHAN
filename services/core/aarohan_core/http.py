"""Tiny helpers shared by the API Lambdas (API Gateway HTTP API v2 events)."""
import base64
import json
from datetime import datetime

from aarohan_core.ingest import IST


def resp(code: int, body=None) -> dict:
    if body is None:
        return {"statusCode": code}
    return {"statusCode": code, "headers": {"content-type": "application/json"}, "body": json.dumps(body)}


def body(event: dict) -> dict:
    """Parsed JSON object body; raises ValueError if missing or not an object."""
    raw = event.get("body") or ""
    if event.get("isBase64Encoded"):
        raw = base64.b64decode(raw).decode()
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        raise ValueError("body must be JSON") from e
    if not isinstance(data, dict):
        raise ValueError("body must be a JSON object")
    return data


def now_iso() -> str:
    return datetime.now(IST).isoformat(timespec="seconds")
