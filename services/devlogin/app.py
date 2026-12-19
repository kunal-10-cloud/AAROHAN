"""GET /dev/login?role=hospital_staff&scopeId=UP-KNP-H01&sub=staff-1 -> {"token": ...}. Local profile only."""
import json

from aarohan_core.auth import Unauthorized, issue_dev_token


def handler(event, context):
    q = event.get("queryStringParameters") or {}
    try:
        token = issue_dev_token(q.get("sub") or f"dev-{q.get('role', '')}", q.get("role", ""), q.get("scopeId", ""),
                                q.get("status", "approved"))
    except Unauthorized:
        return {"statusCode": 404, "body": ""}
    except ValueError as e:
        return {"statusCode": 400, "body": json.dumps({"error": str(e)})}
    return {"statusCode": 200, "headers": {"content-type": "application/json"}, "body": json.dumps({"token": token})}
