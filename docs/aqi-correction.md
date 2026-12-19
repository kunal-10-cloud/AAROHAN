# PM2.5 correction model (not wired in)

**Goal:** Open-Meteo's modelled PM2.5 reads lower than CPCB stations in Delhi. We tried one small model that maps modelled PM2.5 to measured station PM2.5.

**Result:** on the held-out winter it helps in 5 of 6 cities and overall, but it makes **Delhi worse**. Delhi is the city that motivated this work, so the model is **not** used by ingestion or the risk engine. The code and the artifact are kept so the experiment can be repeated.

## Data

- **Station PM2.5:** the OpenAQ public archive, `s3://openaq-data-archive/records/csv.gz/locationid=<id>/year=<y>/month=<m>/` (keyless, `--no-sign-request`). The OpenAQ locations API needs a key. To find the stations without one, we listed every `locationid=` prefix in the archive (56,938 of them), read one November 2026 file from each, and kept the CPCB, SPCB and DPCC stations near our districts. The raw data comes in 15-minute readings, which we average to hourly IST.
- **Gap:** the archive has **no CPCB station data from about November 2022 to January 2025**. The only Indian monitor covering that period is the US Embassy one (id 8118). So the planned split (train on 2022-23 and 2023-24, test on 2024-25) was not possible.
- **Model inputs:** the Open-Meteo air-quality API (`pm2_5`) and the Open-Meteo historical-forecast API (temperature, humidity, 10 m wind, boundary-layer height), queried at each station's lat/lon. Both are keyless.

| City | OpenAQ ids |
|---|---|
| Delhi | 5613 ITO (CPCB), 6358 Mandir Marg (DPCC), 235 Anand Vihar (DPCC) |
| Kanpur | 5662 Nehru Nagar, 234568 FTI Kidwai Nagar (UPPCB) |
| Lucknow | 5659 Lalbagh (CPCB), 7140 Gomti Nagar (UPPCB) |
| Patna | 5652 IGSC Planetarium, 10599 Rajbansi Nagar (BSPCB) |
| Amritsar | 5551 Golden Temple (PPCB) |
| Jaipur | 5612 Shastri Nagar, 5635 Adarsh Nagar (RSPCB) |

## Method

- **Model:** ridge regression (alpha 1, standardised features) of `log1p(station PM2.5)` on these features:
  - `log1p(model PM2.5)`
  - wind
  - humidity
  - temperature
  - `log1p(boundary-layer height)`
  - hour of day (as sin and cos)
- **Fitting:** one global model for all cities, solved in pure Python, so neither training nor any future Lambda needs numpy or scikit-learn.
- **Artifact:** coefficients are stored in `services/core/aarohan_core/models/aqi_correction.json`.
- **Apply function:** `aarohan_core.aqi_correction.correct()`.
- **Split:**
  - Train: winter 2025-26 (1 Oct 2025 to 28 Feb 2026), 36,849 station-hours.
  - Test: the current winter (1 Oct to 15 Dec 2026), 18,302 station-hours, never seen in training.
- **Reproduce:** `python scripts/train_aqi_correction.py`. Downloads are cached in `data/aqi_cache/` (gitignored). The script rewrites the JSON and `data/aqi_correction_eval.md`. It runs locally in about 3 minutes and could move to a SageMaker training job later if the data grows.

## Held-out results (µg/m³; bias is prediction minus observation; category = CPCB AQI band from PM2.5 alone)

| City | Hours | MAE raw → corr | RMSE raw → corr | Bias raw → corr | Category acc % raw → corr |
|---|---|---|---|---|---|
| Delhi | 4515 | 51.8 → **55.1** | 82.0 → **88.9** | -23.6 → **-41.4** | 36.0 → **29.5** |
| Kanpur | 3109 | 35.9 → 31.3 | 56.0 → 49.3 | 15.1 → 6.6 | 36.1 → 35.2 |
| Lucknow | 3103 | 40.6 → 25.4 | 60.0 → 42.0 | 23.1 → 4.0 | 32.1 → 40.0 |
| Patna | 2928 | 49.1 → 33.1 | 90.4 → 82.4 | 23.7 → 1.8 | 30.9 → 41.5 |
| Amritsar | 1586 | 40.2 → 22.2 | 56.1 → 29.3 | 20.1 → 4.9 | 28.1 → 43.6 |
| Jaipur | 3061 | 25.9 → 20.1 | 34.2 → 27.5 | -21.2 → 0.1 | 34.0 → 44.6 |
| All | 18302 | 41.4 → 33.8 | 67.7 → 62.8 | 2.6 → -7.7 | 33.5 → 37.9 |

We also tried a single variant after seeing these numbers: a train-mean rescale to undo the log-space shrinkage. It made results worse overall (category accuracy fell to 32.8%), so we dropped it. We tried nothing else, to avoid tuning on the test set.

## Limits

- **Short training data:** only one training winter, because of the archive gap.
- **Delhi is not fixed:** one global model shrinks Delhi's high readings toward other cities' levels. In this data, hourly modelled PM2.5 in Delhi is only about 24 µg/m³ low on average. Much of the Time Machine gap (model AQI about 333-390 vs reported 450-490) may come from comparing hourly AQI with CPCB's reported index, rather than from PM2.5 itself. `aqi_in` already notes that it uses hourly values, not 24-hour means.
- **Mismatched model inputs:** training uses past Open-Meteo data (air-quality reanalysis and historical forecasts), while live ingestion would use 1-4 day forecasts. Errors may differ.
- **Timestamps:** OpenAQ 15-minute timestamps are bucketed to the hour by their hour-of-day; whether they mark period start or end is not checked.
- **Next steps, if picked up again:** a per-city intercept, or predicting a 24-hour mean AQI, and a second training winter once more data exists.
