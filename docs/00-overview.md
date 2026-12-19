# 00 · Overview

## Problem statement

> How might we turn winter's environmental and health signals into personal, timely actions for vulnerable people, and give health authorities a live, ground-level view of where winter is hurting people, so preventable cold and smog harm is caught before it reaches the emergency room?

### The evidence behind it

| # | Problem | Evidence |
| --- | --- | --- |
| 1 | Hospitals get no warning of smog surges | Six Delhi hospitals: about 67–69k acute respiratory cases a year, admissions rising (ICMR study via Business Standard) |
| 2 | Asthma in schoolchildren | About 1 in 3 Delhi schoolchildren has asthma or airflow obstruction (Lung India, 2021) |
| 3 | AQI numbers don't say what to do | Apps show a number, not advice for a specific condition |
| 4 | Heart attacks and strokes on cold mornings | 10–15% more cases during cold waves (LNJP Hospital, Delhi) |
| 5 | Carbon monoxide from angithis and geysers | 95% of fatal CO cases happen in winter (AIIMS forensic study) |
| 6 | Homeless people dying of cold | About 474 deaths in one Delhi winter (NGO count), while some shelters sat empty |
| 7 | Cold deaths undercounted | About 655k cold-linked deaths a year (Lancet Planetary Health, 2021) against 8,169 official deaths across 39 years |
| 8 | Flu and RSV in children | Parents can't tell when to see a doctor, so antibiotics get misused (IMA) |
| 9 | Pollution protection expensive and unclear | Purifiers cost ₹10–15k plus 18% GST |
| 10 | Vitamin D deficiency and winter mood | 1 in 5 Indians vitamin D deficient (ICRIER–ANVKA, 2025) |

Source links are in the research notes. Check each figure before it goes on a slide.

## Product

**Aarohan** ("winter bridge"): one forecast that serves two sides.

- **People:**
  - Household health profiles.
  - 72-hour personal risk timeline per member.
  - Advice in Hindi and English.
  - The Sardi Saathi AI agent.
  - SOS and reports of people at risk.
- **Infrastructure:**
  - Hospital capacity (beds, ICU, oxygen, paediatric beds).
  - 7-day district surge forecast.
  - Over-capacity alerts.
  - Hotspot map.
- **History:** past winters calibrate the scores and forecasts, and the Time Machine replays them to show alerts would have fired early.

## Scope

- **Covered:** Punjab, Haryana, Delhi-NCR, Uttar Pradesh, Bihar, Rajasthan, Uttarakhand, Himachal Pradesh, Jammu & Kashmir, Ladakh.
- **MVP:** 30 district headquarters, 3 per state (list in `contracts/districts.json`).
- **Languages:** Hindi and English in the MVP. Punjabi and Urdu are on the roadmap.

## Pitch line

> AQI apps tell you the air is bad. Aarohan tells Ramesh's daughter that her father shouldn't walk at 6 AM tomorrow, and tells Kanpur's district hospital to expect more respiratory cases on Thursday.

## How this wins (mapped to judging criteria)

| Criterion | How Aarohan scores |
| --- | --- |
| Idea and impact | One person (Ramesh, 68, Kanpur) and one moment (a cold-wave morning), at North India scale |
| Built on AWS | 10+ services, each with a visible job in the demo, deployed with infrastructure as code |
| Design and usability | 3-step setup, one colour per risk level, Hindi first |
| Execution | P0 loop works end to end; unfinished phases hidden behind flags |
| Demo video | Under 3 minutes, scripted (Phase 10) |

## Amazon interview signals

- **Working Backwards:** the writeup is a PR/FAQ.
- **Customer Obsession:** the story starts with one person.
- **Dive Deep:** the Time Machine backtest, plus an honest "data we used vs data we wish we had".
- **Frugality:** serverless design with a measured cost per 1,000 users.
- **Think Big:** a roadmap to plugging in real hospital data and expanding to other states.

## Data honesty rules

- Weather and AQI are **real** (Open-Meteo, CPCB).
- Hospital names and locations are **real**. Capacity is **seeded and labelled "demo data"** in the UI.
- Surge multipliers come from **published reports**, each with its source in `data/uplifts.json`.
- We never claim a machine learning model was trained on patient data.
