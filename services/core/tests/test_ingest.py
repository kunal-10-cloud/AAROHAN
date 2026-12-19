import json
from datetime import datetime
from pathlib import Path

import pytest

from aarohan_core.ingest import IST, aqi_in, to_readings, wind_chill

FIX = Path(__file__).resolve().parents[3] / "contracts" / "fixtures" / "open-meteo"


def test_parse_saved_kanpur_fixture():
    f = json.loads((FIX / "forecast-UP-KNP.json").read_text())
    a = json.loads((FIX / "air-UP-KNP.json").read_text())
    rows = to_readings("UP-KNP", f, a, datetime(2026, 12, 19, 6, 30, tzinfo=IST))
    assert len(rows) == 72
    assert rows[0]["ts"] == "2026-12-19T06:00:00+05:30" and rows[0]["isForecast"] is False
    assert rows[-1]["ts"] == "2026-12-22T05:00:00+05:30" and rows[-1]["isForecast"] is True
    for r in rows:
        assert r["aqiIn"] is not None and r["tempC"] is not None and r["visibilityM"] is not None


@pytest.mark.parametrize("pm25,expected", [(0, 0), (30, 50), (60, 100), (90, 200), (120, 300), (250, 400), (600, 500)])
def test_aqi_pm25_edges(pm25, expected):
    assert aqi_in(pm25, None) == expected


def test_aqi_takes_worse_pollutant():
    assert aqi_in(10, 350) == 300


def test_wind_chill_validity():
    assert wind_chill(12, 20) == 12  # too warm
    assert wind_chill(5, 4) == 5  # too calm
    assert wind_chill(5, 20) == pytest.approx(1.1, abs=0.1)
