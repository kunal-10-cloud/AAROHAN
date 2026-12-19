# Aarohan · Product requirements (master)

| Field | Value |
| --- | --- |
| Product | Aarohan: winter health for North India |
| Version | 1.0 (hackathon MVP) |
| Date | 19 Dec 2026 |
| Status | Approved decisions in `DECISIONS.md`; open questions at the end |
| Team | 2 people (Person A: backend, data, AI, infra · Person B: frontend, design, demo) |
| Deadline | 20 Dec 2026, 23:59 IST (WeMakeDevs Winter Hacks x AWS) |
| Phase PRDs | `docs/phases/phase-*/PRD.md` hold the detail; this document holds what spans phases |

## 1. Problem

Every winter, cold, smog and seasonal infections in North India cause preventable illness and death. Warnings exist as raw numbers spread across agencies. Families don't know what those numbers mean for their elderly parents or children. District hospitals learn about surges when patients arrive, with no shared, live picture of beds, oxygen, ambulances, staff or supplies, and no structured way to move patients between hospitals.

## 2. Vision

One responsive website (mobile-first layout, no installable app) that turns winter signals into action for two groups:

1. **Families:** a personal 72-hour risk forecast for each household member, clear actions in Hindi, English or Hinglish, an AI assistant with voice, a child symptom checker, the nearest hospital with capacity, and SOS.
2. **The hospital system:** hospitals record capacity and logistics every shift, request and accept patient transfers, and receive SOS and surge alerts. District officers see their district. State health authorities see a read-only summary of how everything flows, over time.

Past winters calibrate the forecasts, and the Time Machine replays them as evidence.

## 3. Users and roles

| Role | Who | Scope | How they get access |
| --- | --- | --- | --- |
| Citizen | Families: elderly people, caregivers, parents | Own household | Sign up with Google or email; immediate access |
| Hospital staff | Nurses, duty doctors, ward or logistics staff | One hospital | Sign up and pick a hospital; **hospital admin approves** |
| Hospital admin | Medical superintendent or nominated admin | One hospital | Sign up and register the hospital; **platform super-admin approves** |
| District officer | District health officer (CMO/CMHO) | One district | Sign up; **platform super-admin approves** |
| Health authority | State health department | One state, read-only | Sign up; **platform super-admin approves** |
| Platform super-admin | The Aarohan team | Whole platform | Seeded at deploy |

A user has exactly one role. A citizen who is also hospital staff uses two accounts (open question Q-01).

## 4. Permissions matrix

`R` read · `W` create or update · `A` approve · `—` none. Scope is in brackets.

| Capability | Citizen | Staff | Hosp. admin | District officer | Health authority | Super-admin |
| --- | --- | --- | --- | --- | --- | --- |
| Household and members | W (own) | — | — | — | — | — |
| Personal risk, Saathi, triage | R (own) | — | — | — | — | — |
| SOS | W (own) | R + acknowledge (own hospital) | R + acknowledge (own hospital) | R (district) | R aggregate (state) | R |
| Nearest hospital search | R | R | R | R | R | R |
| Hospital profile and departments | — | R (own) | W (own) | R (district) | R (state) | W |
| Capacity, ambulances, staff on duty, blood, supplies | — | W (own) | W (own) | R (district) | R (state) | R |
| Shift update reminders | — | receives | receives | sees compliance (district) | sees compliance (state) | R |
| Transfer requests | — | W send/accept (own) | W send/accept (own) | R (district) | R (state) | R |
| Surge forecast | — | R (own hospital, district) | R (own hospital, district) | R (district) | R (state) | R |
| Surge alerts | — | receives | receives | receives | receives | R |
| Person-in-cold reports | W | — | — | R + status (district) | R aggregate | R |
| Night shelters and blanket stock | — | — | — | W (district) | R (state) | W |
| Death reports (excess winter deaths) | — | W (own hospital) | W (own hospital) | W + R (district) | R (state) | R |
| Hill road status | R | R | R | W (district) | R (state) | W |
| Time Machine | — | — | R | R | R | R |
| Approve staff | — | — | A (own hospital) | — | — | A (any) |
| Approve hospital admins, officers, authorities | — | — | — | — | — | A |

Permissions are written as Cedar policies in `contracts/policies/` and enforced in every Lambda (Phase 7).

## 5. Account and approval flows

1. **Citizen:** Google sign-in (or email + password with email verification) → accept terms → choose language → create household or join one with an invite code → add members → home.
2. **Hospital admin:** sign up → "I run a hospital" → pick the hospital from the seeded list (or "not listed" with details) → upload an ID or letter (optional, open question Q-02) → status `pending` → super-admin approves or rejects with reason → email sent → admin completes hospital profile.
3. **Hospital staff:** sign up → "I work at a hospital" → pick hospital → choose department and job title → `pending` → that hospital's admin approves or rejects → email sent.
4. **District officer:** sign up → pick district → `pending` → super-admin approves.
5. **Health authority:** sign up → pick state → `pending` → super-admin approves.
6. **Pending users** see a "waiting for approval" screen and nothing else. **Rejected users** see the reason and can re-apply once.
7. **Linking household members:** the household owner invites a member by email; the member signs up or signs in and accepts; they then see their own profile and the household's shared contacts.

## 6. Feature map by role

### Citizen (Phases 2, 3, 4, 8)

| Feature | Phase |
| --- | --- |
| Household with member profiles and linked accounts | 3 |
| 72-hour personal risk timeline and daily actions | 2, 3 |
| Saathi assistant, text and voice, Hindi/English/Hinglish | 4 |
| Nearest hospital with capacity (beds, ICU, oxygen, paediatric) | 3, 11 |
| SOS: call 112/108, alert family contacts, notify nearest hospital | 3, 11 |
| Child symptom checker | 8 |
| CO night guard | 8 |
| Report a person in the cold | 8 |
| Hill road warnings on hospital routes | 8 |
| Notification centre and push/email preferences | 7 |

### Hospital staff and admin (Phases 5, 11)

| Feature | Phase |
| --- | --- |
| Shift update: beds by type, ICU, oxygen, ambulances, staff on duty, blood stock, supplies | 11 |
| Missed-shift reminders | 11 |
| Incoming SOS inbox with acknowledge | 11 |
| Transfer requests: send, receive, accept or reject, track | 11 |
| Own hospital's surge forecast and alerts | 5 |
| Death reports (suspected cold) | 8 |
| Admin: hospital profile, departments, staff approvals | 11 |

### District officer (Phases 5, 8, 11)

| Feature | Phase |
| --- | --- |
| District dashboard: capacity and logistics across hospitals, update compliance | 5, 11 |
| 7-day surge forecast per hospital and category | 5 |
| Transfers in the district | 11 |
| SOS and person-in-cold reports | 8, 11 |
| Night shelters and blanket stock | 8 |
| Hill road status | 8 |
| Excess winter deaths | 8 |

### Health authority (Phase 12)

| Feature | Phase |
| --- | --- |
| State overview across districts: live, next 7 days, past 7/30 days, season | 12 |
| Logistics flow: capacity, transfers, ambulances, supplies, staff, blood, shelters | 12 |
| Summaries (AI-written narrative of the period, with numbers) | 12 |
| Time Machine | 6 |

### Platform super-admin (Phase 7)

| Feature | Phase |
| --- | --- |
| Approval queues for hospital admins, district officers, health authorities | 7 |
| User and hospital directory, suspend user | 7 |

## 7. Notifications

Channels: in-app (notification centre), browser push (Web Push with VAPID keys), email (Amazon SES). No SMS or WhatsApp (D-26).

| Event | Recipients | In-app | Push | Email |
| --- | --- | --- | --- | --- |
| Member reaches `danger` in the next 24 h | Household owner and the member's linked account | ✓ | ✓ | daily digest |
| CO night risk | Household owner | ✓ | ✓ | — |
| SOS raised | Family contacts; nearest hospital's staff and admin | ✓ | ✓ | ✓ |
| SOS acknowledged by hospital | Person who raised it | ✓ | ✓ | — |
| Account approved or rejected | Applicant | ✓ | — | ✓ |
| New staff request | Hospital admin | ✓ | ✓ | ✓ |
| New admin, officer or authority request | Super-admin | ✓ | — | ✓ |
| Shift update due / missed | Hospital staff and admin | ✓ | ✓ | missed only |
| Transfer request received | Receiving hospital's staff and admin | ✓ | ✓ | ✓ |
| Transfer accepted or rejected | Sending hospital's staff and admin | ✓ | ✓ | — |
| Surge forecast crosses capacity | Hospital admin and staff, district officer, health authority | ✓ | ✓ | ✓ |
| Person-in-cold report | District officer | ✓ | ✓ | — |

Users choose per-category push and email preferences in Settings, except SOS and approvals, which can't be turned off.

## 8. Non-functional requirements

| Area | Requirement |
| --- | --- |
| Performance | Citizen home under 3 s on 4G; APIs p95 under 800 ms (cached); Saathi median under 8 s |
| Availability | Demo stack frozen at 17:00 IST on 20 Dec; local profile as a backup |
| Form factor | Responsive website: phone layout first (360–430 px), then tablet and desktop. No install prompt, no offline mode |
| Accessibility | WCAG 2.1 AA; text at least 16 px; touch targets at least 48 px; works at 360 px wide |
| Languages | Every citizen string in Hindi, English and Hinglish; staff areas in English and Hindi (open question Q-03) |
| Privacy | Health conditions are visible only to the household; authorities see aggregates; location of reports blurred to about 1 km |
| Security | Cognito auth; Cedar authorisation; least-privilege IAM; all data encrypted at rest; no secrets in the repo |
| Portability | Runs in `local`, `hybrid` and `aws` profiles without code changes (`docs/05`) |
| Cost | Within hackathon credits; budget alerts set |
| Region | us-east-1 for all services |

## 9. Success metrics for the hackathon

- The full citizen loop and the full hospital loop work on the AWS stack in the video.
- A hospital transfer goes from request to acceptance in the demo in under 30 seconds.
- The Time Machine shows at least 3 past events with lead times and sources.
- Every requirement ID traces to at least one test.

## 10. Out of scope

- SMS, WhatsApp, IVR.
- Native mobile apps and installable PWA features (install prompt, offline mode).
- Integration with government systems (HMIS, e-Sushrut, state bed portals).
- Real-time ambulance GPS tracking.
- Diagnosis or prescribing.

## 11. Open questions (no default assumed)

| # | Question | Affects |
| --- | --- | --- |
| Q-01 | Can one person hold two roles (for example, citizen and hospital staff) on one account? | 7 |
| Q-02 | Must hospital admins upload proof (ID or letter) to be approved? | 7 |
| Q-03 | Which languages do staff, officer and authority screens need? | 5, 11, 12 |
| Q-04 | Bed categories to track: general, ICU, paediatric, maternity, isolation, HDU? Which ones? | 11 |
| Q-05 | Shift times for the 3 daily updates (for example 08:00, 16:00, 00:00)? | 11 |
| Q-06 | How long may a transfer request wait before it escalates, and to whom? | 11 |
| Q-07 | Units for supplies: counts, days of stock, or both? | 11 |
| Q-08 | Who updates night shelter occupancy: district officers only, or shelter staff with their own role? | 8 |
| Q-09 | Who may submit death reports: hospitals, district officers, or both? (Matrix currently says both) | 8 |
| Q-10 | How many family contacts per household for SOS, and must they have accounts? | 3 |
| Q-11 | Data retention: how long to keep reports, SOS and chat history? | 9 |
| Q-12 | Should the authority summary be AI-written (Bedrock) or numbers only? | 12 |
| Q-13 | Browser push works on websites in Chrome/Android, but on iPhone only for sites added to the home screen. Is in-app plus email enough for iPhone users, or do we accept that limit? | 7 |
| Q-14 | Exact brand colours and logo? | 3 |
| Q-15 | Share exact SOS location with the hospital by default, or ask each time? | 3, 11 |
| Q-16 | Is 8 members per household the right limit? | 3 |
| Q-17 | Staff applications for a hospital with no approved admin yet: wait, or super-admin approves? | 7 |
| Q-18 | May the super-admin act as (impersonate) a user for support? | 7 |
| Q-19 | SOS re-route time if not acknowledged (5 minutes?) | 11 |
| Q-20 | Should hospitals see the member's conditions on an SOS? | 11 |
| Q-21 | Can staff see other hospitals' detailed logistics, or only free beds? | 11 |
| Q-22 | Last winter comparison: seeded estimates, or weather/AQI only? | 12 |
| Q-23 | Default metric for the authority map? | 12 |
| Q-24 | Blood stock thresholds per group for shortage flags? | 11, 12 |
| Q-25 | Surge alert threshold 0.85, and different per category? | 5 |
| Q-26 | Can hospitals enter their own normal daily admissions? | 5 |
| Q-27 | Hide the mic where browser speech recognition is missing, or add Amazon Transcribe? | 4 |
| Q-28 | Use real Delhi DUSIB shelter locations where public? | 8 |
| Q-29 | Which hill routes per hill district? | 8 |
| Q-30 | Estimated work is about 39 h (A) and 29.5 h (B) against about 21 h each. Which options in `04-planner.md` section 4 do we take? | all |
| Q-31 | The core layer (C1–C3) is about 34 h for Person A and 22 h for Person B. Work through the night to finish it, or set a cut-off time and move what is left to tomorrow? | all |
