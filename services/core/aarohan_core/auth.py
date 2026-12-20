"""Who is calling. AWS: API Gateway's JWT authorizer has already verified the Cognito token, so we read its claims.
Local: we verify a dev token signed with a shared secret (never deployed; AUTH_MODE is "cognito" on AWS)."""
import os
import time

import jwt

from aarohan_core.config import settings

ROLES = {"citizen", "hospital_staff", "hospital_admin", "ambulance_crew", "district_officer", "health_authority",
         "super_admin"}
DEV_SECRET = os.environ.get("SARDI_DEV_JWT_SECRET", "local-dev-only-not-a-secret-0123456789")


class Unauthorized(Exception):
    pass


def issue_dev_token(sub: str, role: str, scope_id: str = "", status: str = "approved") -> str:
    if settings()["AUTH_MODE"] != "dev":
        raise Unauthorized("dev tokens are disabled outside the local profile")
    if role not in ROLES:
        raise ValueError(f"unknown role {role!r}")
    claims = {"sub": sub, "role": role, "scopeId": scope_id, "status": status, "exp": int(time.time()) + 12 * 3600}
    return jwt.encode(claims, DEV_SECRET, algorithm="HS256")


def identity(event: dict) -> dict:
    """Return {sub, role, scopeId, status} for an API Gateway HTTP API (v2) event, or raise Unauthorized."""
    if settings()["AUTH_MODE"] == "cognito":
        claims = event.get("requestContext", {}).get("authorizer", {}).get("jwt", {}).get("claims")
        if not claims:
            raise Unauthorized("no verified claims")
    else:
        # HTTP header names are case-insensitive: API Gateway lowercases them, sam local (Flask) title-cases them.
        header = next((v for k, v in (event.get("headers") or {}).items() if k.lower() == "authorization"), "")
        if not header.startswith("Bearer "):
            raise Unauthorized("missing bearer token")
        try:
            claims = jwt.decode(header[7:], DEV_SECRET, algorithms=["HS256"])
        except jwt.PyJWTError as e:
            raise Unauthorized(str(e)) from e
    if claims.get("role") not in ROLES:
        raise Unauthorized("token has no valid role")
    return {k: claims.get(k, "") for k in ("sub", "role", "scopeId", "status")}
