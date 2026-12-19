"""Phase 1 ingestion: Open-Meteo forecast + air quality -> hourly Readings for one district.

Pure parts (aqi_in, wind_chill, to_readings) have no I/O; fetch() does HTTP or reads saved snapshots.
"""
import json
import os
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx

IST = timezone(timedelta(hours=5, minutes=30))
HOURS = 72
TTL_DAYS = 30
SOURCES = {
    "open-meteo-forecast": ("https://api.open-meteo.com/v1/forecast",
                            "temperature_2m,apparent_temperature,wind_speed_10m,relative_humidity_2m,visibility"),
    "open-meteo-air": ("https://air-quality-api.open-meteo.com/v1/air-quality", "pm2_5,pm10,carbon_monoxide"),
}
SNAPSHOT_DIR = Path(os.environ.get("SNAPSHOT_DIR", Path(__file__).resolve().parents[3] / "data" / "snapshots"))

# CPCB breakpoints: (conc_lo, conc_hi, aqi_lo, aqi_hi). Last band is open-ended.
_PM25 = [(0, 30, 0, 50), (31, 60, 51, 100), (61, 90, 101, 200), (91, 120, 201, 300), (121, 250, 301, 400),
         (251, 500, 401, 500)]
_PM10 = [(0, 50, 0, 50), (51, 100, 51, 100), (101, 250, 101, 200), (251, 350, 201, 300), (351, 430, 301, 400),
         (431, 600, 401, 500)]


def _sub_index(c: float, bands) -> float:
    for c_lo, c_hi, a_lo, a_hi in bands:
        if c <= c_hi + 0.999:  # integer CPCB bands leave gaps like 30..31; fold them into the lower band
            return a_lo + (min(c, c_hi) - c_lo) * (a_hi - a_lo) / (c_hi - c_lo)
    return 500.0


def aqi_in(pm25: float | None, pm10: float | None) -> int | None:
    """Indian AQI = max of PM2.5 and PM10 sub-indices.
    # shortcut: uses the hourly value, CPCB uses 24h means; switch to a rolling 24h mean once history is stored."""
    subs = [_sub_index(v, b) for v, b in ((pm25, _PM25), (pm10, _PM10)) if v is not None]
    return round(max(subs)) if subs else None


def wind_chill(temp_c: float, wind_kmh: float) -> float:
    """Standard (Environment Canada / NWS metric) wind chill; air temperature outside its validity range."""
    if temp_c > 10 or wind_kmh <= 4.8:
        return temp_c
    v = wind_kmh ** 0.16
    return round(13.12 + 0.6215 * temp_c - 11.37 * v + 0.3965 * temp_c * v, 1)


def to_readings(district_id: str, forecast: dict, air: dict, now: datetime) -> list[dict]:
    """Join both hourly blocks by local time and return HOURS readings starting at now's hour (IST)."""
    start = now.astimezone(IST).replace(minute=0, second=0, microsecond=0).strftime("%Y-%m-%dT%H:%M")
    f, a = forecast["hourly"], air["hourly"]
    aidx = {t: i for i, t in enumerate(a["time"])}
    expires = int(now.timestamp()) + TTL_DAYS * 86400
    out = []
    for i, t in enumerate(f["time"]):
        if t < start:
            continue
        j = aidx.get(t)
        pm25, pm10, co = ((a["pm2_5"][j], a["pm10"][j], a["carbon_monoxide"][j]) if j is not None else (None,) * 3)
        temp, wind = f["temperature_2m"][i], f["wind_speed_10m"][i]
        if temp is None or wind is None:
            continue
        out.append({
            "districtId": district_id, "ts": f"{t}:00+05:30",
            "tempC": temp, "apparentC": f["apparent_temperature"][i], "windKmh": wind,
            "humidity": f["relative_humidity_2m"][i], "visibilityM": f["visibility"][i],
            "windChillC": wind_chill(temp, wind),
            "pm25": pm25, "pm10": pm10, "coUgm3": co, "aqiIn": aqi_in(pm25, pm10),
            "source": "open-meteo", "isForecast": t != start, "expiresAt": expires,
        })
        if len(out) == HOURS:
            break
    return out


def _get(url: str, params: dict) -> dict:
    for attempt in range(3):
        try:
            r = httpx.get(url, params=params, timeout=10)
            r.raise_for_status()
            return r.json()
        except httpx.HTTPError:
            if attempt == 2:
                raise
            time.sleep(2 ** attempt)
    raise AssertionError("unreachable")


def fetch(district: dict, now: datetime, use_snapshot: bool | None = None) -> tuple[dict, dict]:
    """Return (forecast, air) raw JSON. Live fetches are saved to SNAPSHOT_DIR/<source>/<date>/<districtId>.json;
    with USE_SNAPSHOT=true the latest saved snapshot is read instead.
    # shortcut: snapshots go to local disk (/tmp on Lambda), not s3://…/raw/; move to S3 for a durable fallback."""
    if use_snapshot is None:
        use_snapshot = os.environ.get("USE_SNAPSHOT") == "true"
    did = district["districtId"]
    raw = []
    for source, (url, fields) in SOURCES.items():
        if use_snapshot:
            files = sorted((SNAPSHOT_DIR / source).glob(f"*/{did}.json"))
            if not files:
                raise FileNotFoundError(f"no snapshot for {source}/{did}")
            raw.append(json.loads(files[-1].read_text()))
            continue
        body = _get(url, {"latitude": district["lat"], "longitude": district["lon"], "hourly": fields,
                          "timezone": "Asia/Kolkata", "forecast_days": 4})
        path = SNAPSHOT_DIR / source / now.astimezone(IST).date().isoformat() / f"{did}.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(body))
        raw.append(body)
    return raw[0], raw[1]
