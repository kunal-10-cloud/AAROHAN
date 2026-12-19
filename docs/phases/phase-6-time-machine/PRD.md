# Phase 6 PRD · Time Machine backtest

| Field | Value |
| --- | --- |
| Priority | P0 (core of the demo, D-32) |
| Owner | Person A, with Person B for screens |
| Time box | 3 h |
| Depends on | Phase 0 contracts; S3 history (static files are enough to start) |
| Consumers | Judges; officials evaluating trust; Phase 10 demo |

## Problem

A forecast nobody has tested is a claim. Judges and officials will ask: "Would this have worked last winter?"

## Goal

Replay real past winter events day by day, show what Aarohan would have flagged and when, and compare it with what actually happened, with sources.

## Non-goals

- Statistical validation of forecast accuracy (that needs real admissions data).
- Replaying arbitrary date ranges for every district in real time (we precompute).

## User stories

| ID | As | I want | So that |
| --- | --- | --- | --- |
| P6-US1 | a judge | to pick a past event and press play | I see the system flag it before the headlines |
| P6-US2 | an official | to see the lead time per district | I can judge how much warning I'd have had |
| P6-US3 | a sceptic | to see the method and its limits | I trust the claim |

## Functional requirements

| ID | Requirement |
| --- | --- |
| P6-FR1 | List 8–12 curated events with title, type, districts, dates, a one-line "what happened" and a source link |
| P6-FR2 | For each event, precompute daily risk levels, expected admissions, capacity ratios and alerts, using only data up to each day |
| P6-FR3 | Compute lead time per district: event start minus first alert |
| P6-FR4 | Screen: event picker, play/pause day slider, map recoloured per day, "news that day" panel, lead-time badge |
| P6-FR5 | Show the limitation: "replay uses observed weather as a stand-in for forecasts" |
| P6-FR6 | Show the `core` version used, matching the live engine |

## Non-functional requirements

- Each replay loads in under 1 s (precomputed JSON).
- Replay code imports the same `core` package as production; no copy.

## Success metrics

- At least 3 events replay end to end, each with a positive lead time or an honest "no warning" result.

## Risks

| Risk | Mitigation |
| --- | --- |
| An event shows no early warning | Show it anyway; honesty scores better than cherry-picking |
| Wrong dates in curated events | Every event checked against its source before freeze |

## Open questions

- Include a "what if we'd had real hospital data" panel? (Default: no, it goes in the roadmap slide.)
