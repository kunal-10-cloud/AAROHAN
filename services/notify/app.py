"""Notify Lambda. EventBridge events (detail = internal event) are fanned out; HTTP routes:
GET /notifications, POST /notifications/{notificationId}/read, POST /me/push-subscriptions."""
import hashlib
import time

from aarohan_core.adapters.dynamo import put, query, table
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.http import body, now_iso, resp
from aarohan_core.notify import handle

FIELDS = ("notificationId", "type", "title", "body", "link", "read", "createdAt")


def handler(event, context):
    if "detail" in event:
        return {"sent": handle(event["detail"])}
    try:
        user = identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    r = event.get("routeKey", "")
    try:
        if r == "GET /notifications":
            items = query("Notifications", "userId", user["sub"])[::-1][:50]  # newest first
            return resp(200, {"items": [{k: i[k] for k in FIELDS if k in i} for i in items],
                              "unread": sum(not i.get("read") for i in items)})

        if r == "POST /notifications/{notificationId}/read":
            nid = event["pathParameters"]["notificationId"]
            # shortcut: finds the item by scanning the user's partition (<= 90 days of notifications).
            hit = next((i for i in query("Notifications", "userId", user["sub"]) if i.get("notificationId") == nid), None)
            if hit is None:
                return resp(404, {"error": "notification not found"})
            table("Notifications").update_item(Key={"userId": user["sub"], "ts": hit["ts"]},
                                               UpdateExpression="SET #r = :t", ExpressionAttributeNames={"#r": "read"},
                                               ExpressionAttributeValues={":t": True})
            return resp(204)

        # POST /me/push-subscriptions
        data = body(event)
        keys = data.get("keys")
        if not isinstance(data.get("endpoint"), str) or not data["endpoint"].startswith("https://") \
                or not isinstance(keys, dict) or not {"p256dh", "auth"} <= set(keys):
            return resp(400, {"error": "body is a PushSubscription: {endpoint, keys: {p256dh, auth}}"})
        digest = hashlib.sha256(data["endpoint"].encode()).hexdigest()
        put("PushSubscriptions", {"userId": user["sub"], "endpointHash": digest,
                                  "endpoint": data["endpoint"], "keys": {"p256dh": keys["p256dh"], "auth": keys["auth"]},
                                  "createdAt": now_iso(), "expiresAt": int(time.time()) + 180 * 24 * 3600})
        return resp(204)
    except ValueError as e:
        return resp(400, {"error": str(e)})
