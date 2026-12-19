"""POST /triage: child symptom triage (fixed rules in aarohan_core.triage, no AI, nothing stored)."""
from aarohan_core.auth import Unauthorized, identity
from aarohan_core.http import body, resp
from aarohan_core.triage import check_input, triage


def handler(event, context):
    try:
        identity(event)
    except Unauthorized:
        return resp(401, {"error": "unauthorized"})
    try:
        return resp(200, triage(check_input(body(event))))
    except ValueError as e:
        return resp(400, {"error": str(e)})
