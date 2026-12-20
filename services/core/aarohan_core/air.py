"""Air and weather at a point: Open-Meteo for a 0.1 degree cell (~11 km), cached an hour in Readings.

Cache row: districtId = cell#<lat>#<lon>, ts = air#<IST hour>, readings = JSON list (same shape as ingest.to_readings).
"""
import json
from collections.abc import Callable
from datetime import datetime

from aarohan_core.adapters.dynamo import get, put
from aarohan_core.ingest import IST, fetch, to_readings

SOURCE = "Open-Meteo air-quality (CAMS) and weather models; modelled, not station readings"
HOUR_FIELDS = ("ts", "aqiIn", "pm25", "tempC", "windChillC", "visibilityM")


def cell(lat: float, lon: float) -> tuple[float, float]:
    return round(lat, 1), round(lon, 1)


def cell_readings(lat: float, lon: float, now: datetime) -> tuple[list[dict], str]:
    """(readings for 72 hours from this hour, fetchedAt) for the cell holding lat/lon."""
    clat, clon = cell(lat, lon)
    hour = now.astimezone(IST).replace(minute=0, second=0, microsecond=0).isoformat()
    key = {"districtId": f"cell#{clat}#{clon}", "ts": "air#" + hour}
    if cached := get("Readings", key):
        return json.loads(cached["readings"]), cached["fetchedAt"]
    raw = fetch({"districtId": key["districtId"], "lat": clat, "lon": clon}, now, use_snapshot=False)
    readings = to_readings(key["districtId"], *raw, now)
    put("Readings", key | {"readings": json.dumps(readings), "fetchedAt": hour,
                           "expiresAt": int(now.timestamp()) + 2 * 3600})
    return readings, hour


def air_at_point(lat: float, lon: float, now: datetime) -> dict:
    readings, fetched = cell_readings(lat, lon, now)
    clat, clon = cell(lat, lon)
    return {"lat": clat, "lon": clon, "fetchedAt": fetched, "source": SOURCE,
            "hours": [{k: r.get(k) for k in HOUR_FIELDS} for r in readings[:73]]}


def place_readings(meta: dict, hq: tuple[float, float], now: datetime, hours: int,
                   district_readings: Callable[[], list[dict]]) -> tuple[list[dict], dict]:
    """Readings at the home cell when the household has a location, else the district's. Returns (readings, Place)."""
    readings, place = [], None
    if meta.get("lat") is not None and meta.get("lon") is not None:
        lat, lon = float(meta["lat"]), float(meta["lon"])
        try:
            readings = cell_readings(lat, lon, now)[0][:hours]
            place = {"source": "home", "lat": lat, "lon": lon}
        except Exception:  # noqa: BLE001 - Open-Meteo down: fall back to the district readings
            readings = []
    if not readings:
        readings = district_readings()
        place = {"source": "district", "lat": hq[0], "lon": hq[1]}
    aqi = readings[0].get("aqiIn") if readings else None
    return readings, place | {"aqiNow": None if aqi is None else int(aqi)}
