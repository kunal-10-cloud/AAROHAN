"""Fetch Open-Meteo hourly weather + air-quality history for each Time Machine event (I-07 / T-02 input).

Writes data/history/<eventId>.json: {districtId: {start, tempC[], windKmh[], visibilityM[], pm25[], pm10[]}}, IST hours.
Weather comes from the historical-forecast archive (the ERA5 archive has no visibility). Run: python scripts/backfill_history.py
"""
import json
import time
from datetime import date, timedelta
from pathlib import Path

import httpx

OUT = Path(__file__).resolve().parents[1] / "data" / "history"
WEATHER = "https://historical-forecast-api.open-meteo.com/v1/forecast"
AIR = "https://air-quality-api.open-meteo.com/v1/air-quality"
LEAD_DAYS = 3


def get(url: str, params: dict) -> dict:
    for attempt in range(3):
        try:
            r = httpx.get(url, params=params, timeout=30)
            r.raise_for_status()
            return r.json()["hourly"]
        except httpx.HTTPError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)
    raise AssertionError


def r1(xs):
    return [None if x is None else round(x, 1) for x in xs]


def main():
    for ev in json.loads((OUT / "events.json").read_text())["events"]:
        start = (date.fromisoformat(ev["from"]) - timedelta(days=LEAD_DAYS)).isoformat()
        out = {}
        for d in ev["districts"]:
            p = {"latitude": d["lat"], "longitude": d["lon"], "timezone": "Asia/Kolkata", "start_date": start,
                 "end_date": ev["to"]}
            w = get(WEATHER, p | {"hourly": "temperature_2m,wind_speed_10m,visibility"})
            a = get(AIR, p | {"hourly": "pm2_5,pm10"})
            assert w["time"] == a["time"], d["districtId"]
            out[d["districtId"]] = {"start": w["time"][0], "tempC": r1(w["temperature_2m"]),
                                    "windKmh": r1(w["wind_speed_10m"]),
                                    "visibilityM": [None if v is None else round(v) for v in w["visibility"]],
                                    "pm25": r1(a["pm2_5"]), "pm10": r1(a["pm10"])}
        (OUT / f"{ev['eventId']}.json").write_text(json.dumps(out, separators=(",", ":")))
        print(ev["eventId"], {k: len(v["tempC"]) for k, v in out.items()})


if __name__ == "__main__":
    main()
