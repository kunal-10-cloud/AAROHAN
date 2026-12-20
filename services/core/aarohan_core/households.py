"""Household and member validation plus DynamoDB item <-> API shape mapping."""
from aarohan_core.http import now_iso
from aarohan_core.validate import AGE_BANDS, CONDITIONS, DISTRICT, HEATING, enum, number, only, string

HOUSEHOLD_FIELDS = {"districtId", "heating", "name", "lat", "lon", "placeName"}
MEMBER_FIELDS = {"nickname", "relation", "ageBand", "conditions"}
HISTORY_FLAGS = {"answered", "smokerAtHome", "outdoorWork", "recentHospitalStay", "injuryHistory", "regularMedicines",
                 "allergies"}
HISTORY_NUMBERS = {"ageYears": (0, 120), "heightCm": (40, 250), "weightKg": (2, 300)}
BLOOD_GROUPS = {"A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "unknown"}
NOTE_KEYS = {"age", "height", "weight", "bloodGroup", "conditions", "injury", "medicines", "allergies", "smoker",
             "outdoor", "hospital"}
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
    if "placeName" in data:
        string(data["placeName"], "placeName", 80)  # the family's own label for home, e.g. "Govind Nagar, Kanpur"
    if ("lat" in data) != ("lon" in data):
        raise ValueError("give lat and lon together")
    for k, lo, hi in (("lat", 6, 38), ("lon", 68, 98)):  # India bounding box
        if k in data:
            number(data[k], k)
            if not lo <= data[k] <= hi:
                raise ValueError(f"{k} must be within India")
            data[k] = round(data[k], 2)  # ~1 km: enough for catchment counts, not a home address
    return data


def check_member(data: dict) -> dict:
    only(data, MEMBER_FIELDS | {"history"}, MEMBER_FIELDS)
    string(data["nickname"], "nickname", 30, 1)
    string(data["relation"], "relation", 30)
    enum(data["ageBand"], "ageBand", AGE_BANDS)
    c = data["conditions"]
    if not isinstance(c, list) or len(set(map(str, c))) != len(c) or not set(c) <= CONDITIONS:
        raise ValueError(f"conditions must be unique values from {sorted(CONDITIONS)}")
    if "history" in data:
        data["history"] = check_history(data["history"])
    return data


def check_history(h) -> dict:
    if not isinstance(h, dict):
        raise ValueError("history must be an object")
    only(h, HISTORY_FLAGS | set(HISTORY_NUMBERS) | {"sources", "otherNote", "updatedAt", "bloodGroup", "notes"},
         {"answered"})
    for k in HISTORY_FLAGS & set(h):
        if not isinstance(h[k], bool):
            raise ValueError(f"history.{k} must be true or false")
    s = h.get("sources", [])
    if not isinstance(s, list) or len(set(map(str, s))) != len(s) or not set(s) <= {"questions", "records"}:
        raise ValueError("history.sources must be unique values from ['questions', 'records']")
    if "otherNote" in h:
        string(h["otherNote"], "history.otherNote", 120)
    for k, (lo, hi) in HISTORY_NUMBERS.items():
        if k in h:
            number(h[k], f"history.{k}")
            if not lo <= h[k] <= hi or (k == "ageYears" and not isinstance(h[k], int)):
                raise ValueError(f"history.{k} must be {'a whole number ' if k == 'ageYears' else ''}from {lo} to {hi}")
    if "bloodGroup" in h:
        enum(h["bloodGroup"], "history.bloodGroup", BLOOD_GROUPS)
    if "notes" in h:
        if not isinstance(h["notes"], dict):
            raise ValueError("history.notes must be an object")
        only(h["notes"], NOTE_KEYS)
        for k, v in h["notes"].items():
            string(v, f"history.notes.{k}", 200)
    return h | {"updatedAt": now_iso()}  # server time, whatever the client sent


def member_view(item: dict, record_count: int = 0) -> dict:
    out = {"memberId": item["sk"].split("#", 1)[1], **{k: item[k] for k in MEMBER_FIELDS},
           "recordCount": record_count, "linkedUserId": item.get("linkedUserId")}
    return out | ({"history": item["history"]} if item.get("history") else {})


def household_view(items: list[dict]) -> dict | None:
    """All items of one householdId partition -> Household, or None if there is no meta item."""
    meta = next((i for i in items if i["sk"] == "meta"), None)
    if meta is None:
        return None
    keys = ("householdId", "ownerUserId", "districtId", "heating", "name", "placeName", "lat", "lon")
    out = {k: meta[k] for k in keys if k in meta}
    records = [i["sk"].split("#")[1] for i in items if i["sk"].startswith("record#")]  # sk: record#<memberId>#<recordId>
    return out | {"members": [member_view(i, records.count(i["sk"].split("#", 1)[1]))
                              for i in items if i["sk"].startswith("member#")]}
