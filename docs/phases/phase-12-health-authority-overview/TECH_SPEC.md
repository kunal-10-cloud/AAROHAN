# Phase 12 tech spec · Health authority state overview

## Rollups (`services/rollups/`)

Dashboards never scan operational tables. A `rollup` Lambda pre-computes aggregates:

| Rollup | Schedule | Source | Key |
| --- | --- | --- | --- |
| `live` per district and state | every 15 min (EventBridge) | `HospitalSnapshot`, `Sos`, `Transfers`, `Shelters` | `state#UP / district#UP-KNP / live` |
| `daily` per district and state | 00:15 IST | `HospitalUpdates`, `Sos`, `Transfers`, `Reports`, `Readings` | `state#UP / day#2026-12-19` |
| `forecast` per district | after the Phase 5 06:00 run | `Forecasts` | `state#UP / fdate#2026-12-20` |
| `flows` per state per day | 00:15 IST | `Transfers` | `state#UP / day#… / from#UP-KNP / to#UP-LKO` |

Stored in table `Rollups` (PK `scope`, SK `period#…`). Past 7/30 days and season views read the `daily` items and sum or average them in the API.

## APIs

| Method | Path | Returns |
| --- | --- | --- |
| GET | `/authority/overview?state&frame` | KPIs, per-district metrics, compliance |
| GET | `/authority/forecast?state` | 7-day per-district load vs capacity |
| GET | `/authority/flows?state&frame` | Transfer matrix with counts, acceptance rate, median time |
| GET | `/authority/logistics?state&frame` | Per-district logistics with shortage flags |
| GET | `/authority/trends?state&frame&metric` | Daily series |
| GET | `/authority/data-quality?state` | Compliance per hospital |
| GET | `/authority/summary?state&frame` | Summary text (if Q-12 = AI) and its input numbers |
| GET | `/authority/export?state&view&frame` | CSV |

All require `health_authority` (own state) or `super_admin`; district officers get the same endpoints filtered to their district.

## Shortage flags

| Item | Flag when |
| --- | --- |
| Oxygen | status `low` or `critical`, or full cylinders below the threshold (Q-07) |
| ICU | occupancy ≥ 90% |
| Ambulances | available < 25% of fleet |
| Blood | any group below the threshold per group (Q-24) |
| Supplies | below the threshold per item (Q-07) |

## AI summary (if chosen)

Bedrock (Claude) receives only the aggregate numbers for the period as JSON and returns 4–6 sentences. The prompt forbids adding facts not in the JSON. The numbers are shown next to the text. Cached per state and frame for 15 minutes.

## Frontend (`web/src/authority/`)

`KpiTile`, `DistrictMap` (MapLibre choropleth from district boundaries GeoJSON), `RankedTable`, `FrameSwitch`, `FlowMatrix`, `LogisticsGrid`, `TrendChart` (Recharts), `CompliancePanel`, `SummaryCard`, `ExportButton`.

District boundaries: a simplified GeoJSON of the 30 districts in `data/geo/districts.geojson` (source to be recorded in `data/geo/README.md`).
