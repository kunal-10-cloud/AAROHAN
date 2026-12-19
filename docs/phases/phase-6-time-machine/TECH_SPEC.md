# Phase 6 · Time Machine backtest

**Goal:** replay a real past winter event and show, day by day, what Aarohan would have flagged, next to what actually happened. This turns "we use past trends" into a live, provable demo. **Time box: 3 hours. Owner: Data, with Frontend for the screen.**

## User stories

- As a judge, I pick "Delhi, Nov 2024 AQI peak" and watch risk levels and surge alerts appear days before the news headlines.
- As a health official, I see how many days of warning each district would have had.

## Events (`history/events/events.json`)

8–12 curated events, all from winter 2022–23 onwards, because Open-Meteo air-quality history for India starts around Aug/Sep 2022 (see `docs/08-demo-datasets.md`). Each has `eventId`, `title`, `districts[]`, `from`, `to`, `type`, `whatHappened` (one line) and `sourceUrl`. Candidates:

| Event | Type | Districts |
| --- | --- | --- |
| Delhi AQI peak, Nov 2024 | aqiPeak | DL-NDL, HR-GGN, UP-GZB |
| North India cold wave, Jan 2024 | coldWave | UP-KNP, UP-LKO, BR-PAT, PB-ASR |
| Yamuna Expressway fog pile-up, 16 Dec 2025 | fog | UP-MTR, UP-AGR |
| Delhi angithi CO deaths, Jan 2024 | coldWave (CO) | DL-NDL |
| Manali snowfall stranding, Dec 2024 | coldWave (hills) | HP-KLU |

Check every date and link against its source before the demo.

## How the replay works

1. Load hourly readings for the event window, plus 7 days before it, from S3 Parquet.
2. Treat each past day D as "today": run `core.scoring` on the readings for D to D+3, and `core.uplifts` for D to D+6, using **only data available up to D**. Use observed values as the forecast; state this limitation in the UI ("perfect-forecast replay").
3. Record the first day each district crossed `high` or `danger`, and the first day a `capacityAlert` would have fired.
4. Compute the **lead time**: the event start date minus the first alert date.

The answer to the honest question "is this cheating?": the replay uses real observations as a stand-in for forecasts, so it shows the scoring logic works. Forecast error is the next step. Say so.

## API

- `GET /replay/events` returns the event list.
- `GET /replay?eventId=...` returns:

```json
{
  "event": { "...": "..." },
  "days": [{ "date": "2024-11-12", "districts": [{ "districtId": "DL-NDL", "aqiIn": 418, "level": "danger", "respExpected": 312, "capacityRatio": 0.91, "alert": true }] }],
  "leadTimeDays": { "DL-NDL": 2 }
}
```

Precompute replays into `s3://…/replays/<eventId>.json` with a script. The Lambda just serves the file (fast, cheap and deterministic for the demo).

## UI (`/authority/time-machine`)

- An event picker.
- A day slider with play and pause controls.
- The district map recoloured per day.
- A side panel with the "news that day" line and source link.
- A lead-time badge: "Flagged 2 days before".

## Tasks

- [ ] Curate and verify `events.json`.
- [ ] Replay script using `core` (the same code as production).
- [ ] Precompute the JSON files and upload them.
- [ ] Replay Lambda and API.
- [ ] Time Machine screen with slider and animation.

## Done when

- At least 3 events replay end to end.
- Each shows its lead time and source link.
- The replay uses the same `core` version as the live engine (version printed in the UI).
