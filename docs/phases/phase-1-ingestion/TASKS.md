# Phase 1 tasks and test plan

Owners: **A** = Person A (backend, data, AI, infra), **B** = Person B (frontend, design, demo).

## Tickets

| ID | Ticket | Owner | Est | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| I-01 | `core/aqi.py`: CPCB sub-index for PM2.5 and PM10, overall AQI, band name | A | 0.5 | P0 | Unit tests at every breakpoint edge pass |
| I-02 | `core/weather.py`: wind chill, terrain-aware cold flags | A | 0.25 | P0 | Tests cover the validity limits (≤10°C, >4.8 km/h) |
| I-03 | `services/ingest/clients/open_meteo.py`: async client, retries, timeouts | A | 0.5 | P0 | Mocked-HTTP tests pass; 3 retries with backoff |
| I-04 | `services/ingest/handler.py`: fetch all districts in parallel, transform, `BatchWriteItem` | A | 0.5 | I-01–I-03 | Local run writes 30 × 72 items to DynamoDB Local |
| I-05 | SAM stack `p1-ingest.yaml`: `Readings` table, Lambda, EventBridge Scheduler, S3 bucket, IAM | A | 0.5 | P0 | Deployed; schedule visible; first run green |
| I-06 | Readings API Lambda and route | A | 0.25 | I-05 | `GET /districts/UP-KNP/readings` returns data that validates against the schema |
| I-07 | `data/backfill_history.py`: pull 3 winters and write Parquet to S3 | A | 0.75 | I-01 | 90 Parquet partitions exist; spot-check one in pandas |
| I-08 | Curate `history/events/events.json` with sources | A | 0.5 | none | 8+ events, each with a working URL |
| I-09 | Snapshot fallback flag | A | 0.25 | I-04 | With `USE_SNAPSHOT=true` and no network, a run still succeeds |
| I-10 | Metric `IngestDistrictsOk` plus structured logs | A | 0.25 | I-04 | Metric visible in CloudWatch |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| AQI breakpoints | Unit | Table-driven pytest, about 30 cases |
| Transform | Unit | Recorded Open-Meteo response → expected `Reading[]` |
| Partial failure | Unit | One district's HTTP call fails; the other 29 are written |
| Idempotency | Integration | Run twice for the same hour; item count unchanged |
| End to end | Smoke | Invoke the deployed Lambda; query `Readings` for 3 districts |
| History | Data check | Script asserts row counts per partition (about 120 days × 24 hours) |
