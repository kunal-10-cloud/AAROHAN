"""Fetch ~3 real hospitals per district from OpenStreetMap (Overpass) into data/seed/hospitals_osm.json. Run once."""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
URL = os.environ.get("OVERPASS_URL", "https://overpass-api.de/api/interpreter")
PREFER = ("government", "govt", "district", "civil", "medical college", "aiims", "pgi", "institute", "sadar")
PER_DISTRICT = 3


def fetch(lat, lon, radius_m):
    q = f'[out:json][timeout:60];nwr["amenity"="hospital"]["name"](around:{radius_m},{lat},{lon});out center;'
    req = urllib.request.Request(URL, data=urllib.parse.urlencode({"data": q}).encode(),
                                 headers={"User-Agent": "aarohan-hackathon/0.1"})
    for attempt in range(3):  # Overpass often returns 502/504 under load
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                return json.load(r)["elements"]
        except urllib.error.HTTPError as e:
            if e.code not in (429, 502, 503, 504) or attempt == 2:
                raise
            time.sleep(10 * (attempt + 1))


def pick(elements, district_id):
    def score(e):
        name = e["tags"]["name"].lower()
        return -sum(p in name for p in PREFER)
    out = []
    for e in sorted(elements, key=score)[:PER_DISTRICT]:
        c = e.get("center", e)
        out.append({"districtId": district_id, "name": e["tags"]["name"], "lat": c["lat"], "lon": c["lon"],
                    "osmId": f'{e["type"]}/{e["id"]}'})
    return out


def main():
    districts = json.loads((ROOT / "contracts/districts.json").read_text())["districts"]
    first = {"UP-KNP", "DL-NDL", "UP-LKO", "BR-PAT"}  # persona districts first, so a partial run is still usable
    districts.sort(key=lambda d: d["districtId"] not in first)
    path = ROOT / "data/seed/hospitals_osm.json"
    out = json.loads(path.read_text()) if path.exists() else {"hospitals": [], "widenedTo40km": [], "failed": []}
    done = {h["districtId"] for h in out["hospitals"]}
    for d in districts:
        if d["districtId"] in done:
            continue
        try:
            found = fetch(d["lat"], d["lon"], 15000)
            time.sleep(2)
            if not found:
                out["widenedTo40km"].append(d["districtId"])
                found = fetch(d["lat"], d["lon"], 40000)
                time.sleep(2)
        except (urllib.error.URLError, json.JSONDecodeError) as e:  # skip, keep going; a re-run retries only missing districts
            print(f'{d["districtId"]}: skipped ({e})', flush=True)
            continue
        rows = pick(found, d["districtId"])
        print(f'{d["districtId"]}: {len(rows)}', flush=True)
        out["hospitals"] += rows
        out |= {"source": "OpenStreetMap via Overpass, © OpenStreetMap contributors (ODbL)", "fetchedAt": time.strftime("%Y-%m-%d")}
        path.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
