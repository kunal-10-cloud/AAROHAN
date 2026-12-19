# Phase 5 tech spec · Surge forecast and district officer dashboard

## Forecast model (`core/uplifts.py`)

For each district d, day t and category c (`resp`, `cardiac`, `paeds`):

```
expected(d,t,c) = baseline(d,c) × Π over drivers i of (1 + uplift(i,c) × activation(i, d, t − lag(i,c)))
```

- **baseline(d,c):** normal daily admissions, from `data/seed/baselines.json`, scaled by district population with a fixed rate per 100k. The assumption is shown on the Method page.
- **activation:** 0 to 1, from the Phase 2 hazard curves on the forecast readings, averaged over the day.
- **lag:** air → resp 1 day; cold → cardiac 0–1 day; infection → paeds 3 days.
- **uplift:** from published reports, each with a source in `data/history/uplifts/uplifts.json`:

| Driver | Category | Uplift range | Basis |
| --- | --- | --- | --- |
| Severe AQI | resp | +20% to +70% | Delhi hospital reports on high-AQI days |
| Severe AQI | paeds | +15% to +30% | Hospital reports of asthma/COPD rises (proxy) |
| Cold wave | cardiac | +10% to +15% | LNJP Hospital report |
| Flu season | paeds | +10% to +25% | Assumption, labelled as such |

- **Output:** midpoint as `expected`, the range ends as `low` and `high`.
- **Hospital split:** `expected(h,t,c) = expected(d,t,c) × beds(h,c) / Σ beds(district,c)`.
- **Capacity ratio:** `(occupied(h,c) + expected(h,t,c) − baseline(h,c)) / total(h,c)`, using `HospitalSnapshot`.
- **drivers[]:** top 2 by contribution, in plain words.

This is an explainable model built from published uplifts, not a model trained on patient data. Phase 6 backtests its timing.

## Lambdas (`services/surge/`)

| Lambda | Trigger | Does |
| --- | --- | --- |
| `surge_daily` | EventBridge 06:00 IST + manual | Compute district and hospital forecasts; write `Forecasts`; publish `surge.alert` per P5-FR5/FR6 |
| `surge_api` | API Gateway | Serve forecasts and the district dashboard |

## APIs

| Method | Path | Who | Returns |
| --- | --- | --- | --- |
| GET | `/forecast/hospitals/{id}?days=7` | staff/admin of it, officer, authority | Per-category series with range and capacity ratio |
| GET | `/forecast/districts/{id}?days=7` | officer, authority | District series and hospital ranking |
| GET | `/district/{id}/overview?frame` | officer (own), authority | KPIs, hospitals, compliance (from Phase 12 rollups) |
| GET | `/district/{id}/transfers?status` | officer | Transfers with waiting time |
| GET | `/district/{id}/sos?status` | officer | SOS counts and escalations (no household data) |
| GET | `/meta/method` | any signed-in | Uplifts, sources, baseline assumption |

## Data

`Forecasts`: PK `scope` (`district#UP-KNP` or `hospital#UP-KNP-H01`), SK `date#2026-12-20#resp`; attributes `expected`, `low`, `high`, `capacityRatio`, `drivers[]`, `lowConfidence`, `alertedRatio`. GSI `byDate` (PK `date`, SK `capacityRatio`).

## Frontend

- Hospital: `/hospital/forecast` with `ForecastChart` (Recharts area for range, line for expected, dashed line for capacity).
- District (`web/src/district/`): `DistrictHome`, `HospitalRankTable`, `HospitalMap`, `HospitalDetailReadOnly`, `TransfersTable`, `SosSummary`, `FrameSwitch`, links to Phase 8 tools.
