# Phase 5 tasks and test plan

Owners: **A** = Person A, **B** = Person B.

## Tickets

| ID | Ticket | Owner | Est (h) | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| H-01 | `baselines.json` and `uplifts.json` with sources | A | 0.5 | none | Every uplift has a working source link |
| H-02 | `core/uplifts.py`: activation, lag, expected, range, drivers, hospital split, capacity ratio | A | 1.0 | H-01 | Unit tests with hand-computed values |
| H-03 | `surge_daily` Lambda, schedule, `Forecasts` table, `surge.alert` with de-duplication | A | 0.75 | H-02 | Demo scenario raises exactly one Kanpur ICU alert |
| H-04 | Forecast and district APIs; Method endpoint | A | 0.75 | H-03 | Responses validate against schemas |
| H-05 | Hospital forecast tab with `ForecastChart` | B | 0.5 | P0 mocks | Range band and capacity line render |
| H-06 | District home: KPIs, map, ranked table, frame switch | B | 1.0 | P0 mocks | Most strained hospital is first |
| H-07 | District hospital detail, transfers and SOS views | B | 0.75 | P0 mocks | Read-only; no edit controls |
| H-08 | Method and sources page | B | 0.25 | H-04 | Lists every uplift and the baseline assumption |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| Forecast maths | Unit | Hand-computed cases per driver, lag and cap |
| Hospital split | Unit | Shares sum to the district total |
| Alert threshold and de-dup | Unit | Ratios 0.84/0.85/0.86; repeat run with +0.03 sends nothing, +0.05 sends again |
| Recipients | Integration | `surge.alert` reaches admin, staff, officer, authority (Phase 7 notify) |
| Low confidence | Unit | Stale snapshot → flag set |
| Officer read-only | Unit (Cedar) | Officer can't update hospitals |
| Dashboard | End to end | Playwright: district home → Kanpur hospital → forecast chart |
