# 04 · Planner

Deadline: **20 Dec 2026, 23:59 IST**. Internal targets: feature freeze **17:00 IST**, submit **22:00 IST**. Team: 2 people working full time (D-02).

- **Person A:** backend, data, AI, infrastructure.
- **Person B:** frontend, design, demo.

## 1. Effort versus time available

Sum of ticket estimates from every phase's `TASKS.md`:

| Phase | Person A (h) | Person B (h) |
| --- | --- | --- |
| 0 Foundation | 3.0 | 1.0 |
| 1 Ingestion | 3.75 | 0 |
| 2 Risk engine | 3.5 | 0 |
| 3 Citizen website | 1.75 | 7.5 |
| 4 Saathi | 3.75 | 1.0 |
| 5 Surge and district | 3.0 | 2.5 |
| 6 Time Machine | 2.0 | 1.0 |
| 7 Accounts and notifications | 4.5 | 2.25 |
| 8 Safety modules | 2.5 | 2.5 |
| 9 Ops | 2.0 | 0 |
| 10 Demo | 1.0 | 4.0 |
| 11 Hospital operations | 6.0 | 5.0 |
| 12 Health authority | 2.5 | 2.75 |
| **Total** | **≈ 39** | **≈ 29.5** |

From 13:30 IST on 19 Dec to the 17:00 freeze on 20 Dec is about **27.5 hours of clock time**. Allowing for meals, merges, debugging and some sleep, each person has roughly **20–22 productive hours**.

**The full scope is about 17–19 hours over for Person A and 8–10 hours over for Person B.** Nothing is cut until the product owner decides (open question Q-30). Section 4 lists the options.

## 2. Build order

The layer plan in `07-layers-and-dependencies.md` supersedes this order: **today = L0 + L1** (one complete citizen flow and one complete hospital flow); tomorrow = L2, L3, then L4 if time allows.

Work goes in this order. Each line is usable on its own once done, so stopping anywhere leaves a working demo.

| Order | Slice | Phases | Demo value |
| --- | --- | --- | --- |
| 1 | Contracts, ports, local stack, AWS account, Cognito | 0, 7 (identity part) | Everyone can sign in |
| 2 | Citizen core: household → risk → actions | 1, 2, 3 | Families see personal risk |
| 3 | Hospital core: shift update, nearest hospital, SOS inbox | 11 (part), 3 (SOS) | Hospitals and families connected |
| 4 | Saathi with voice | 4 | AI and voice moment |
| 5 | Surge forecast and alerts; district dashboard | 5, 7 (notifications) | Hospitals warned ahead |
| 6 | Transfers | 11 (rest) | Hospital-to-hospital flow |
| 7 | Time Machine | 6 | Evidence for judges |
| 8 | Child triage | 8c | Citizen MVP complete |
| 9 | Health authority overview | 12 | State view |
| 10 | CO guard, person-in-cold, deaths, hill roads | 8a, 8b, 8d, 8e | Breadth |
| 11 | Ops polish | 9 | Engineering maturity |

## 3. Schedule

### Day 1 · Saturday 19 Dec

| Time (IST) | Person A | Person B |
| --- | --- | --- |
| 13:30–15:00 | Create AWS account, apply credits, Bedrock Claude access, budgets; repo setup from D-38 | Design tokens, layout, i18n; Google OAuth client |
| 15:00–18:00 | Phase 0: contracts, ports, adapters, local stack, SAM root | Phase 0 web shell, MSW; Phase 7 sign-in screens on dev JWT |
| 18:00–21:00 | Phase 7 Cognito + Cedar; Phase 1 ingest | Phase 3 household setup and home on mocks |
| 21:00–21:30 | Sync, merge, first deploy | |
| 21:30–01:30 | Phase 2 risk engine; Phase 3 households/SOS APIs | Phase 3 member detail, help, SOS |
| 01:30 | **Checkpoint 1:** sign in → household → risk on AWS | |
| 01:30–05:00 | Phase 11 tables, seed, shift update, nearest, SOS router | Phase 11 hospital home, shift update form, SOS inbox |
| 05:00–08:00 | Rest (shifts can overlap) | Rest |

### Day 2 · Sunday 20 Dec

| Time (IST) | Person A | Person B |
| --- | --- | --- |
| 08:00–11:00 | Phase 4 Saathi with Polly; Phase 7 notifications | Phase 4 chat and voice UI; Phase 7 notification centre and approvals |
| 11:00 | **Checkpoint 2:** citizen and hospital loops connected | |
| 11:00–14:00 | Phase 5 forecast and alerts; Phase 11 transfers | Phase 5 hospital forecast and district home; transfers UI |
| 14:00–16:00 | Phase 6 replays; Phase 8c triage | Time Machine screen; triage screen |
| 16:00–17:00 | Bug fixes only | Bug fixes only |
| **17:00** | **Feature freeze; tag `demo-freeze`; deploy demo stack** | |
| 17:00–20:00 | Demo data scenario, recording support | Script, recording, editing |
| 20:00–22:00 | Final checks; submit | README, PR/FAQ, submit |
| 22:00–23:59 | Buffer only | Buffer only |

Phases 12, 8a, 8b, 8d, 8e and 9 have no slot in this schedule because of the overrun in section 1. They wait on Q-30.

## 4. Options to close the gap (product owner decides, Q-30)

| Option | Saves (A / B, hours) | Cost to the product |
| --- | --- | --- |
| Health authority overview reduced to one overview screen without AI summary | 1.5 / 1.75 | Fewer authority views |
| Phase 8 modules 8a, 8b, 8d, 8e as working APIs with minimal UI | 1.0 / 1.5 | Less polish |
| Phase 8 modules 8a, 8b, 8d, 8e shown only as roadmap | 2.5 / 2.5 | Not in the demo |
| Phase 9 reduced to budgets, logs and one dashboard | 1.0 / 0 | Less ops evidence |
| Phase 1 history limited to 1 winter and 10 districts | 0.5 / 0 | Fewer replay events |
| Ambulances, blood and supplies as one simple section each, no history charts | 1.0 / 1.0 | Less detailed logistics |
| Use Claude Code to generate boilerplate (adapters, CRUD APIs, forms) | large, both | Needs careful review |

## 5. Checkpoints and fallbacks

| Checkpoint | If missed |
| --- | --- |
| 01:30 Day 2: citizen loop on AWS | Continue on the local profile; deploy later |
| 11:00 Day 2: hospital loop connected | Drop transfers UI polish; keep the API flow |
| 16:00 Day 2: anything unfinished | Switch its feature flag off |
| 17:00 Day 2 | Hard freeze |

## 6. Risks

| Risk | Likelihood | Impact | Mitigation |
| --- | --- | --- | --- |
| New AWS account limits or credit delays | Medium | High | Create the account first; local profile keeps work moving |
| Bedrock Claude access not yet enabled in us-east-1 | Medium | High | Request in hour 1; template fallback for advice; Ollama locally |
| SES sandbox limits email to verified addresses | High | Medium | Verify demo addresses; request production access on day 1 |
| Google OAuth consent screen in testing mode | High | Low | Add demo users as test users |
| iPhone browser push limits (Q-13) | High | Low | In-app and email cover it |
| Two people, 68 hours of estimated work | Certain | High | Decide Q-30 now |
| Folder name has leading and trailing spaces | Certain | Medium | Rename before the first SAM build |

## 7. Definition of done

- [ ] Every role signs in and sees only its own area.
- [ ] Citizen: household → risk → actions → Saathi with voice → nearest hospital → SOS → hospital acknowledges.
- [ ] Hospital: shift update → surge forecast → alert to all four roles → transfer request → accepted.
- [ ] District officer dashboard live.
- [ ] Time Machine replays at least 3 events.
- [ ] Child triage works.
- [ ] Video under 3:00, submitted before 22:00 IST.
