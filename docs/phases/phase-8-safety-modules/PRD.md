# Phase 8 PRD · Safety modules

| Field | Value |
| --- | --- |
| Priority | 8c child triage is P0 (citizen MVP, D-29); 8a, 8b, 8d, 8e are P1 (in scope, D-31); each behind its own flag |
| Decisions applied | D-26, D-29, D-31 |
| Owner | Person A, with Person B for screens |
| Time box | 1–1.5 h per module |
| Depends on | Phase 0 contracts; each module has its own tables and fixtures |
| Consumers | Citizens, outreach NGOs, shelter staff, officials |

## Problem

Five winter harms sit outside the main risk loop: carbon monoxide at night, homeless people in the cold, sick children, uncounted deaths and snowbound hill roads.

## Goal

Five small, independent modules that each address one of these harms, so any one can ship or be cut without affecting the others.

## Modules

| Module | Problem it addresses | MVP outcome |
| --- | --- | --- |
| 8a CO night guard | 95% of fatal CO cases happen in winter | Tonight card and bedtime reminder for combustion-heated homes |
| 8b Shelters and person-at-risk | About 474 homeless deaths in one Delhi winter | Reports matched to the nearest shelters with beds |
| 8c Child triage | Parents can't tell when to see a doctor | 8-question flow returning home care, see a doctor in 24 h, or go now |
| 8d Excess winter deaths | Cold deaths undercounted by orders of magnitude | Weekly reported deaths against a seasonal baseline |
| 8e Hill access | Snow closes roads to hospitals | Road status layer and route warnings |

## Functional requirements

| ID | Requirement |
| --- | --- |
| P8a-FR1 | Show the Tonight card only for angithi or gas-geyser homes on nights with CO score of 50 or more |
| P8a-FR2 | 3-step checklist and an opt-in bedtime browser notification |
| P8b-FR1 | Citizens report a person at risk with optional photo (faces blurred on device) and blurred location |
| P8b-FR2 | Shelter occupancy and blanket stock are updated by the district officer (or a shelter role, Q-08); `GET /shelters/nearest` returns shelters with free beds |
| P8b-FR4 | The district officer marks each person-in-cold report as: seen, team sent, moved to shelter, not found |
| P8b-FR3 | Dashboard dispatch list pairs each open report with the nearest 3 shelters |
| P8c-FR1 | Fixed decision tree from WHO IMCI danger signs; any danger sign returns "go now" |
| P8c-FR2 | Optional anonymous symptom report feeds the hotspot map |
| P8d-FR1 | Hospital staff/admins and district officers submit death reports marked "suspected cold" with date, age band, sex, place type (home, street, hospital, shelter) and district (who may submit per Q-09) |
| P8d-FR2 | Weekly chart of reported deaths against a seasonal baseline and the official count |
| P8e-FR1 | Officials set road status (open, restricted, closed) for key hill routes |
| P8e-FR2 | Nearest-hospital results in hill districts warn when the route may be closed |

## Non-functional requirements

- Each module deploys as its own nested stack and can be disabled by flag with no errors elsewhere.
- Triage logic has no AI in the decision; only fixed rules.
- Photos never leave the device unblurred; no faces stored.

## Success metrics

- 8c works end to end in the demo; 8a, 8b, 8d, 8e demoable by the freeze.

## Risks

| Risk | Mitigation |
| --- | --- |
| Triage seen as medical advice | "Not a diagnosis" notice; danger signs always escalate; rules cited |
| Time runs out | Strict priority order; flags off for unfinished modules |

## Open questions

- Q-08: Who updates night shelter occupancy?
- Q-09: Who may submit death reports?
- Q-28: Use real Delhi DUSIB shelter locations where public (occupancy always demo data)?
- Q-29: Which hill routes count as "key routes" per hill district?
