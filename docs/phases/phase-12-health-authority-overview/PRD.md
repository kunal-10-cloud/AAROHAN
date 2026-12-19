# Phase 12 PRD · Health authority state overview

| Field | Value |
| --- | --- |
| Priority | P1 |
| Owner | Person A (rollups), Person B (dashboard) |
| Time box | 4 h |
| Depends on | Phase 0 contracts; reads Phase 11 snapshots and logs, Phase 5 forecasts, Phase 8 reports (fixtures until live) |
| Consumers | State health authorities; Phase 10 demo |
| Decisions applied | D-15, D-16, D-17, D-18 |

## 1. Problem

State health departments only see winter pressure on their hospitals after the fact, through calls and reports. They can't see in one place how capacity, patients, ambulances and supplies are flowing across districts, or how this winter compares with the last.

## 2. Goal

A read-only state dashboard that summarises how everything is working and flowing across the state, over four time frames: live, next 7 days, past 7/30 days and the whole season.

## 3. Non-goals

- Making changes (the authority is read-only, D-16).
- Patient-level data.
- Data from outside Aarohan.

## 4. User stories

| ID | As | I want | So that |
| --- | --- | --- | --- |
| P12-US1 | a state health official | to see which districts are under the most strain right now | I direct support where it's needed |
| P12-US2 | an official | to see the next 7 days of expected pressure | I plan staff and supplies ahead |
| P12-US3 | an official | trends for the past 7 and 30 days | I see if things are getting better or worse |
| P12-US4 | an official | a season view compared with last winter | I report and plan for next year |
| P12-US5 | an official | to see transfers, ambulances, supplies and blood flowing across districts | I spot shortages and bottlenecks |
| P12-US6 | an official | a plain-language summary of the period | I brief my seniors quickly |
| P12-US7 | an official | to see which hospitals aren't updating on time | I trust the data, or follow up |

## 5. Functional requirements

| ID | Requirement |
| --- | --- |
| P12-FR1 | A time-frame switch on every view: Live/today, Next 7 days, Past 7 days, Past 30 days, Season (1 Nov–28/29 Feb) |
| P12-FR2 | KPI row for the state: bed occupancy %, ICU occupancy %, hospitals with oxygen low/critical, ambulances available, open SOS, transfers today (requested/accepted/rejected), excess winter deaths reported, update compliance % |
| P12-FR3 | District map coloured by a chosen metric (occupancy, forecast strain, oxygen, compliance), with a ranked district table |
| P12-FR4 | Forecast view: per district, expected load against capacity for 7 days (from Phase 5), with the districts expected to cross capacity listed first |
| P12-FR5 | Flow view: transfers between districts as a matrix (from → to, counts, acceptance rate, median time to accept) |
| P12-FR6 | Logistics view: oxygen, ambulances, staff on duty, blood by group, supplies (cylinders, nebulisers/inhalers, vaccines/antivirals, blankets/warmers), night shelters and blankets, each by district with shortage flags |
| P12-FR7 | Trends view: daily series for the past 7/30 days and the season for occupancy, SOS, transfers, deaths and AQI/cold days |
| P12-FR8 | Season view compares this winter with last winter where data exists; otherwise says "no data for last winter" |
| P12-FR9 | Data quality panel: hospitals by update compliance, stale hospitals list |
| P12-FR10 | Summary panel for the chosen period (format per Q-12) |
| P12-FR11 | Drill-down: district → hospital (read-only) |
| P12-FR12 | Export the current view as CSV |

## 6. Screens

| Screen | Route |
| --- | --- |
| State overview (KPIs, map, ranked table, summary) | `/authority` |
| Forecast | `/authority/forecast` |
| Flows (transfers) | `/authority/flows` |
| Logistics | `/authority/logistics` |
| Trends and season | `/authority/trends` |
| Data quality | `/authority/data-quality` |
| District detail | `/authority/d/:districtId` |
| Time Machine (Phase 6) | `/authority/time-machine` |

Designed for desktop first (1280 px), usable on tablets and phones with stacked cards.

## 7. Non-functional requirements

- Overview loads in under 2 s (pre-computed rollups).
- Rollups refresh every 15 minutes for live; daily for history.
- Only aggregates: no individual SOS details, no household data.

## 8. Success metrics

- An official finds the most strained district and its cause in under 30 seconds.
- Every number on screen can be traced to its source table and time.

## 9. Open questions

| # | Question |
| --- | --- |
| Q-12 | Summary: AI-written narrative (Bedrock) with the numbers, or numbers only? |
| Q-22 | Last winter's data doesn't exist in Aarohan. Compare against seeded/estimated values, or only show weather/AQI comparisons? |
| Q-23 | Which metric should colour the map by default? |
