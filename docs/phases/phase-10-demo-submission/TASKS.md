# Phase 10 tasks and test plan

Owners: **A** = Person A (backend, data, AI, infra), **B** = Person B (frontend, design, demo).

## Tickets

| ID | Ticket | Owner | Est | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| D-01 | Student verification, photo and bio for every member | A, B | 0.25 | none | Done before 14:00 on Day 1 |
| D-02 | Architecture image (`docs/architecture.png`) with AWS icons | B | 0.5 | `01-architecture.md` | Matches the deployed services |
| D-03 | `docs/PRFAQ.md` | B | 1.0 | Phase PRDs | Reviewed by one teammate |
| D-04 | Demo data scenario: Kanpur household, Kanpur over-capacity day, chosen replay event | A | 0.5 | Phases 2, 5, 6 | Scenario runs on the `demo` stack |
| D-05 | Rehearse and time the script | A, B | 0.5 | D-04 | Runs under 2:55 |
| D-06 | Record scenes, voice-over, edit, captions | A, B | 2.0 | freeze | Final cut under 3:00 |
| D-07 | README final pass, licence, live URLs | B | 0.5 | freeze | Links work in incognito |
| D-08 | Submit and confirm | B | 0.25 | D-06, D-07 | Confirmation received by 22:00 IST |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| Video clarity | Manual | Show it to 2 people outside the team; ask them to explain it back |
| Links | Manual | Every URL in README and writeup opened in incognito |
| Length | Manual | Final export duration under 3:00 |
