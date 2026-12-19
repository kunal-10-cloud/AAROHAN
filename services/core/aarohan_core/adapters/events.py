"""Internal events. Local: handled in-process. AWS: put on the default EventBridge bus for the notify Lambda."""
import json
import logging

from aarohan_core.config import settings
from aarohan_core.http import now_iso

log = logging.getLogger(__name__)


def publish(type_: str, payload: dict, key: str) -> None:
    """Fire and forget: a notification failure never fails the request that caused it."""
    event = {"type": type_, "payload": payload, "ts": now_iso(), "idempotencyKey": key}
    try:
        if settings()["EVENT_BUS"] == "eventbridge":
            import boto3

            boto3.client("events", region_name=settings()["AWS_REGION"]).put_events(
                Entries=[{"Source": "aarohan", "DetailType": type_, "Detail": json.dumps(event)}])
        else:
            from aarohan_core.notify import handle

            handle(event)
    except Exception:
        log.exception("publish %s failed", type_)


class LocalEvents:
    """Records events instead of sending them (tests)."""

    def __init__(self):
        self.published: list[tuple[str, dict]] = []

    def publish(self, event_type: str, detail: dict) -> None:
        self.published.append((event_type, detail))


class BusEvents:
    def publish(self, event_type: str, detail: dict) -> None:
        key = ":".join([event_type] + [str(detail.get(k, "")) for k in ("hospitalId", "date", "category")])
        publish(event_type, detail, key)


def event_port():
    return BusEvents()
