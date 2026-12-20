"""Sign-up and approval rules (D-08..D-15). Pure: no I/O."""
import re

SCOPE = {
    "citizen": re.compile(r"^$"),
    "hospital_staff": re.compile(r"^[A-Z]{2}-[A-Z]{3}-H[0-9]{2}$"),
    "hospital_admin": re.compile(r"^[A-Z]{2}-[A-Z]{3}-H[0-9]{2}$"),
    "ambulance_crew": re.compile(r"^[A-Z]{2}-[A-Z]{3}-H[0-9]{2}$"),
    "district_officer": re.compile(r"^[A-Z]{2}-[A-Z]{3}$"),
    "health_authority": re.compile(r"^[A-Z]{2}$"),
}
FIELDS = ("userId", "name", "email", "role", "scopeId", "status", "createdAt", "decidedBy", "decidedAt", "reason")


def check_signup(data: dict) -> dict:
    if set(data) - {"role", "scopeId", "name"}:
        raise ValueError("body is {role, scopeId?, name}")
    role, scope, name = data.get("role"), data.get("scopeId", ""), data.get("name")
    if role not in SCOPE:
        raise ValueError(f"role must be one of {sorted(SCOPE)}")
    if not isinstance(scope, str) or not SCOPE[role].match(scope):
        raise ValueError(f"scopeId does not fit role {role}")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80:
        raise ValueError("name is 1-80 characters")
    return {"role": role, "scopeId": scope, "name": name.strip()}


def new_user(sub: str, data: dict, now: str) -> dict:
    # Citizens are approved at once; every health role waits for its approver.
    return {"userId": sub, **data, "status": "approved" if data["role"] == "citizen" else "pending", "createdAt": now}


def view(item: dict) -> dict:
    return {k: item[k] for k in FIELDS if item.get(k) is not None}
