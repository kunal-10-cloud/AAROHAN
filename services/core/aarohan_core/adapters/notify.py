"""NotifyPort adapters: inapp (Notifications table), log, push (Web Push/VAPID), email (SES). Each takes (user, note)."""
import json
import logging
import os
import time

from aarohan_core.adapters.dynamo import delete, put, query
from aarohan_core.config import settings

log = logging.getLogger(__name__)
TTL_SECONDS = 90 * 24 * 3600


def inapp(user: dict, note: dict) -> bool:
    """Write the notification; False if it already exists (same event delivered twice)."""
    item = {"userId": user["userId"], "ts": f"ts#{note['createdAt']}#{note['notificationId']}",
            "expiresAt": int(time.time()) + TTL_SECONDS} | note
    return put("Notifications", item, if_absent="ts")


def log_channel(user: dict, note: dict) -> None:
    print(json.dumps({"notify": user["userId"], **note}, ensure_ascii=False))


def push(user: dict, note: dict) -> None:
    # shortcut: untested on AWS; needs pywebpush packaged in the notify function and VAPID keys in env.
    from pywebpush import WebPushException, webpush

    for sub in query("PushSubscriptions", "userId", user["userId"]):
        try:
            webpush({"endpoint": sub["endpoint"], "keys": sub["keys"]},
                    json.dumps({"title": note["title"], "body": note["body"], "link": note["link"]}),
                    vapid_private_key=os.environ["VAPID_PRIVATE_KEY"], vapid_claims={"sub": os.environ["VAPID_SUBJECT"]})
        except WebPushException as e:
            if e.response is not None and e.response.status_code in (404, 410):
                delete("PushSubscriptions", {"userId": user["userId"], "endpointHash": sub["endpointHash"]})
            else:
                raise


def email(user: dict, note: dict) -> None:
    # shortcut: untested on AWS; SES sender must be verified (A-08) and the account out of sandbox.
    if not user.get("email"):
        return
    import boto3

    boto3.client("ses", region_name=settings()["AWS_REGION"]).send_email(
        Source=os.environ["SES_SENDER"], Destination={"ToAddresses": [user["email"]]},
        Message={"Subject": {"Data": note["title"]}, "Body": {"Text": {"Data": note["body"]}}})


CHANNELS = {"log": log_channel, "push": push, "email": email}
