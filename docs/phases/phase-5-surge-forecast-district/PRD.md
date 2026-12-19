# Phase 5 PRD · Surge forecast and district officer dashboard

| Field | Value |
| --- | --- |
| Priority | P0 |
| Owner | Person A (forecast), Person B (district dashboard) |
| Time box | 5 h |
| Depends on | Phase 0 contracts; reads `Readings` (Phase 1) and `HospitalSnapshot` (Phase 11), fixtures until live |
| Consumers | Hospital staff and admins (own forecast), district officers, health authorities (Phase 12), Time Machine (Phase 6) |
| Decisions applied | D-06, D-07, D-25 |

## 1. Problem

Smog and cold waves are forecast days ahead, but hospitals only see the surge when patients arrive. District officers have no single view of their hospitals, transfers, SOS and reports.

## 2. Goal

1. Forecast expected respiratory, cardiac and paediatric load for the next 7 days for every district and every hospital, compare it with capacity, and alert the right people when it will exceed capacity.
2. Give district officers one dashboard for their district.

## 3. Non-goals

- A model trained on patient data (none is available).
- Editing hospital data (Phase 11; officers are read-only on hospitals).
- The state-level view (Phase 12).

## 4. User stories

| ID | As | I want | So that |
| --- | --- | --- | --- |
| P5-US1 | a hospital admin | my hospital's expected load for 7 days by category, with its reasons | I prepare staff, beds and oxygen |
| P5-US2 | hospital staff | an alert when my hospital is expected to cross capacity | we prepare early |
| P5-US3 | a district officer | all my hospitals ranked by expected strain | I support the right ones |
| P5-US4 | a district officer | live capacity, transfers, SOS, reports, shelters and road status for my district in one place | I coordinate without phone calls |
| P5-US5 | anyone viewing a forecast | to see how it was calculated and its sources | I trust it |

## 5. Functional requirements

### 5.1 Forecast

| ID | Requirement |
| --- | --- |
| P5-FR1 | Daily at 06:00 IST (and on demand), compute expected admissions for 30 districts × 7 days × 3 categories (`resp`, `cardiac`, `paeds`) with low/high range |
| P5-FR2 | Split each district's expected load to its hospitals by their share of relevant beds (general/ICU for resp and cardiac, paediatric for paeds) |
| P5-FR3 | Each forecast lists the top 2 drivers in plain words |
| P5-FR4 | Capacity ratio per hospital and district: (currently occupied + expected extra) ÷ total beds of the relevant categories |
| P5-FR5 | Alert threshold 0.85 (open question Q-25): publish `surge.alert` with hospital, day, category, ratio and drivers; recipients per D-25 (hospital admin and staff, district officer, health authority) |
| P5-FR6 | No repeat alert for the same hospital, day and category unless the ratio rises by 0.05 or more |
| P5-FR7 | Forecasts using stale capacity (older than one shift) are marked "low confidence" |
| P5-FR8 | "Method and sources" page lists every uplift, its source and the baseline assumption |

### 5.2 District officer dashboard

| ID | Requirement |
| --- | --- |
| P5-FR9 | District home: KPIs (bed and ICU occupancy, oxygen low/critical count, ambulances available, open SOS, open transfers, compliance %), map of hospitals coloured by forecast strain, ranked hospital table |
| P5-FR10 | Hospital detail (read-only): latest snapshot by section, 7-day forecast chart per category with range band and capacity line, update history |
| P5-FR11 | Transfers in the district: list with status, waiting time, escalations |
| P5-FR12 | SOS in the district: count by status, escalated ones in detail (no household data) |
| P5-FR13 | Links to Phase 8 tools the officer manages: person-in-cold reports, night shelters and blankets, hill road status, death reports |
| P5-FR14 | Time-frame switch: live, next 7 days, past 7 days, past 30 days (same rollups as Phase 12, filtered to the district) |

## 6. Screens

| Screen | Route | Who |
| --- | --- | --- |
| Hospital forecast tab | `/hospital/forecast` | staff, admin |
| District home | `/district` | district officer |
| District hospital detail | `/district/h/:id` | district officer |
| District transfers | `/district/transfers` | district officer |
| District SOS | `/district/sos` | district officer |
| Method and sources | `/method` | everyone signed in |

## 7. Non-functional requirements

- Forecast run for all districts and hospitals under 60 s.
- District home under 2 s (rollups).
- Same `core` forecast code used by the Time Machine (Phase 6).

## 8. Success metrics

- The demo scenario shows Kanpur district hospital crossing ICU capacity on a named day, with drivers, and all four recipient roles receive the alert.
- A district officer finds the most strained hospital in under 10 seconds.

## 9. Open questions

| # | Question |
| --- | --- |
| Q-25 | Is 0.85 the right alert threshold, and should it differ by category (for example ICU at 0.80)? |
| Q-26 | Should hospitals be able to enter their own normal daily admissions to replace the estimated baseline? |
