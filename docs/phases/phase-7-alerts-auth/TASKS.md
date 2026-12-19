# Phase 7 tasks and test plan

Owners: **A** = Person A, **B** = Person B.

## Tickets

| ID | Ticket | Owner | Est (h) | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| A-01 | Google OAuth client (web), consent screen, test users | A | 0.25 | Google Cloud project | Client id and secret stored in Secrets Manager |
| A-02 | Cognito pool, Google IdP, groups, attributes, triggers (SAM) | A | 0.75 | A-01, AWS account | Google and email sign-in both return tokens with role claims |
| A-03 | Identity port: Cognito verifier and dev-JWT adapter | A | 0.25 | P0 ports | Same principal shape from both adapters |
| A-04 | Cedar schema and policies for the full matrix; `authz.py` | A | 0.75 | A-03 | Policy tests cover every row of the master matrix |
| A-05 | `Users`, `Applications`, `AuditLog` tables; applications APIs; approve/reject/suspend | A | 0.75 | A-04 | Approval sets group, scope and status; audit row written |
| A-06 | Seed super-admin and seeded hospital/district/state lists | A | 0.25 | A-02 | Super-admin can sign in |
| A-07 | Events topic, SQS queue with DLQ, `notify` Lambda with recipient rules | A | 0.75 | A-05 | Each event type reaches the right recipients in tests |
| A-08 | SES sender verification, Hindi and English templates | A | 0.5 | A-07 | Approval email arrives at a verified address |
| A-09 | Web Push: VAPID keys, service worker (notifications only), subscribe/unsubscribe | B | 0.5 | A-07 | Push appears in Chrome on Android and desktop |
| A-10 | Sign-in screens, path chooser, application form, pending/rejected screens | B | 0.75 | A-02 | All five non-citizen paths reach "pending" |
| A-11 | Approval queues (hospital admin, super-admin) | B | 0.5 | A-05 | Approve and reject with reason work |
| A-12 | Notification centre and preferences | B | 0.5 | A-07 | Unread count updates; toggles respected |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| Permissions matrix | Unit | Table-driven Cedar tests: role × action × resource in/out of scope |
| Pending users blocked | Unit | Every non-citizen action denied while `status=pending` |
| Token checks | Integration | Missing, expired and tampered tokens → 401 |
| Approval chain | Integration | Admin approved by super-admin → staff approved by that admin; staff of another hospital can't be approved by them |
| Recipient rules | Unit | Each event type → expected recipient set |
| Preferences | Unit | Email off for a category → no SES call |
| Idempotency | Unit | Same event twice → one notification |
| SOS latency | Integration | Event to in-app notification under 10 s |
| End to end | Playwright | Sign up as staff → pending → admin approves → staff sees hospital area |
