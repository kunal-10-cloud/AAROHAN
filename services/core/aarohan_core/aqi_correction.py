"""Correct Open-Meteo modelled PM2.5 toward CPCB station PM2.5.

Linear model in log space, trained by scripts/train_aqi_correction.py; coefficients live in models/aqi_correction.json
so the Lambda needs no scikit-learn. Pure: no I/O beyond reading the packaged JSON once.
"""
import json
import math
from functools import cache
from pathlib import Path

_MODEL_PATH = Path(__file__).parent / "models" / "aqi_correction.json"


@cache
def load_model() -> dict:
    return json.loads(_MODEL_PATH.read_text())


def features(pm25: float, wind_kmh: float, humidity: float, temp_c: float, blh_m: float, hour: int) -> list[float]:
    """Feature vector; order must match FEATURES in the training script."""
    return [math.log1p(max(pm25, 0.0)), wind_kmh, humidity, temp_c, math.log1p(max(blh_m, 0.0)),
            math.sin(2 * math.pi * hour / 24), math.cos(2 * math.pi * hour / 24)]


def correct(pm25: float | None, wind_kmh: float | None, humidity: float | None, temp_c: float | None,
            blh_m: float | None, hour: int, model: dict | None = None) -> float | None:
    """Corrected PM2.5 (ug/m3), or None when any input is missing."""
    if None in (pm25, wind_kmh, humidity, temp_c, blh_m):
        return None
    m = model or load_model()
    x = features(pm25, wind_kmh, humidity, temp_c, blh_m, hour)
    z = m["intercept"] + sum(c * (v - mu) / sd for c, v, mu, sd in zip(m["coef"], x, m["mean"], m["scale"], strict=True))
    return round(max(math.expm1(z), 0.0), 1)
