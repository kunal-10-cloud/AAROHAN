"""Phase 6 Time Machine (pure): run the live risk engine hour by hour over stored history.

The replay scores a reference adult (18-59, no conditions, no heater) on observed readings only (nowcast, no
forecast). The peak is the top-scoring hour inside the event window; "would have warned" is the first danger-level
hour in the HORIZON hours up to that peak (the live engine looks 72 hours ahead), and lead time is the gap in hours.
"""
from datetime import datetime, timedelta

from aarohan_core import __version__ as CORE_VERSION
from aarohan_core.ingest import aqi_in, wind_chill
from aarohan_core.risk import member_timeline

REFERENCE = {"ageBand": "18-59", "conditions": []}
WARN_LEVEL = "danger"
HORIZON = 72


def readings(district_id: str, h: dict) -> list[dict]:
    """Rebuild Readings-shaped rows from the compact column history (same derivations as ingest)."""
    t0 = datetime.fromisoformat(h["start"])
    out = []
    for i, (temp, wind) in enumerate(zip(h["tempC"], h["windKmh"], strict=True)):
        if temp is None or wind is None:
            continue
        out.append({"districtId": district_id, "ts": (t0 + timedelta(hours=i)).strftime("%Y-%m-%dT%H:%M") + ":00+05:30",
                    "tempC": temp, "windKmh": wind, "windChillC": wind_chill(temp, wind),
                    "visibilityM": h["visibilityM"][i], "aqiIn": aqi_in(h["pm25"][i], h["pm10"][i])})
    return out


def district_replay(district_id: str, rows: list[dict], window: tuple[str, str], terrain: str = "plains") -> dict:
    """window = (from, to) dates of the event; rows may start earlier (lead-in days)."""
    tl = member_timeline(REFERENCE, rows, terrain, "none")
    inside = [i for i, p in enumerate(tl) if window[0] <= p["ts"][:10] <= window[1]]
    peak = max(inside, key=lambda i: tl[i]["score"])  # first hour with the top score
    earliest = (datetime.fromisoformat(tl[peak]["ts"]) - timedelta(hours=HORIZON)).isoformat()
    warn = next((i for i in range(peak + 1) if tl[i]["ts"] >= earliest and tl[i]["level"] == WARN_LEVEL), None)
    hours = [{"ts": p["ts"], "score": p["score"], "level": p["level"], "top": max(p["hazards"], key=p["hazards"].get),
              "aqiIn": r["aqiIn"], "windChillC": r["windChillC"], "visibilityM": r["visibilityM"]}
             for p, r in zip(tl, rows, strict=True)]
    return {"districtId": district_id, "peakAt": tl[peak]["ts"], "peakScore": tl[peak]["score"],
            "warnedAt": tl[warn]["ts"] if warn is not None else None,
            "leadHours": _gap(tl[warn]["ts"], tl[peak]["ts"]) if warn is not None else None, "hours": hours}


def event_replay(event: dict, history: dict, terrain: dict[str, str]) -> dict:
    win = (event["from"], event["to"])
    ds = [district_replay(d, readings(d, h), win, terrain.get(d, "plains")) for d, h in history.items()]
    return {"event": event, "coreVersion": CORE_VERSION, "method": "nowcast", "districts": ds}


def _gap(a: str, b: str) -> int:
    return int((datetime.fromisoformat(b) - datetime.fromisoformat(a)).total_seconds() // 3600)
