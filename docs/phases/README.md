# Phases

Each phase folder holds three documents:

| File | Answers | Read by |
| --- | --- | --- |
| `PRD.md` | What and why: problem, goal, non-goals, users, user stories, numbered requirements (`P<n>-FR<k>`), non-functional requirements, success metrics, risks, open questions | Both |
| `TECH_SPEC.md` | How: APIs, data, services, screens, AWS services | The phase owner |
| `TASKS.md` | Who and when: tickets with owner, estimate, dependencies and acceptance; test plan | Both |

Owners: **Person A** (backend, data, AI, infrastructure) and **Person B** (frontend, design, demo).

## Index

| # | Phase | Priority | Owner | Ticket prefix | Code lives in |
| --- | --- | --- | --- | --- | --- |
| 0 | [Foundation and contracts](phase-0-foundation/PRD.md) | P0 | A, with B | F- | `contracts/`, `infra/`, `services/core/`, `web/` shell |
| 1 | [Data ingestion and history](phase-1-ingestion/PRD.md) | P0 | A | I- | `services/ingest/`, `data/` |
| 2 | [Personal risk engine](phase-2-risk-engine/PRD.md) | P0 | A | R- | `services/core/`, `services/risk/` |
| 3 | [Citizen website](phase-3-citizen-ui/PRD.md) | P0 | B, with A | C- | `web/src/citizen/`, `services/households/` |
| 4 | [Saathi AI assistant](phase-4-saathi-agent/PRD.md) | P0 | A, with B | S- | `services/saathi/`, `web/src/citizen/saathi/` |
| 5 | [Surge forecast and district dashboard](phase-5-surge-forecast-district/PRD.md) | P0 | A and B | H- | `services/surge/`, `web/src/district/` |
| 6 | [Time Machine](phase-6-time-machine/PRD.md) | P0 | A, with B | T- | `services/replay/`, `web/src/authority/time-machine/` |
| 7 | [Accounts, roles, approvals, notifications](phase-7-alerts-auth/PRD.md) | P0 | A, with B | A- | `services/accounts/`, `services/notify/` |
| 8 | [Safety modules](phase-8-safety-modules/PRD.md) | P0 / P1 | A, with B | X- | `services/safety/`, `web/src/citizen/safety/` |
| 9 | [Ops, security, cost](phase-9-ops-security-cost/PRD.md) | P1 | A | O- | `infra/`, `services/core/obs.py` |
| 10 | [Demo and submission](phase-10-demo-submission/PRD.md) | P0 | B, with A | D- | `docs/` |
| 11 | [Hospital operations and logistics](phase-11-hospital-operations/PRD.md) | P0 | A and B | HO- | `services/hospitals/`, `web/src/hospital/` |
| 12 | [Health authority overview](phase-12-health-authority-overview/PRD.md) | P1 | A and B | AU- | `services/rollups/`, `web/src/authority/` |

## Working rules

- A phase reads other phases' data only through the tables, S3 paths, events and APIs in `contracts/`, never by importing their service code. Shared logic goes in `services/core`.
- Every ticket ID appears in its branch name and pull-request title, for example `HO-04 shift update API`.
- A ticket is done only when its acceptance line is met and its tests pass in CI.
- Requirement IDs (`P11-FR17`) are referenced in tests and pull requests, so every requirement traces to code.
- Decisions live in `docs/DECISIONS.md`; open questions are collected in `docs/PRD.md` section 11.
