"""Seed hospitals, their demo staff/admin users, and the 4 persona households into DynamoDB. Idempotent (put_item overwrites)."""
import json
import sys
from decimal import Decimal
from pathlib import Path

from aarohan_core.adapters.dynamo import table

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "data/seed"))
from hospitals import build

NOW = "2026-12-19T00:00:00Z"


def ddb(obj):
    return json.loads(json.dumps(obj), parse_float=Decimal)


def main():
    hospitals, users = table("Hospitals"), table("Users")
    snap, homes = table("HospitalSnapshot"), table("Households")
    logins = []
    for h in build():
        hid = h["hospitalId"]
        staff, admin = f"staff-{hid}", f"admin-{hid}"
        hospitals.put_item(Item=ddb({k: h[k] for k in ("districtId", "hospitalId", "name", "type", "lat", "lon", "osmId", "bedTotals")}
                                    | {"adminUserId": admin, "isDemoData": True, "isSynthetic": True}))
        snap.put_item(Item=ddb({"hospitalId": hid, "sk": "latest", "beds": h["beds"], "icu": h["icu"], "oxygen": h["oxygen"],
                                "isSynthetic": True, "lastShiftUpdate": NOW}))
        for uid, role in ((staff, "hospital_staff"), (admin, "hospital_admin")):
            users.put_item(Item={"userId": uid, "name": f"{role} {hid}", "role": role, "scopeId": hid,
                                 "status": "approved", "lang": "en", "createdAt": NOW, "isSynthetic": True})
        logins.append((hid, h["name"][:40], staff, admin))

    data = json.loads((ROOT / "data/seed/personas.json").read_text())["households"]
    for hh in data:
        hid = hh["householdId"]
        homes.put_item(Item={"householdId": hid, "sk": "meta", "ownerUserId": hh["owner"]["userId"], "districtId": hh["districtId"],
                             "heating": hh["heating"], "name": hh["name"], "isSynthetic": True})
        for m in hh["members"]:
            homes.put_item(Item={"householdId": hid, "sk": f'member#{m["memberId"]}', "districtId": hh["districtId"],
                                 "heating": hh["heating"], "isSynthetic": True} | m)
        for u in [hh["owner"]] + hh.get("linkedUsers", []):
            users.put_item(Item={"userId": u["userId"], "name": u["name"], "role": "citizen", "scopeId": hid, "householdId": hid,
                                 "status": "approved", "lang": u["lang"], "createdAt": NOW, "isSynthetic": True})

    print(f"{'hospitalId':<12} {'name':<40} {'staff userId':<22} admin userId")
    for row in logins:
        print(f"{row[0]:<12} {row[1]:<40} {row[2]:<22} {row[3]}")
    print(f"\nSeeded {len(logins)} hospitals, {len(logins)} snapshots, {2 * len(logins)} hospital users, {len(data)} households.")


if __name__ == "__main__":
    main()
