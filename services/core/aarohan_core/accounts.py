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
FIELDS = ("userId", "name", "email", "role", "scopeId", "status", "createdAt", "decidedBy", "decidedAt", "reason",
          "newHospital")
DISTRICT = re.compile(r"^[A-Z]{2}-[A-Z]{3}$")


def check_signup(data: dict) -> dict:
    if set(data) - {"role", "scopeId", "name", "newHospital"}:
        raise ValueError("body is {role, scopeId?, name, newHospital?}")
    role, scope, name = data.get("role"), data.get("scopeId", ""), data.get("name")
    if role not in SCOPE:
        raise ValueError(f"role must be one of {sorted(SCOPE)}")
    if not isinstance(name, str) or not 1 <= len(name.strip()) <= 80:
        raise ValueError("name is 1-80 characters")
    if "newHospital" in data:  # a hospital admin registering a hospital we do not list yet; created on approval
        if role != "hospital_admin" or scope != "":
            raise ValueError("newHospital is only for a hospital_admin without a scopeId")
        return {"role": role, "scopeId": "", "name": name.strip(), "newHospital": check_new_hospital(data["newHospital"])}
    if not isinstance(scope, str) or not SCOPE[role].match(scope):
        raise ValueError(f"scopeId does not fit role {role}")
    return {"role": role, "scopeId": scope, "name": name.strip()}


def check_new_hospital(h) -> dict:
    if not isinstance(h, dict) or set(h) != {"name", "districtId", "lat", "lon"}:
        raise ValueError("newHospital is {name, districtId, lat, lon}")
    if not isinstance(h["name"], str) or not 3 <= len(h["name"].strip()) <= 120:
        raise ValueError("newHospital.name is 3-120 characters")
    if not isinstance(h["districtId"], str) or not DISTRICT.match(h["districtId"]):
        raise ValueError("newHospital.districtId looks like UP-KNP")
    for k, lo, hi in (("lat", 6.0, 37.5), ("lon", 68.0, 97.5)):  # India's bounding box
        if isinstance(h[k], bool) or not isinstance(h[k], int | float) or not lo <= h[k] <= hi:
            raise ValueError(f"newHospital.{k} must be inside India")
    return {"name": h["name"].strip(), "districtId": h["districtId"], "lat": float(h["lat"]), "lon": float(h["lon"])}


def new_user(sub: str, data: dict, now: str) -> dict:
    # Citizens are approved at once; every health role waits for its approver.
    return {"userId": sub, **data, "status": "approved" if data["role"] == "citizen" else "pending", "createdAt": now}


def view(item: dict) -> dict:
    return {k: item[k] for k in FIELDS if item.get(k) is not None}
