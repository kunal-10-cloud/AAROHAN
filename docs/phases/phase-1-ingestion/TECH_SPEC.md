# Phase 1 · Data ingestion and history

**Goal:** real, current weather and air-quality data plus past winters for 30 districts, refreshed every hour. **Time box: 3 hours. Owner: Data.**

## User stories

- As the risk engine, I need hourly readings and a 72-hour forecast for every district.
- As the surge forecaster, I need a 7-day forecast of minimum temperature, PM2.5 and visibility.
- As the Time Machine, I need hourly history for the winters of 2023–24, 2024–25 and 2025–26.

## Sources

| Data | Source | Notes |
| --- | --- | --- |
| Temperature, wind, humidity, visibility (forecast) | Open-Meteo Forecast API | Free, no key, hourly, 7+ days |
| PM2.5, PM10 (forecast and recent) | Open-Meteo Air Quality API | CAMS model data, hourly |
| Weather history | Open-Meteo Historical (archive) API | Hourly, many years back |
| Air-quality history | Open-Meteo Air Quality API with `start_date`/`end_date` | Check how far back it goes for India |
| Measured AQI (optional) | CPCB via data.gov.in | Needs an API key; use for validation and the "live station" badge |

The **Indian AQI is computed by us** from PM2.5 and PM10 using CPCB breakpoints (`core/aqi.py`):

| Band | AQI | PM2.5 (µg/m³, 24h) | PM10 (µg/m³, 24h) |
| --- | --- | --- | --- |
| Good | 0–50 | 0–30 | 0–50 |
| Satisfactory | 51–100 | 31–60 | 51–100 |
| Moderate | 101–200 | 61–90 | 101–250 |
| Poor | 201–300 | 91–120 | 251–350 |
| Very Poor | 301–400 | 121–250 | 351–430 |
| Severe | 401–500 | 250+ | 430+ |

Verify these breakpoints against the CPCB national AQI document before shipping. Wind chill uses the standard formula (valid at 10°C or below with wind above 4.8 km/h).

## Backend

- **`ingest_hourly` Lambda** (EventBridge, every hour at :05):
  - For each district, fetch forecast and air quality (72 h hourly plus 7-day daily) in parallel with `asyncio` + `httpx`.
  - Compute `aqiIn` and `windChillC`, and upsert into `Readings` with `isForecast` set.
  - Write the raw JSON to `s3://…/raw/open-meteo/<date>/`.
  - Retry 3 times with backoff. If a district fails, log it and continue with the rest.
- **`backfill_history`** (run once from a script or a manual Lambda):
  - Pull hourly data for 1 Nov to 28 Feb of each of the 3 past winters for the 30 districts.
  - Write Parquet partitioned by state, district and year (pandas + pyarrow via the AWS SDK for pandas layer).
- **`events.json`:** 8–12 hand-curated past events. Each has a date range, districts, type (`aqiPeak`, `coldWave`, `fog`), a one-line summary and a news URL. These drive the Time Machine.

## API

- `GET /districts/{id}/readings?from&to` returns `Reading[]`.

## Database

- Writes `Readings` (see `02-data-model.md`) with a 30-day TTL.

## Tasks

- [ ] Write `core/aqi.py` with unit tests at each breakpoint edge.
- [ ] Build the `ingest_hourly` Lambda and its EventBridge schedule.
- [ ] Write the backfill script and upload the Parquet files.
- [ ] Curate `events.json` (Delhi Nov 2024 AQI peak, Jan 2024 north India cold wave, Dec 2025 Yamuna Expressway fog, others).
- [ ] Build the readings API Lambda.

## Done when

- `Readings` holds the current hour and 72 hours of forecast for all 30 districts.
- S3 holds history for 3 winters, and one Parquet file opens in pandas.
- The ingest run takes under 60 s and its CloudWatch log shows 30 of 30 districts succeeded.

## Demo fallback

If the APIs go down during recording, the Lambda reads from the latest `raw/` snapshot (`USE_SNAPSHOT=true`).
