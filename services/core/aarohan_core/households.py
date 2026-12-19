"""Household and member validation plus DynamoDB item <-> API shape mapping."""
from aarohan_core.validate import AGE_BANDS, CONDITIONS, DISTRICT, HEATING, enum, only, string

HOUSEHOLD_FIELDS = {"districtId", "heating", "name"}
MEMBER_FIELDS = {"nickname", "relation", "ageBand", "conditions"}
MAX_MEMBERS = 8


def check_household(data: dict, patch: bool = False) -> dict:
    only(data, HOUSEHOLD_FIELDS, set() if patch else {"districtId", "heating"})
    if patch and not data:
        raise ValueError("nothing to update")
    if "districtId" in data and not (isinstance(data["districtId"], str) and DISTRICT.match(data["districtId"])):
        raise ValueError("districtId must look like UP-KNP")
    if "heating" in data:
        enum(data["heating"], "heating", HEATING)
    if "name" in data:
        string(data["name"], "name", 60)
    return data


def check_member(data: dict) -> dict:
    only(data, MEMBER_FIELDS, MEMBER_FIELDS)
    string(data["nickname"], "nickname", 30, 1)
    string(data["relation"], "relation", 30)
    enum(data["ageBand"], "ageBand", AGE_BANDS)
    c = data["conditions"]
    if not isinstance(c, list) or len(set(map(str, c))) != len(c) or not set(c) <= CONDITIONS:
        raise ValueError(f"conditions must be unique values from {sorted(CONDITIONS)}")
    return data


def member_view(item: dict) -> dict:
    return {"memberId": item["sk"].split("#", 1)[1], **{k: item[k] for k in MEMBER_FIELDS},
            "linkedUserId": item.get("linkedUserId")}


def household_view(items: list[dict]) -> dict | None:
    """All items of one householdId partition -> Household, or None if there is no meta item."""
    meta = next((i for i in items if i["sk"] == "meta"), None)
    if meta is None:
        return None
    out = {k: meta[k] for k in ("householdId", "ownerUserId", "districtId", "heating", "name") if k in meta}
    return out | {"members": [member_view(i) for i in items if i["sk"].startswith("member#")]}
