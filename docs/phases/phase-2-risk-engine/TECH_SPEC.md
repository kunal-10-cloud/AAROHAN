# Phase 2 · Personal risk engine

**Goal:** for every household member, an explainable hourly risk score for the next 72 hours, with 2–3 concrete actions in Hindi or English. **Time box: 3 hours. Owner: Backend.**

## User stories

- As Ramesh's daughter, I want to see when in the next 3 days my father is at highest risk, and why.
- As a parent of a child with asthma, I want to know if my child can play outside today.
- As someone heating with an angithi, I want a warning on nights when carbon monoxide risk is high.

## Scoring model (`core/scoring.py`)

Each hour, compute five **hazard sub-scores** from 0 to 100 using the district reading:

| Hazard | Input | 0 | 50 | 100 |
| --- | --- | --- | --- | --- |
| Air | Indian AQI | 0–100 | 201–300 (Poor) | 401+ (Severe) |
| Cold | Wind chill (°C), terrain-aware | 15 or above | 6 (plains) / 0 (hills) | 2 or below (plains) / -10 or below (hills) |
| Fog | Visibility (m) | 1,000 or more | 200 (dense) | 50 or below (very dense) |
| CO night | Heating type, plus night temperature, plus wind | no combustion heating | angithi or gas geyser and 10°C or below | angithi and 5°C or below and wind under 5 km/h, 20:00–06:00 |
| Infection | Season and week (IDSP-style influence) | outside peak | Dec–Feb baseline | regional flu alert (manual flag) |

Interpolate linearly between the anchor points. The cold anchors loosely follow IMD cold-wave criteria; tune them against the history.

Then apply **vulnerability multipliers** for each member (cap each product at 100):

| Member trait | Air | Cold | Fog | CO | Infection |
| --- | --- | --- | --- | --- | --- |
| Age 0–4 | 1.4 | 1.3 | 1.0 | 1.3 | 1.5 |
| Age 60–74 | 1.2 | 1.4 | 1.1 | 1.2 | 1.3 |
| Age 75+ | 1.3 | 1.6 | 1.2 | 1.3 | 1.5 |
| Asthma or COPD | 1.7 | 1.2 | 1.0 | 1.2 | 1.3 |
| Cardiac or hypertension | 1.3 | 1.6 | 1.0 | 1.3 | 1.1 |
| Diabetes | 1.1 | 1.2 | 1.0 | 1.0 | 1.2 |
| Pregnant | 1.3 | 1.1 | 1.0 | 1.4 | 1.2 |

Multiply all traits a member has, capped at 2.0 per hazard.

**Total score** = the highest adjusted hazard + 0.25 × the sum of the other adjusted hazards above 40, capped at 100. One severe hazard dominates, and several moderate hazards add up.

| Level | Score | Colour |
| --- | --- | --- |
| Safe | 0–24 | green |
| Caution | 25–49 | yellow |
| High | 50–74 | orange |
| Danger | 75–100 | red |

The multipliers are a **transparent heuristic**. Say so in the UI ("How we score") and in the writeup. Phase 6 shows how they performed against past events.

## Actions

Each rule-based action has an id, a condition and a priority. The top 3 by priority are returned. Examples:

| id | When | Action (English) |
| --- | --- | --- |
| `air_indoor_child` | air ≥ 60 and age 0–17 | Keep outdoor play indoors today; best window is {bestHour} |
| `air_mask` | air ≥ 50 | Wear an N95 outdoors; cloth masks don't filter PM2.5 |
| `cold_morning_walk` | cold ≥ 50 and cardiac or 60+ | Skip the early walk; go after {warmestHour} |
| `co_ventilate` | CO ≥ 50 | Don't sleep with an angithi in a closed room; keep a window open |
| `fog_drive` | fog ≥ 60 | Avoid driving before {clearHour}; use low beams |
| `meds_inhaler` | air ≥ 50 and asthma or COPD | Keep your reliever inhaler on you |

`{bestHour}` and the other slots are computed from the 72-hour timeline (the lowest-risk window in daylight).

**Bedrock's job is language only.** It turns the chosen action ids and slots into warm, short Hindi or English text. It never decides the risk. Prompt: system = "You write one or two short sentences per action for an Indian family. Do not add medical claims. Keep numbers as given." Cache the output in `AdviceCache` by `hash(actionIds, slots, lang)`. If Bedrock fails, fall back to the static templates.

## API

`GET /households/{id}/risk?hours=72` returns:

```json
{
  "householdId": "h_123",
  "districtId": "UP-KNP",
  "generatedAt": "2026-12-19T06:00:00+05:30",
  "members": [{
    "memberId": "m_1", "nickname": "Papa",
    "now": { "score": 81, "level": "danger", "top": "cold" },
    "timeline": [{ "ts": "2026-12-19T06:00:00+05:30", "score": 81, "level": "danger", "hazards": { "air": 52, "cold": 88, "fog": 70, "co": 0, "infection": 35 } }],
    "peak": { "ts": "2026-12-20T05:00:00+05:30", "score": 86 },
    "actions": [{ "id": "cold_morning_walk", "text": "Aaj subah ki sair na karein, 11 baje ke baad jaayein.", "priority": 1 }],
    "why": ["Wind chill 3°C at 6 AM", "Heart condition raises cold risk"]
  }]
}
```

## Database

- Reads `Readings` and `Households`.
- Writes `RiskSnapshots` (current hour only) and `AdviceCache`.

## Tasks

- [ ] `scoring.py`: hazard curves, multipliers, combination and levels, with at least 20 unit tests.
- [ ] `actions.py`: rules and slot filling.
- [ ] Bedrock advice writer with caching and template fallback.
- [ ] Risk Lambda and API route.
- [ ] A "How we score" JSON for the UI.

## Done when

- The Kanpur fixture household returns 72 hourly points per member in under 800 ms (cached).
- The output changes sensibly when a member's condition changes (tests cover a child with asthma, a 70-year-old with a heart condition, and an angithi household).
- Every `danger` level comes with at least one action and one reason.
