# 07 · Build layers and phase dependencies

Aarohan is built in **layers**. Each layer is a complete, working, demoable product on its own, and each next layer only adds to it. Phases (the folders in `docs/phases/`) are cut across layers: a phase can contribute a thin slice to Layer 1 and the rest later.

## 1. Layers at a glance

Decision D-43: intelligence and network/evidence are core features, so they belong to today's build. The core layer is therefore **L0 + Core (C1 → C2 → C3)**. Inside it, the steps run in a fixed order and each one ends in a working, demoable product, so stopping at any point still leaves something to show.

| Layer | Step | Contents | Demo sentence after this step |
| --- | --- | --- | --- |
| **L0 Foundation** | — | Repo, contracts, ports, local stack, AWS account, sign-in | "Everyone can sign in to the right area." |
| **Core** | **C1 Basic flows** (was L1) | One complete citizen flow and one complete hospital flow, joined by SOS and live capacity | "A family sees today's risk, finds a hospital with beds and sends an SOS; the hospital updates beds and acknowledges." |
| | **C2 Intelligence** (was L2) | Bedrock advice, Saathi with voice in/out, surge forecast with alerts, push and email notifications, approvals, invites | "Aarohan explains risk in Hindi, talks back, and warns hospitals days ahead." |
| | **C3 Network and evidence** (was L3) | Transfers, full logistics (ambulances, staff, blood, supplies), district dashboard, history backfill, Time Machine, child triage, SOS re-routing | "Hospitals move patients between each other, and the system would have warned last winter." |
| **L4 Breadth** | — | Health authority overview, CO guard, person-in-cold, deaths, hill roads, ops polish | "The state sees the whole winter." |
| **L5 Ship** | — | Freeze, demo data, video, PR/FAQ, submit | n/a |

### Effort for the core layer

| Step | Person A (h) | Person B (h) |
| --- | --- | --- |
| L0 + C1 | 17 | 11 |
| C2 | 9 | 5 |
| C3 | 8 | 6 |
| **Core total** | **≈ 34** | **≈ 22** |

From now (about 14:00 IST, 19 Dec) to midnight is about 10 hours; to the 17:00 freeze tomorrow is about 27 hours. The core alone needs more than the remaining day, so finishing it "today" means working through the night into tomorrow morning (see open question Q-31). L4 would then have little or no time.

## 2. Core step C1 in detail: the two basic flows

### Citizen flow

```
Sign in (Google or email) → Create household → Add members → Home: today's risk per member
  → Member: 72-hour timeline → Find help: nearest hospitals with free beds → SOS → "Acknowledged by <hospital>"
```

### Hospital flow

```
Staff signs in (pre-approved demo account) → Hospital home → Shift update (beds, ICU, oxygen)
  → SOS inbox → Acknowledge with a note
```

The two flows meet in two places: the citizen sees the capacity the hospital entered, and the hospital acknowledges the citizen's SOS.

### What is in C1 and what comes in C2 or C3

| Area | In C1 | Added in |
| --- | --- | --- |
| Sign-in | Cognito with email + password **and** Google; roles from seeded accounts | Approval queues and applications → C2 |
| Roles | Citizen (self-signup), hospital staff (seeded, pre-approved) | Admin, officer, authority, super-admin screens → C2–L4 |
| Household | Create, add/edit members, district, heating | Invites and linked accounts, contacts → C2 |
| Data | Live Open-Meteo forecast and air quality for 30 districts, hourly | History backfill → C3 |
| Risk | Full rule-based scoring (Phase 2 core), static Hindi/English/Hinglish action templates | Bedrock-written advice → C2 |
| Citizen screens | Home, member timeline, find help (list + map), SOS, settings (language) | Notification centre, preferences → C2 |
| Hospital data | Real hospital names and locations, synthetic capacity labelled "Demo data" | Ambulances, staff, blood, supplies sections → C3 |
| Hospital screens | Home, shift update (beds, ICU, oxygen), SOS inbox with acknowledge | Transfers, history, admin pages → C3 |
| SOS | Create, route to nearest hospital, acknowledge, status visible to family | Family-contact alerts and push/email → C2; re-routing on timeout → C3 |
| Notifications | In-app status by polling | Push, email, notification centre → C2 |
| Saathi | — | C2 |
| Forecast, alerts | — | C2 |
| Deployment | AWS (us-east-1) **and** local profile | n/a |

### C1 tickets (by ID from each phase's `TASKS.md`)

| Phase | Tickets in C1 | Owner |
| --- | --- | --- |
| 0 | F-01 to F-15 (F-10 Bedrock smoke test moves to C2) | A, B |
| 1 | I-01, I-02, I-03, I-04, I-05, I-06 | A |
| 2 | R-01, R-02, R-03, R-04, R-06, R-07, R-08 (R-05 Bedrock advice → C2) | A |
| 3 | C-01, C-02, C-04, C-06, C-07, C-08, C-09 (SOS part), C-11 (without invites), C-12, C-14 | B, A |
| 7 | A-01, A-02, A-03, A-04 (citizen + staff policies only), A-06 (seed accounts) | A |
| 11 | HO-01, HO-02, HO-04 (beds, ICU, oxygen sections), HO-05 (nearest only), HO-06 (route + acknowledge, no re-route), HO-09, HO-10 (3 sections), HO-11 | A, B |

Estimated C1 effort: about 17 h for Person A and 11 h for Person B.

### C1 done when

- [ ] On the AWS URL, a new user signs up with Google, creates a 3-member household in Kanpur and sees each member's risk from live data.
- [ ] The Help screen lists Kanpur hospitals with free beds from the latest shift update.
- [ ] An SOS from the citizen appears in the hospital's inbox within 10 s; the hospital acknowledges; the citizen sees "Acknowledged by …".
- [ ] A staff member updates ICU beds; the citizen's Help screen shows the new number on refresh.
- [ ] The same flows run on the local profile.

## 3. Contents of C2, C3 and L4 by ticket

| Layer | Phase slices |
| --- | --- |
| **C2 Intelligence** (core) | 2: R-05 Bedrock advice · 4: Saathi S-01 to S-08, S-10 (voice in/out) · 5: H-01 to H-05 forecast, alerts, hospital forecast tab · 7: A-05 applications and approvals, A-07 to A-12 notifications (push, email, centre) · 3: C-05 invites and linked accounts, C-10 notifications and full settings |
| **C3 Network and evidence** (core) | 11: HO-03, HO-07 transfers, HO-08 shift reminders, HO-12 to HO-14, remaining shift sections (ambulances, staff, blood, supplies) · 5: H-06 to H-08 district dashboard · 1: I-07, I-08 history · 6: T-01 to T-06 Time Machine · 8c: X-05, X-06 child triage · 11: SOS re-route |
| **L4 Breadth** | 12: AU-01 to AU-08 · 8: X-01 to X-04, X-07, X-08 · 9: O-01 to O-10 · 4: S-09 Guardrails |
| **L5 Ship** | 10: D-01 to D-08 |

## 4. Phase dependencies

Two kinds of dependency matter:

- **Build dependency:** what a phase needs before its code can be written and tested. Because of the contract-first rule, this is **only Phase 0** for every phase: each one can be built against fixtures and mocks.
- **Runtime dependency:** whose real data or service it needs for the live, connected demo. These decide the integration order.

```mermaid
flowchart LR
  P0[0 Foundation] --> P1[1 Ingestion]
  P0 --> P7[7 Accounts and notifications]
  P1 --> P2[2 Risk engine]
  P7 --> P3[3 Citizen website]
  P2 --> P3
  P7 --> P11[11 Hospital operations]
  P11 --> P3
  P2 --> P4[4 Saathi]
  P11 --> P4
  P1 --> P5[5 Surge and district]
  P11 --> P5
  P7 --> P5
  P1 --> P6[6 Time Machine]
  P2 --> P6
  P5 --> P6
  P2 --> P8[8 Safety modules]
  P11 --> P8
  P5 --> P12[12 Health authority]
  P11 --> P12
  P8 --> P12
  P3 & P4 & P5 & P6 & P11 & P12 --> P10[10 Demo]
  P9[9 Ops] -.applies to all.-> P10
```

### Runtime dependency table

| Phase | Needs at runtime | What it uses | If that isn't ready |
| --- | --- | --- | --- |
| 0 Foundation | nothing | n/a | n/a |
| 1 Ingestion | Open-Meteo (external) | forecast + air quality APIs | S3 snapshot fallback |
| 2 Risk engine | 1 | `Readings` | `fixtures/readings.json` |
| 3 Citizen website | 2, 7, 11 | risk API, sign-in, nearest hospitals and SOS routing | MSW mocks, dev JWT |
| 4 Saathi | 2, 11, Bedrock | `core.scoring`, hospitals, Claude | Fixtures; Ollama locally |
| 5 Surge and district | 1, 11, 7 | readings, hospital snapshots, events for alerts | Fixtures; alerts logged |
| 6 Time Machine | 1 (history), 2 and 5 (`core` code only) | Parquet history, scoring and uplift functions | Static history files |
| 7 Accounts, notifications | Cognito, SES, Google OAuth | identity, email | Dev JWT, console email |
| 8 Safety modules | 2 (CO hazard), 11 (nearest hospital, paediatric) | `core`, hospitals | Fixtures |
| 9 Ops | all deployed stacks | logs, metrics | n/a |
| 10 Demo | everything in the freeze | deployed URLs | Local profile recording |
| 11 Hospital operations | 7 | roles and scopes | Dev JWT |
| 12 Health authority | 5, 11, 8 | forecasts, snapshots, reports (via rollups) | Fixtures |

### Critical path for C1

```
0 → 7 (Cognito sign-in) → 11 (seed hospitals, shift update, nearest, SOS routing) → 3 (help + SOS screens live)
0 → 1 (ingest) → 2 (risk) → 3 (home and timeline live)
```

Person A walks the backend side of both paths; Person B builds every C1 screen on mocks in parallel, then switches each screen to the live API as its backend lands.
