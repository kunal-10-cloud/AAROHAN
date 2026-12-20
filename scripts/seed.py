"""Seed hospitals, their demo staff/admin users, and the 4 persona households into DynamoDB. Idempotent (put_item overwrites)."""
import json
import random
import sys
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path

from aarohan_core.adapters.dynamo import table

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "data/seed"))
from hospitals import build

NOW = datetime.now(timezone(timedelta(hours=5, minutes=30))).isoformat(timespec="seconds")  # fresh shift, so demo hospitals are not "stale"
HQ = {d["districtId"]: d for d in json.loads((ROOT / "contracts/districts.json").read_text())["districts"]}
# shortcut: flat demo rates, not NFHS-5 district rates (docs/08 section 3); upgrade with the NFHS generator
AGE_MIX = [("0-4", .08), ("5-17", .22), ("18-59", .52), ("60-74", .13), ("75+", .05)]
CONDITION_RATE = {"asthma": .06, "copd": .04, "cardiac": .05, "hypertension": .15, "diabetes": .09}


def near(rng, did, km=8):
    """A point within ~km of the district HQ, rounded to ~1 km like real households."""
    d = HQ[did]
    return round(d["lat"] + rng.uniform(-km, km) / 111, 2), round(d["lon"] + rng.uniform(-km, km) / 100, 2)


def synthetic_households(districts, per_district=80):
    rng = random.Random(7)  # deterministic demo data
    for did in districts:
        for i in range(per_district):
            lat, lon = near(rng, did)
            members = []
            for j in range(rng.randint(2, 5)):
                band = rng.choices([b for b, _ in AGE_MIX], [w for _, w in AGE_MIX])[0]
                conds = [c for c, r in CONDITION_RATE.items() if band not in ("0-4", "5-17") and rng.random() < r]
                if band in ("0-4", "5-17") and rng.random() < .07:
                    conds.append("asthma")
                members.append({"memberId": f"S{j + 1}", "nickname": f"Member {j + 1}", "relation": "other",
                                "ageBand": band, "conditions": conds, "linkedUserId": None})
            yield {"householdId": f"HH-SYN-{did}-{i:03d}", "districtId": did, "lat": lat, "lon": lon,
                   "heating": rng.choice(["none", "electric", "angithi"]), "members": members}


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
        # the first shift update behind that snapshot, so dashboards have something to compare with
        table("HospitalUpdates").put_item(Item=ddb({"hospitalId": hid, "ts": f"ts#{NOW}#full", "shift": "evening", "userId": staff,
                                                    "isSynthetic": True, "values": {"beds": h["beds"], "icu": h["icu"], "oxygen": h["oxygen"]}}))
        for uid, role in ((staff, "hospital_staff"), (admin, "hospital_admin")):
            users.put_item(Item={"userId": uid, "name": f"{role} {hid}", "role": role, "scopeId": hid,
                                 "status": "approved", "lang": "en", "createdAt": NOW, "isSynthetic": True})
        logins.append((hid, h["name"][:40], staff, admin))

    data = json.loads((ROOT / "data/seed/personas.json").read_text())["households"]
    rng = random.Random(3)
    for hh in data:
        lat, lon = near(rng, hh["districtId"], km=3)  # always draw, so other personas keep their spots
        hh["lat"], hh["lon"] = hh.get("lat", lat), hh.get("lon", lon)  # persona file can pin a spot (Sunita: next to Hallet)
    synthetic = list(synthetic_households(sorted({hh["districtId"] for hh in data})))
    for hh in synthetic:
        homes.put_item(Item=ddb({"householdId": hh["householdId"], "sk": "meta", "ownerUserId": "synthetic",
                                 "districtId": hh["districtId"], "heating": hh["heating"], "lat": hh["lat"],
                                 "lon": hh["lon"], "isSynthetic": True}))
        for m in hh["members"]:
            homes.put_item(Item={"householdId": hh["householdId"], "sk": f'member#{m["memberId"]}', "isSynthetic": True}
                           | {k: v for k, v in m.items() if k != "memberId"})
    for hh in data:
        hid = hh["householdId"]
        homes.put_item(Item={"householdId": hid, "sk": "meta", "ownerUserId": hh["owner"]["userId"], "districtId": hh["districtId"],
                             "heating": hh["heating"], "name": hh["name"], "isSynthetic": True,
                             "lat": Decimal(str(hh["lat"])), "lon": Decimal(str(hh["lon"]))})
        for m in hh["members"]:
            homes.put_item(Item={"householdId": hid, "sk": f'member#{m["memberId"]}', "districtId": hh["districtId"],
                                 "heating": hh["heating"], "isSynthetic": True} | m)
        for u in [hh["owner"]] + hh.get("linkedUsers", []):
            users.put_item(Item={"userId": u["userId"], "name": u["name"], "role": "citizen", "scopeId": hid, "householdId": hid,
                                 "status": "approved", "lang": u["lang"], "createdAt": NOW, "isSynthetic": True})

    print(f"{'hospitalId':<12} {'name':<40} {'staff userId':<22} admin userId")
    for row in logins:
        print(f"{row[0]:<12} {row[1]:<40} {row[2]:<22} {row[3]}")
    print(f"\nSeeded {len(logins)} hospitals, {len(logins)} snapshots, {2 * len(logins)} hospital users, {len(data)} persona + {len(synthetic)} synthetic households.")


if __name__ == "__main__":
    main()
