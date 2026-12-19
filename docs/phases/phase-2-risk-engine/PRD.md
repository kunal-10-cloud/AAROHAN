# Phase 2 PRD · Personal risk engine

| Field | Value |
| --- | --- |
| Priority | P0 |
| Owner | Person A |
| Time box | 3 h |
| Depends on | Phase 0 contracts; reads `Readings` (or `fixtures/readings.json`) and `Households` |
| Consumers | Phase 3 UI, Phase 4 agent, Phase 7 alerts, Phase 8a (through the API and `core` library) |

## Problem

AQI and temperature are published as raw numbers. A 70-year-old with a heart condition and a 6-year-old with asthma face different dangers from the same morning, and no one tells either of them what to do.

## Goal

For each household member, an explainable risk score for every hour of the next 72 hours, with up to three concrete actions in Hindi or English.

## Non-goals

- Diagnosis or medication advice.
- A trained machine learning model. Scoring is a transparent rule-based model; Phase 6 checks it against history.
- Indoor air measurement.

## Personas

| Persona | Profile | Main risk |
| --- | --- | --- |
| Ramesh | 68, Kanpur, cardiac, hypertension | Cold mornings |
| Riya | 6, Delhi, asthma | Severe AQI |
| Gupta household | Lucknow, angithi at night | Carbon monoxide |
| Pooja | 27, Patna, pregnant | AQI and CO |

## Functional requirements

| ID | Requirement |
| --- | --- |
| P2-FR1 | Compute five hazard sub-scores per hour (air, cold, fog, CO night, infection) from district readings |
| P2-FR2 | Apply each member's vulnerability multipliers (age band, conditions, pregnancy), capped at 2.0 per hazard |
| P2-FR3 | Combine into one score 0–100 and a level (safe, caution, high, danger) |
| P2-FR4 | Return the 72-hour timeline, the current hour, the peak hour and the best daylight window |
| P2-FR5 | Choose up to 3 actions from a rule table, filling slots such as `{bestHour}` |
| P2-FR6 | Return at least one plain-language reason ("why") for each high or danger level |
| P2-FR7 | Bedrock rewrites chosen actions into natural Hindi or English; it never changes the risk |
| P2-FR8 | Cache advice text by action ids, slots and language; fall back to static templates on any Bedrock error |
| P2-FR9 | Publish the scoring constants as `GET /meta/scoring` for the UI's "How we score" page |

## Non-functional requirements

- p95 under 800 ms with a cache hit; under 4 s on a cold Bedrock call.
- Pure functions in `core/scoring.py` with no AWS calls, so Phases 4, 6 and 7 reuse them unchanged.
- Deterministic: the same inputs always give the same score.

## Success metrics

- All persona test cases produce the expected level at their key hour.
- Advice cache hit rate above 80% after the first hour of the demo.

## Risks

| Risk | Mitigation |
| --- | --- |
| Multipliers look arbitrary to judges | Publish them, explain them, and backtest them in Phase 6 |
| Bedrock produces medical claims | System prompt forbids it, plus template fallback and a word filter |

## Open questions

- Do we add a per-member "sensitivity" slider in a later version? (Default: no.)
