# Phase 2 tasks and test plan

Owners: **A** = Person A (backend, data, AI, infra), **B** = Person B (frontend, design, demo).

## Tickets

| ID | Ticket | Owner | Est | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| R-01 | `core/scoring.py`: hazard curves (piecewise linear), terrain-aware cold anchors | A | 0.75 | P0 | Curve tests at every anchor and midpoint |
| R-02 | Vulnerability multipliers and caps | A | 0.25 | R-01 | Multiplier table tests for every trait |
| R-03 | Combination rule, levels, peak and best-window finder | A | 0.5 | R-02 | Persona tests pass (Ramesh, Riya, Gupta, Pooja) |
| R-04 | `core/actions.py`: rule table and slot filling, static templates in hi and en | A | 0.5 | R-03 | Every danger case returns at least one action |
| R-05 | `services/risk/advice.py`: Bedrock call, prompt, `AdviceCache` read and write, fallback | A | 0.5 | R-04 | Bedrock outage simulated; templates returned |
| R-06 | Risk Lambda: load household and readings, score, write `RiskSnapshots` | A | 0.5 | R-03 | Response validates against the `Risk` schema |
| R-07 | SAM stack `p2-risk.yaml`: tables, Lambda, route, IAM (read `Readings`, `Households`) | A | 0.25 | R-06 | `GET /households/{id}/risk` live |
| R-08 | `GET /meta/scoring` | A | 0.1 | R-02 | Returns curves and multipliers as JSON |
| R-09 | Metrics `RiskLatencyMs`, `BedrockCalls`, `AdviceCacheHitRate` | A | 0.15 | R-06 | Visible in CloudWatch |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| Hazard curves | Unit | Table-driven pytest per hazard |
| Personas | Unit | 4 persona fixtures × key hours → expected level |
| Monotonicity | Property | Hypothesis: a worse reading never lowers a score |
| Determinism | Unit | Same input twice → identical output |
| Advice fallback | Unit | Bedrock client raises → template text returned |
| Contract | Contract | Response validates against `schemas/risk.json` |
| Latency | Load | 50 sequential requests with a warm cache; p95 under 800 ms |
