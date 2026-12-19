"""AQI / weather trend: daily series for the past N days plus the next 3 forecast days (Open-Meteo, modelled).

daily() is pure; fetch() does HTTP or reads saved snapshots (USE_SNAPSHOT=true), like ingest.fetch.
"""
import json
import os
from datetime import date

from aarohan_core.ingest import SNAPSHOT_DIR, _get, aqi_in

MAX_DAYS, FORECAST_DAYS = 30, 3
SOURCES = {
    "open-meteo-trend-air": ("https://air-quality-api.open-meteo.com/v1/air-quality", "pm2_5,pm10"),
    "open-meteo-trend-weather": ("https://api.open-meteo.com/v1/forecast", "temperature_2m,visibility"),
}
SOURCE_NOTE = "Open-Meteo air-quality (CAMS) and weather models; modelled, not station readings"


def _by_day(hourly: dict, field: str) -> dict[str, list[float]]:
    out: dict[str, list[float]] = {}
    for t, v in zip(hourly["time"], hourly[field], strict=True):
        if v is not None:
            out.setdefault(t[:10], []).append(v)
    return out


def daily(air: dict, weather: dict, today: date, days: int) -> list[dict]:
    """One point per day from today-days .. today+3. PM is the 24h mean (as CPCB AQI uses); temp and visibility
    are the day's minimum. Days up to today are 'observed' (model analysis), later days 'forecast'."""
    pm25, pm10 = _by_day(air["hourly"], "pm2_5"), _by_day(air["hourly"], "pm10")
    temp, vis = _by_day(weather["hourly"], "temperature_2m"), _by_day(weather["hourly"], "visibility")
    mean = lambda d, k: round(sum(d[k]) / len(d[k]), 1) if d.get(k) else None  # noqa: E731
    lo = lambda d, k: min(d[k]) if d.get(k) else None  # noqa: E731
    out = []
    for offset in range(-days, FORECAST_DAYS + 1):
        k = date.fromordinal(today.toordinal() + offset).isoformat()
        p25, p10 = mean(pm25, k), mean(pm10, k)
        out.append({"date": k, "kind": "forecast" if offset > 0 else "observed", "pm25": p25, "pm10": p10,
                    "aqiIn": aqi_in(p25, p10), "minTempC": lo(temp, k), "minVisibilityM": lo(vis, k)})
    return out


def fetch(district: dict, today: date, use_snapshot: bool | None = None) -> tuple[dict, dict]:
    """Return (air, weather) raw JSON covering the past MAX_DAYS and FORECAST_DAYS ahead."""
    if use_snapshot is None:
        use_snapshot = os.environ.get("USE_SNAPSHOT") == "true"
    did, raw = district["districtId"], []
    for source, (url, fields) in SOURCES.items():
        if use_snapshot:
            files = sorted((SNAPSHOT_DIR / source).glob(f"*/{did}.json"))
            if not files:
                raise FileNotFoundError(f"no snapshot for {source}/{did}")
            raw.append(json.loads(files[-1].read_text()))
            continue
        body = _get(url, {"latitude": district["lat"], "longitude": district["lon"], "hourly": fields,
                          "timezone": "Asia/Kolkata", "past_days": MAX_DAYS, "forecast_days": FORECAST_DAYS + 1})
        path = SNAPSHOT_DIR / source / today.isoformat() / f"{did}.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(body))
        raw.append(body)
    return raw[0], raw[1]
