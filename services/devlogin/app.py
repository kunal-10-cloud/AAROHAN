"""Demo sign-in (D-49; Cognito replaces this on a real deployment). All routes 404 unless AUTH_MODE=dev.
GET /dev/login?role=&scopeId=&sub=       -> {token}  one-click demo accounts
POST /auth/register {email, password}    -> {token}  a new account starts as a citizen
POST /auth/login {email, password}       -> {token, signedUp}  the token carries the role once it is approved"""
import re
import secrets

from aarohan_core.adapters.dynamo import get, put
from aarohan_core.auth import Unauthorized, issue_dev_token
from aarohan_core.http import body, resp
from aarohan_core.passwords import hash_password, verify_password
from aarohan_core.validate import only, string

EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def _credentials(event) -> tuple[str, str]:
    data = body(event)
    only(data, {"email", "password"}, {"email", "password"})
    string(data["email"], "email", 254, 3)
    string(data["password"], "password", 128, 8)
    email = data["email"].strip().lower()
    if not EMAIL.match(email):
        raise ValueError("email is not valid")
    return email, data["password"]


def handler(event, context):
    r = event.get("routeKey", "GET /dev/login")
    try:
        if r == "GET /dev/login":
            q = event.get("queryStringParameters") or {}
            token = issue_dev_token(q.get("sub") or f"dev-{q.get('role', '')}", q.get("role", ""), q.get("scopeId", ""),
                                    q.get("status", "approved"))
            return resp(200, {"token": token})
        email, password = _credentials(event)
        if r == "POST /auth/register":
            sub = f"u-{secrets.token_hex(8)}"
            token = issue_dev_token(sub, "citizen", status="new")  # raises Unauthorized outside dev auth
            # shortcut: no email verification or rate limit; Cognito brings both.
            # Own table: password hashes stay out of Users, which several functions scan.
            if not put("Credentials", {"email": email, "sub": sub, "passwordHash": hash_password(password)},
                       if_absent="email"):
                return resp(409, {"error": "an account with this email already exists"})
            return resp(201, {"token": token})
        # POST /auth/login
        cred = get("Credentials", {"email": email})
        if not cred or not verify_password(password, cred["passwordHash"]):
            return resp(401, {"error": "wrong email or password"})
        user = get("Users", {"userId": cred["sub"]}) or {}
        if user.get("role") and user.get("status") == "approved":
            token = issue_dev_token(cred["sub"], user["role"], user.get("scopeId", ""))
        else:  # citizens, and staff still waiting: the sign-up page shows their status
            token = issue_dev_token(cred["sub"], "citizen", status="new")
        return resp(200, {"token": token, "signedUp": bool(user.get("role"))})
    except Unauthorized:
        return {"statusCode": 404, "body": ""}
    except ValueError as e:
        return resp(400, {"error": str(e)})
