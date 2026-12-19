# Ownership — PROPOSED, needs both people to confirm

> **PROPOSED.** Ananya and Kunal must both confirm this before it is used. Until then, the planner's Person A / Person B split in `docs/04-planner.md` still applies.

Rule: each person owns **whole features end to end**: backend, UI, tests and fixtures. The partner reviews every PR (see `workflow.md`).
Effort numbers are from `docs/04-planner.md` and `docs/07-layers-and-dependencies.md` (A + B hours added together). Ticket ids are from `docs/phases/*/TASKS.md`.

## Feature split

| Layer | Ananya | Kunal |
| --- | --- | --- |
| C1 | C1 end to end on the real backend (Cognito, live API, swap mocks for the real API), first AWS deploy (A-01..A-04, A-06, C1 "done when" checklist) ≈ 5 h | — (reviews; see C2/C3 start) |
| C2 | Bedrock advice R-05; Saathi S-01..S-08, S-10 with voice ≈ 6 h | Surge forecast and alerts H-01..H-05 incl. hospital forecast tab ≈ 5 h |
| C2 | Notifications A-07..A-12, approvals A-05, invites C-05, notification centre/settings C-10 ≈ 6.5 h | — |
| C3 | SOS re-route on timeout (HO-06 rest); child triage X-05, X-06 ≈ 3 h | Transfers HO-03, HO-07; shift reminders HO-08; logistics sections HO-12..HO-14 ≈ 6 h |
| C3 | — | District dashboard H-06..H-08; history I-07, I-08; Time Machine T-01..T-06 ≈ 8 h |
| L4 | Health authority AU-01..AU-08 ≈ 5 h; Saathi guardrails S-09 | Safety X-01..X-04, X-07, X-08 ≈ 4 h; Ops O-01..O-10 ≈ 2 h |
| L5 (Phase 10, D-01..D-08) | README, PR/FAQ, submission form | Demo data scenario, script, recording, video |
| **Total (approx.)** | **≈ 25.5 h + L5** | **≈ 25 h + L5** |

Why this shape: Ananya keeps the citizen side (SOS, Saathi, notifications, triage) and the state view. Kunal keeps the hospital network side (forecast, transfers, logistics, district, Time Machine), so most of his work stays inside `services/surge`, `services/replay`, `services/rollups`, `services/hospitals` and `web/src/{hospital,district}`.

## Shared items (one owner each; the other must review)

| Item | Owner | Notes |
| --- | --- | --- |
| `contracts/openapi.yaml`, `contracts/fixtures/`, `contracts/schemas/` | Ananya | Any change needs both people: see `workflow.md` § Contract changes |
| `services/core/` (`aarohan_core`) | Ananya | Kunal adds his own modules; shared modules (`auth`, `authz`, `http`, `adapters`) change only with Ananya's review |
| `infra/template.yaml`, `infra/local/`, `Makefile` | Kunal | Ananya adds her functions in her own block (see `workflow.md`) |
| `.github/workflows/ci.yml` | Kunal | |
| `web/src/App.tsx`, `web/src/shared/`, `web/src/mocks/handlers.ts` | Ananya | Kunal adds routes and handlers in his own block |
| `docs/DECISIONS.md` | Both | Any new D-xx needs both people |

## RACI

R = does the work, A = accountable (signs off), C = consulted, I = informed.

| Work | Ananya | Kunal |
| --- | --- | --- |
| C1 end to end + first deploy | R/A | C (reviews) |
| Saathi, Bedrock advice | R/A | C |
| Notifications, approvals, invites | R/A | C (his alerts use it) |
| SOS re-route, child triage | R/A | I |
| Surge forecast, alerts | C (notify contract) | R/A |
| Transfers, logistics, shift reminders | C (SOS/hospital shape) | R/A |
| District dashboard, history, Time Machine | I | R/A |
| Health authority overview | R/A | C (rollups) |
| Safety modules, ops | I | R/A |
| Contract changes | A | R for his endpoints, C for hers |
| Infra template, CI | C | R/A |
| Demo video | C | R/A |
| Submission, README, PR/FAQ | R/A | C |

## Contract touchpoints between the two owners

These are the only places where one person's feature calls the other's. Agree on the shape first, then each side builds against fixtures.

1. **Surge alerts → notifications.** Kunal's `services/surge` / `services/alerts` emit an alert event. Ananya's `services/notify` delivers push/email. Agree on the event payload (type, district, severity, roles, text keys).
2. **Hospital snapshot → Saathi, SOS re-route, triage, authority.** Kunal changes `HospitalSnapshot` when he adds logistics sections. Ananya reads it via `aarohan_core.hospitals`. New fields must be additive.
3. **Transfers ↔ SOS.** A transfer may reference an `sosId`. The `Sos` item shape is Ananya's. The transfer shape is Kunal's.
4. **Rollups → health authority.** Kunal's `services/rollups` (district/surge rollups) feed Ananya's AU screens. Agree on the rollup schema in `openapi.yaml` before either side builds.
5. **Roles and Cedar policies** (`aarohan_core.authz`): officer/authority roles are used by both. Policy edits get reviewed by both people.
6. **Shared web shell**: navigation entries in `App.tsx` and the i18n namespaces.

## Open questions

- Confirm Kunal's GitHub login is `kunal-10-cloud` (used in `.github/CODEOWNERS`).
- Q-30 (scope cut) is still open. If L4 is cut, health authority moves to the roadmap and Ananya picks up the demo video with Kunal.
