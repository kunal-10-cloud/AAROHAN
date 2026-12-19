# Phase 11 tasks and test plan

Owners: **A** = Person A, **B** = Person B.

## Tickets

| ID | Ticket | Owner | Est (h) | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| HO-01 | Seed hospitals for 30 districts with sources; loader | A | 1.0 | P0 | 150+ hospitals loaded, each with `isDemoData` |
| HO-02 | Tables `Hospitals`, `HospitalSnapshot`, `HospitalUpdates`, `Ambulances`, `Transfers`; SAM stack | A | 0.5 | P0 | Deployed; SSM names set |
| HO-03 | Profile, fleet and bed-definition APIs | A | 0.5 | HO-02, Phase 7 authz | Admin-only rules enforced |
| HO-04 | Shift update API with snapshot transaction and validation | A | 0.75 | HO-02 | Free ≤ total enforced; history row + snapshot in one transaction |
| HO-05 | Nearest and candidates ranking (`GeoPort`) | A | 0.5 | HO-02 | Ranking tests pass; stale hospitals ranked lower |
| HO-06 | SOS router, acknowledgement, re-route schedule | A | 0.75 | Phase 3 `sos.created` | SOS routed in under 5 s; re-routes after timeout |
| HO-07 | Transfers APIs, status machine, bed reservation | A | 1.0 | HO-04 | Invalid transitions rejected; reservation released on cancel |
| HO-08 | Shift reminder and missed-shift schedules | A | 0.5 | HO-04, Phase 7 events | `shift.missed` published for hospitals without an update |
| HO-09 | Hospital home and capacity summary | B | 0.75 | P0 mocks | Shows status of every section with stale badges |
| HO-10 | Shift update form (all sections, steppers, validation, confirm) | B | 1.25 | P0 mocks | Full update in under 2 minutes in a hallway test |
| HO-11 | SOS inbox with acknowledge and note | B | 0.5 | P0 mocks | New SOS appears within 10 s |
| HO-12 | Transfers: new request with candidates, incoming, outgoing, status changes | B | 1.0 | P0 mocks | Request → accept flow under 30 s |
| HO-13 | Ambulances page and history charts | B | 0.75 | P0 mocks | Charts for 7 and 30 days |
| HO-14 | Admin pages: profile, departments, beds, fleet | B | 0.75 | P0 mocks | Saves on mocks and live |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| Validation | Unit | Free > total, negatives, big-jump confirmation |
| Snapshot consistency | Integration | Concurrent section updates; snapshot equals last log values |
| Transfer state machine | Unit | Every allowed and disallowed transition |
| Bed reservation | Integration | Accept → free count drops; cancel → restored |
| SOS routing | Integration | SOS near Kanpur routes to the nearest ED with fresh data; timeout re-routes |
| Authorisation | Unit | Staff of hospital X can't update hospital Y; officer can read but not write |
| Missed shift | Integration | Frozen clock past window end → `shift.missed` for the right hospitals |
| Hospital loop | End to end | Playwright: staff signs in → shift update → transfer request → second staff accepts |
