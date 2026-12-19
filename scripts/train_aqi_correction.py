"""Train the PM2.5 correction model: Open-Meteo modelled PM2.5 + weather -> CPCB station PM2.5.

Station data: OpenAQ public archive (s3://openaq-data-archive, keyless). Model inputs: Open-Meteo air-quality API (pm2_5)
and historical-forecast API (weather). The archive has no CPCB station data from Nov 2022 to Jan 2025, so we train on
winter 2025-26 (Oct-Feb) and hold out the current winter (1 Oct - 15 Dec 2026), never seen in training.
Ridge regression in log space, solved in pure Python so neither training nor the Lambda needs numpy/sklearn.
Downloads are cached under data/aqi_cache/ (gitignored). Writes the model JSON into aarohan_core and
data/aqi_correction_eval.md. Run: python scripts/train_aqi_correction.py
# shortcut: runs locally; move to a SageMaker training job if the data grows past one laptop.
"""
import csv
import gzip
import io
import json
import math
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import boto3
import httpx
from botocore import UNSIGNED
from botocore.config import Config
from botocore.exceptions import ClientError

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "services" / "core"))
from aarohan_core.aqi_correction import correct, features
from aarohan_core.ingest import aqi_in

CACHE = ROOT / "data" / "aqi_cache"
MODEL_OUT = ROOT / "services" / "core" / "aarohan_core" / "models" / "aqi_correction.json"
REPORT_OUT = ROOT / "data" / "aqi_correction_eval.md"
BUCKET = "openaq-data-archive"
# OpenAQ location ids, found by scanning the archive's locationid= prefixes and reading each file's name and lat/lon
# (the location listing API needs a key). city -> [(id, name, lat, lon)]
STATIONS = {
    "Delhi": [(5613, "ITO - CPCB", 28.628624, 77.24106), (6358, "Mandir Marg - DPCC", 28.636429, 77.201067),
              (235, "Anand Vihar - DPCC", 28.646835, 77.316032)],
    "Kanpur": [(5662, "Nehru Nagar - UPPCB", 26.4703136, 80.3229863), (234568, "FTI Kidwai Nagar - UPPCB", 26.428282, 80.327067)],
    "Lucknow": [(5659, "Lalbagh - CPCB", 26.8458805, 80.9365541), (7140, "Gomti Nagar - UPPCB", 26.86812, 81.005119)],
    "Patna": [(5652, "IGSC Planetarium - BSPCB", 25.5941, 85.1376), (10599, "Rajbansi Nagar - BSPCB", 25.599486, 85.113666)],
    "Amritsar": [(5551, "Golden Temple - PPCB", 31.62, 74.876512)],
    "Jaipur": [(5612, "Shastri Nagar - RSPCB", 26.9502929, 75.730943), (5635, "Adarsh Nagar - RSPCB", 26.902909, 75.836858)],
}
WINTERS = {"2025-26": (date(2025, 10, 1), date(2026, 2, 28)), "2026-27": (date(2026, 10, 1), date(2026, 12, 15))}
TRAIN, TEST = ("2025-26",), "2026-27"
FEATURES = ["log1p_pm25_model", "wind_kmh", "humidity", "temp_c", "log1p_blh_m", "hour_sin", "hour_cos"]
ALPHA = 1.0
WEATHER = ("https://historical-forecast-api.open-meteo.com/v1/forecast",
           "temperature_2m,relative_humidity_2m,wind_speed_10m,boundary_layer_height")
AIR = ("https://air-quality-api.open-meteo.com/v1/air-quality", "pm2_5")


def _s3():
    return boto3.client("s3", region_name="us-east-1", config=Config(signature_version=UNSIGNED, max_pool_connections=32))


def station_day(s3, loc: int, d: date) -> dict[str, float]:
    """{'YYYY-MM-DDTHH:00': mean pm25} for one station-day (raw data is 15-minute), cached as JSON."""
    path = CACHE / "openaq" / str(loc) / f"{d}.json"
    if path.exists():
        return json.loads(path.read_text())
    key = f"records/csv.gz/locationid={loc}/year={d.year}/month={d.month:02d}/location-{loc}-{d:%Y%m%d}.csv.gz"
    acc: dict[str, list[float]] = {}
    try:
        body = gzip.decompress(s3.get_object(Bucket=BUCKET, Key=key)["Body"].read()).decode()
        for r in csv.DictReader(io.StringIO(body)):
            v = float(r["value"])
            if r["parameter"] == "pm25" and r["datetime"].endswith("+05:30") and 0 < v < 1500:
                acc.setdefault(r["datetime"][:13] + ":00", []).append(v)
    except ClientError as e:
        if e.response["Error"]["Code"] not in ("NoSuchKey", "404"):
            raise
    out = {h: sum(v) / len(v) for h, v in acc.items()}
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(out))
    return out


def open_meteo(kind: str, lat: float, lon: float, start: date, end: date) -> dict:
    url, fields = WEATHER if kind == "weather" else AIR
    path = CACHE / "open-meteo" / kind / f"{lat:.3f}_{lon:.3f}_{start}.json"
    if path.exists():
        return json.loads(path.read_text())
    for attempt in range(4):
        try:
            r = httpx.get(url, params={"latitude": lat, "longitude": lon, "hourly": fields, "timezone": "Asia/Kolkata",
                                       "start_date": str(start), "end_date": str(end)}, timeout=60)
            r.raise_for_status()
            break
        except httpx.HTTPError:
            if attempt == 3:
                raise
            time.sleep(5 * 2 ** attempt)
    h = r.json()["hourly"]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(h))
    return h


def rows_for(city: str, winter: str) -> list[dict]:
    start, end = WINTERS[winter]
    days = [start + timedelta(n) for n in range((end - start).days + 1)]
    s3, out = _s3(), []
    for loc, _name, lat, lon in STATIONS[city]:
        with ThreadPoolExecutor(16) as ex:
            obs = {}
            for d in ex.map(station_day, [s3] * len(days), [loc] * len(days), days):
                obs.update(d)
        if not obs:
            continue
        w, a = open_meteo("weather", lat, lon, start, end), open_meteo("air", lat, lon, start, end)
        aidx = {t: i for i, t in enumerate(a["time"])}
        for i, t in enumerate(w["time"]):
            j = aidx.get(t)
            vals = (a["pm2_5"][j] if j is not None else None, w["wind_speed_10m"][i], w["relative_humidity_2m"][i],
                    w["temperature_2m"][i], w["boundary_layer_height"][i])
            if t in obs and None not in vals:
                inp = (*vals, int(t[11:13]))
                out.append({"city": city, "obs": obs[t], "model": vals[0], "inp": inp, "x": features(*inp)})
    return out


def fit_ridge(X: list[list[float]], y: list[float], alpha: float) -> dict:
    """Standardise X, solve (Z'Z + alpha I) w = Z'(y - mean y) by Gaussian elimination."""
    n, k = len(X), len(X[0])
    mean = [sum(r[c] for r in X) / n for c in range(k)]
    scale = [math.sqrt(sum((r[c] - mean[c]) ** 2 for r in X) / n) or 1.0 for c in range(k)]
    Z = [[(r[c] - mean[c]) / scale[c] for c in range(k)] for r in X]
    ym = sum(y) / n
    A = [[sum(z[i] * z[j] for z in Z) + (alpha if i == j else 0.0) for j in range(k)] for i in range(k)]
    b = [sum(z[i] * (t - ym) for z, t in zip(Z, y, strict=True)) for i in range(k)]
    for c in range(k):
        p = max(range(c, k), key=lambda r: abs(A[r][c]))
        A[c], A[p], b[c], b[p] = A[p], A[c], b[p], b[c]
        for r in range(k):
            if r != c:
                f = A[r][c] / A[c][c]
                A[r] = [a - f * ac for a, ac in zip(A[r], A[c], strict=True)]
                b[r] -= f * b[c]
    return {"intercept": ym, "coef": [b[i] / A[i][i] for i in range(k)], "mean": mean, "scale": scale}


def category(pm25: float) -> int:
    return min(sum(aqi_in(pm25, None) > edge for edge in (50, 100, 200, 300, 400)), 5)


def metrics(pairs: list[tuple[float, float]]) -> tuple[float, float, float, float]:
    """(MAE, RMSE, bias pred-obs, AQI-category accuracy %) for (pred, obs) pairs."""
    n = len(pairs)
    err = [p - o for p, o in pairs]
    return (sum(map(abs, err)) / n, math.sqrt(sum(e * e for e in err) / n), sum(err) / n,
            100 * sum(category(p) == category(o) for p, o in pairs) / n)


def main() -> None:
    data = {w: [r for c in STATIONS for r in rows_for(c, w)] for w in WINTERS}
    train = [r for w in TRAIN for r in data[w]]
    model = fit_ridge([r["x"] for r in train], [math.log1p(r["obs"]) for r in train], ALPHA)
    model |= {"features": FEATURES, "target": "log1p(station_pm25)", "alpha": ALPHA, "trainedOn": list(TRAIN),
              "heldOut": TEST, "trainRows": len(train)}
    lines = ["# PM2.5 correction: held-out winter " + TEST, "",
             f"Train rows: {len(train)} ({', '.join(TRAIN)}). Test rows: {len(data[TEST])}.", "",
             "| City | Hours | MAE raw | MAE corr | RMSE raw | RMSE corr | Bias raw | Bias corr | Cat acc raw % | Cat acc corr % |",
             "|---|---|---|---|---|---|---|---|---|---|"]
    stats = {}
    for city in [*STATIONS, "All"]:
        rows = [r for r in data[TEST] if city in ("All", r["city"])]
        if not rows:
            continue
        raw = metrics([(r["model"], r["obs"]) for r in rows])
        cor = metrics([(correct(*r["inp"], model=model), r["obs"]) for r in rows])
        stats[city] = {"raw": raw, "corrected": cor}
        lines.append(f"| {city} | {len(rows)} | " + " | ".join(f"{a:.1f} | {b:.1f}" for a, b in zip(raw, cor, strict=True)) + " |")
    lines += ["", "Stations (OpenAQ location id, name):", ""]
    lines += [f"- {c}: " + "; ".join(f"{i} {n}" for i, n, *_ in s) for c, s in STATIONS.items()]
    model["heldOutMetrics"] = {c: {k: [round(x, 2) for x in v] for k, v in s.items()} for c, s in stats.items()}
    MODEL_OUT.parent.mkdir(parents=True, exist_ok=True)
    MODEL_OUT.write_text(json.dumps(model, indent=1) + "\n")
    REPORT_OUT.write_text("\n".join(lines) + "\n")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
