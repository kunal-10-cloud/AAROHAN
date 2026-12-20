"""Phase 6 Time Machine (pure): run the live risk engine hour by hour over stored history.

The replay scores a reference adult (18-59, no conditions, no heater) on observed readings only (nowcast, no
forecast). The peak is the event's documented time from its source (onsetAt), or else the top-scoring hour in the
window. With onsetAt, the peak is the first danger hour on the documented day ("missed" if there is none);
"would have warned" is the first danger hour in the HORIZON (72) hours before it (the live engine looks 72 hours
ahead), leadHours is the gap, and dangerHours counts danger hours in those 72 hours (how often the alarm was on).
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


def district_replay(district_id: str, rows: list[dict], window: tuple[str, str], terrain: str = "plains",
                    onset: str | None = None) -> dict:
    """window = (from, to) dates of the event; rows may start earlier (lead-in days). onset: documented event time."""
    tl = member_timeline(REFERENCE, rows, terrain, "none")
    if onset:  # the event day per its source; from the stated hour when the source gives one
        day = [i for i, p in enumerate(tl) if p["ts"] >= onset and p["ts"][:10] == onset[:10]]
        peak = next((i for i in day if tl[i]["level"] == WARN_LEVEL), day[0] if day else len(tl) - 1)
        earliest = (datetime.fromisoformat(tl[peak]["ts"]) - timedelta(hours=HORIZON)).isoformat()
        before = [i for i in range(peak + 1) if tl[i]["ts"] >= earliest]
        if tl[peak]["level"] != WARN_LEVEL:
            status, warn, lead, danger = "missed", None, None, 0
        else:
            warn = next(i for i in before if tl[i]["level"] == WARN_LEVEL)
            status, lead = "warned", _gap(tl[warn]["ts"], tl[peak]["ts"])
            danger = sum(tl[i]["level"] == WARN_LEVEL for i in before[:-1])  # hours at danger in the 72 h before
    else:
        inside = [i for i, p in enumerate(tl) if window[0] <= p["ts"][:10] <= window[1]]
        peak = max(inside, key=lambda i: tl[i]["score"])  # first hour with the top score
        earliest = (datetime.fromisoformat(tl[peak]["ts"]) - timedelta(hours=HORIZON)).isoformat()
        warn = next((i for i in range(peak + 1) if tl[i]["ts"] >= earliest and tl[i]["level"] == WARN_LEVEL), None)
        lead = _gap(tl[warn]["ts"], tl[peak]["ts"]) if warn is not None else None
        status = "warned" if warn is not None else "missed"
        danger = sum(tl[i]["level"] == WARN_LEVEL for i in range(peak) if tl[i]["ts"] >= earliest)
    hours = [{"ts": p["ts"], "score": p["score"], "level": p["level"], "top": max(p["hazards"], key=p["hazards"].get),
              "aqiIn": r["aqiIn"], "windChillC": r["windChillC"], "visibilityM": r["visibilityM"]}
             for p, r in zip(tl, rows, strict=True)]
    return {"districtId": district_id, "peakAt": tl[peak]["ts"], "peakScore": tl[peak]["score"],
            "warnedAt": tl[warn]["ts"] if warn is not None else None, "leadHours": lead,
            "status": status, "dangerHours": danger, "hours": hours}


def event_replay(event: dict, history: dict, terrain: dict[str, str]) -> dict:
    win = (event["from"], event["to"])
    ds = [district_replay(d, readings(d, h), win, terrain.get(d, "plains"), event.get("onsetAt"))
          for d, h in history.items()]
    return {"event": event, "coreVersion": CORE_VERSION, "method": "nowcast", "districts": ds}


def _gap(a: str, b: str) -> int:
    return int((datetime.fromisoformat(b) - datetime.fromisoformat(a)).total_seconds() // 3600)
