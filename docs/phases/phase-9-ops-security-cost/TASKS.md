# Phase 9 tasks and test plan

Owners: **A** = Person A (backend, data, AI, infra), **B** = Person B (frontend, design, demo).

## Tickets

| ID | Ticket | Owner | Est | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| O-01 | Powertools layer and a shared `core/obs.py` helper | A | 0.25 | P0 | Logs are JSON with request ids |
| O-02 | Custom metrics in each phase's Lambda | A | 0.25 | O-01 | Metrics appear in CloudWatch |
| O-03 | Alarms and SNS ops topic | A | 0.25 | O-02 | Test alarm emails the team |
| O-04 | `Aarohan-Ops` dashboard (as code in SAM) | A | 0.25 | O-02 | Dashboard shows all metrics |
| O-05 | IAM review; replace broad policies with SAM policy templates | A | 0.25 | all stacks | `cfn-lint` / review shows no `*` resources |
| O-06 | Throttling, CORS and request validation on the HTTP API | A | 0.15 | P0 | Requests from other origins are blocked |
| O-07 | Secrets for the CPCB key | A | 0.1 | I-03 | No keys in the repo |
| O-08 | Budgets at $5 and $20 | A | 0.1 | none | Budget emails confirmed |
| O-09 | Cost table from Cost Explorer and usage logs | A | 0.25 | after demo recording | Table in the README with method |
| O-10 | Delete-my-data across tables | A | 0.25 | Phases 2, 3, 7 | No items remain for the household id |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| Alarm | Chaos | Point ingest at a bad URL; alarm fires |
| IAM | Static | `cfn-lint` and a manual review checklist |
| CORS | Integration | `curl` with a foreign `Origin` header |
| Data deletion | Integration | Create, delete, scan all tables for the id |
