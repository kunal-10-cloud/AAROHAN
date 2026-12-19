# Phase 1 PRD · Data ingestion and history

| Field | Value |
| --- | --- |
| Priority | P0 |
| Owner | Person A |
| Time box | 3 h |
| Depends on | Phase 0 contracts (`Reading` schema, `districts.json`) |
| Consumers | Phases 2, 5, 6, 7, 8a (through the `Readings` table and S3, never through this phase's code) |

## Problem

Personal risk and surge forecasts are only as good as their inputs. Weather and air-quality data for North India is spread across agencies and formats, and Indian AQI must be computed from pollutant concentrations.

## Goal

Every hour, store current conditions and a 72-hour hourly plus 7-day daily forecast for 30 districts. Store three past winters of hourly data for the Time Machine.

## Non-goals

- Running our own weather model.
- Station-level (street-level) AQI. We work at district level.
- Flu surveillance ingestion (the infection hazard uses a seasonal curve plus a manual flag in the MVP).

## User stories

| ID | As | I want | So that |
| --- | --- | --- | --- |
| P1-US1 | the risk engine | hourly readings for the next 72 h per district | I can score each hour |
| P1-US2 | the surge forecaster | daily minimum temperature, mean PM2.5 and minimum visibility for 7 days | I can forecast admissions |
| P1-US3 | the Time Machine | hourly history for Nov–Feb of the last 3 winters | I can replay past events |
| P1-US4 | an operator | to know when ingest fails for a district | I can fix it before the demo |

## Functional requirements

| ID | Requirement |
| --- | --- |
| P1-FR1 | Fetch forecast weather (temperature, wind, humidity, visibility) and air quality (PM2.5, PM10) for 30 districts every hour at :05 |
| P1-FR2 | Compute Indian AQI (CPCB breakpoints; the higher of the PM2.5 and PM10 sub-indices) and wind chill per hour |
| P1-FR3 | Upsert one `Readings` item per district per hour, marked `isForecast` true or false |
| P1-FR4 | Store each raw API response in S3 `raw/` for audit and replay |
| P1-FR5 | Backfill history for 3 winters to S3 as Parquet, partitioned by state, district and year |
| P1-FR6 | Serve `GET /districts/{id}/readings?from&to` |
| P1-FR7 | Curate `events.json` with 8–12 verified past events |
| P1-FR8 | Fall back to the latest S3 snapshot when `USE_SNAPSHOT=true` |

## Non-functional requirements

- One run for 30 districts finishes in under 60 s.
- An upstream failure for one district never stops the others.
- Idempotent: re-running the same hour overwrites, never duplicates.
- Stays within Open-Meteo's free-tier fair use (about 720 calls an hour at most; we make 60).

## Success metrics

- 30 of 30 districts ingested in at least 95% of hourly runs during the hackathon.
- History files present for all 30 districts × 3 winters.

## Risks

| Risk | Mitigation |
| --- | --- |
| Air-quality history doesn't reach back 3 winters | Use what exists; record the earliest date in `events.json` notes |
| Model AQI differs from CPCB station AQI | Label it "modelled AQI"; optional CPCB comparison badge |

## Open questions

- Do we need CPCB station data for the demo, or is modelled AQI enough? (Default: modelled, with the label.)
