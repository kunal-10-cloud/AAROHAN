# Phase 8 tasks and test plan

Owners: **A** = Person A (backend, data, AI, infra), **B** = Person B (frontend, design, demo).

## Tickets

| ID | Ticket | Owner | Est | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| X-01 | 8a Tonight card, checklist, Notification API reminder | B | 0.75 | Phase 2 CO hazard (or fixture) | Card shows only for combustion homes on high-CO nights |
| X-02 | 8b `Shelters` table, seed, nearest and occupancy APIs | A | 0.5 | P0 | Nearest returns shelters with free beds sorted by distance |
| X-03 | 8b person-at-risk report with on-device face blur (MediaPipe or skip photo if no time) | B | 0.5 | P0 | Uploaded image has faces blurred |
| X-04 | 8b dispatch list and report status in the district officer area | B | 0.5 | X-02 | Each report shows 3 shelters |
| X-05 | 8c `core/triage.py` decision tree and `POST /triage` | A | 0.5 | P0 | Every danger sign returns "go now" |
| X-06 | 8c triage screen (8 questions, result, nearest paediatric hospital) | B | 0.5 | X-05 | Flow completes in under 1 minute |
| X-07 | 8d death report form, `GET /deaths/excess`, weekly chart | A, B | 1.0 | P0 | Chart renders from seeded demo reports |
| X-08 | 8e `Roads` table, status API, map layer, route warning | A, B | 1.0 | P0 | Closed Manali route shows the warning |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| CO visibility rule | Unit | Heating types × CO scores |
| Shelter matching | Unit | Reports at known points → expected shelters |
| Triage safety | Unit | Every IMCI danger sign alone and combined → "go now" |
| Face blur | Manual | Test photos with faces; verify output |
| Flags | Integration | Each module off → no route, no errors, no menu item |
