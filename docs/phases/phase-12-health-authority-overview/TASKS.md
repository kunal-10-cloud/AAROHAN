# Phase 12 tasks and test plan

Owners: **A** = Person A, **B** = Person B.

## Tickets

| ID | Ticket | Owner | Est (h) | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| AU-01 | `Rollups` table; `live` and `daily` rollup Lambdas and schedules | A | 1.0 | Phase 11 tables (or fixtures) | Rollups match hand-computed values on fixtures |
| AU-02 | `forecast` and `flows` rollups | A | 0.5 | Phase 5, Phase 11 | Matrix counts match `Transfers` |
| AU-03 | Authority APIs with frame handling and CSV export | A | 0.75 | AU-01 | Each frame returns correct date ranges |
| AU-04 | Summary endpoint (if Q-12 = AI) | A | 0.5 | AU-03 | Summary mentions only numbers present in the input |
| AU-05 | District boundaries GeoJSON for 30 districts | A | 0.25 | none | Renders and lines up with the base map |
| AU-06 | Overview: KPIs, frame switch, map, ranked table, summary | B | 1.0 | P0 mocks | All frames switch without reload |
| AU-07 | Forecast, flows, logistics, trends, data quality views | B | 1.25 | P0 mocks | Each view renders from fixtures and live |
| AU-08 | District drill-down (read-only) | B | 0.5 | AU-06 | Links to hospital details without edit controls |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| Rollup correctness | Unit | Fixture data → expected aggregates |
| Frames | Unit | Live, 7, 30, season return the right periods (IST boundaries) |
| Read-only | Unit (Cedar) | Every write action denied for `health_authority` |
| Scope | Unit (Cedar) | Authority of state A can't read state B |
| Summary faithfulness | Eval | Numbers in the text all appear in the input JSON |
| Dashboard | End to end | Playwright: switch frames, drill into Kanpur, export CSV |
