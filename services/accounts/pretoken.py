"""Cognito pre-token-generation trigger: add role, scopeId and status from Users to the ID token.
shortcut: untested on AWS."""
from aarohan_core.adapters.dynamo import get


def handler(event, context):
    item = get("Users", {"userId": event["request"]["userAttributes"]["sub"]}) or {}
    event["response"]["claimsOverrideDetails"] = {"claimsToAddOrOverride": {
        "role": item.get("role", "citizen"), "scopeId": item.get("scopeId", ""), "status": item.get("status", "new")}}
    return event
