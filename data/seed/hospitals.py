"""Turn data/seed/hospitals_osm.json into demo hospital records. Location is real (OSM); capacity is synthetic."""
import json
import random
from pathlib import Path

HERE = Path(__file__).resolve().parent

# (general beds, ICU beds) by type. See README.md for the reasoning.
TOTALS = {"medical_college": (600, 40), "district_hospital": (200, 12), "chc": (30, 0), "hospital": (100, 10)}


def hospital_type(name: str) -> str:
    n = name.lower()
    # named exceptions: OSM names that do not say what they are (all UP government hospitals)
    if "lala lajpat rai" in n:  # Hallet, the GSVM Medical College hospital
        return "medical_college"
    if any(k in n for k in ("ursula horsman", "kanshiram")):
        return "district_hospital"
    if any(k in n for k in ("medical college", "aiims", "pgi", "institute of medical")):
        return "medical_college"
    if any(k in n for k in ("district", "civil", "sadar", "government", "govt", "zonal", "regional")):
        return "district_hospital"
    if any(k in n for k in ("chc", "phc", "community health", "primary health")):
        return "chc"
    return "hospital"  # unknown operator: neutral, not a guess of private


def build() -> list[dict]:
    rng = random.Random(42)  # deterministic so re-seeding gives the same numbers
    osm = json.loads((HERE / "hospitals_osm.json").read_text())["hospitals"]
    out, counter = [], {}
    for h in osm:
        counter[h["districtId"]] = counter.get(h["districtId"], 0) + 1
        htype = hospital_type(h["name"])
        general, icu = TOTALS[htype]
        gen_free = round(general * rng.uniform(0.15, 0.32))
        icu_free = round(icu * rng.uniform(0.12, 0.30))
        out.append({
            "hospitalId": f'{h["districtId"]}-H{counter[h["districtId"]]:02d}',
            "districtId": h["districtId"], "name": h["name"], "lat": h["lat"], "lon": h["lon"], "osmId": h["osmId"],
            "type": htype,
            "bedTotals": {"general": general, "icu": icu},
            "beds": {"general": {"occupied": general - gen_free, "free": gen_free, "reserved": 0}},
            "icu": {"free": icu_free, "ventilatorsFree": icu_free // 2},
            "oxygen": {"status": "ok" if htype != "chc" else "low", "cylindersFull": general // 4, "cylindersEmpty": general // 12, "concentrators": icu // 2},
            "isSynthetic": True,  # applies to all capacity fields; name/lat/lon are real OSM data
        })
    return out


if __name__ == "__main__":
    print(json.dumps(build(), indent=1, ensure_ascii=False))
