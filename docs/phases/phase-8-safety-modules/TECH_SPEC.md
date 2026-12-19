# Phase 8 · Safety modules

Five small, self-contained modules, each behind its own flag in `flags.json`. Each can be built, demoed or dropped alone. **Time box: 1–1.5 hours each; build in priority order.**

## 8a · CO night guard (priority 1)

- **Problem:** 95% of fatal CO cases happen in winter, mostly from angithis in closed rooms.
- **Feature:** a "Tonight" card on the Today screen for angithi or gas-geyser homes. It shows CO risk from 20:00 to 06:00, a 3-step checklist (window open 5 cm, put the fire out before sleeping, geyser outside the bathroom), and a bedtime reminder through the browser's Notification API.
- **Backend:** reuses the Phase 2 CO hazard. No new tables.
- **Roadmap:** a ₹500 ESP32 + MQ-7 CO sensor sending readings over MQTT to AWS IoT Core, which triggers an SNS alert.
- **Done when:** the card appears only for combustion-heated homes and only on nights with a CO score of 50 or more.

## 8b · Night shelters and "person in the cold" (priority 2)

- **Problem:** about 474 homeless deaths in one Delhi winter, while some shelters were empty.
- **Feature:**
  - Citizens report "someone sleeping in the cold" (photo optional; faces blurred on the device).
  - Shelter staff update occupancy.
  - The dashboard shows open reports next to the nearest shelters with free beds, so outreach teams can dispatch.
- **Backend:**
  - `Shelters` table.
  - `GET /shelters/nearest`, `PUT /shelters/{id}/occupancy`.
  - Reports of type `personAtRisk`.
  - Seed data in `seed/shelters.csv`, marked `isDemoData`.
- **UI:** a "Shelter beds" layer on the Help map, plus a dispatch list in the authority area.
- **Done when:** a report appears on the dashboard with the nearest 3 shelters that have beds.

## 8c · Child symptom triage (priority 3)

- **Problem:** parents can't tell when a child with flu or RSV needs a doctor, so antibiotics get misused.
- **Feature:** an 8-question flow (age, fever days, breathing rate, chest in-drawing, drinking, drowsiness, rash, oxygen if known). The result is one of `home care`, `see a doctor in 24 h` or `go now`.
- **Rules:** a fixed decision tree adapted from WHO IMCI danger signs, in `core/triage.py`. There's no AI in the decision. Saathi can explain the result.
- **Backend:** `POST /triage`, with an optional anonymous `symptom` report that feeds the hotspot map.
- **Done when:** any IMCI danger sign always returns `go now`, covered by unit tests.

## 8d · Excess winter deaths view (priority 4)

- **Problem:** cold deaths are undercounted by orders of magnitude.
- **Feature:**
  - Death reports (type `death`, cause marked `suspected cold`) from NGOs and officials.
  - A dashboard chart of reported winter deaths per week against a seasonal baseline.
  - A comparison with the official cold-wave death count.
- **Backend:** `GET /deaths/excess`, aggregating `Reports`. The `authority` role is needed to submit.
- **Done when:** the chart renders for one state from seeded reports labelled as demo.

## 8e · Hill access status (priority 5)

- **Problem:** snow closes roads in Himachal, Uttarakhand and J&K, cutting off access to hospitals.
- **Feature:** a road status layer (open, restricted or closed) for key hill routes, entered by officials. Nearest-hospital results in hill districts warn "route may be closed".
- **Backend:** `GET /roads/status?districtId`, with a small `Roads` table (PK `districtId`, SK `road#<id>`).
- **Roadmap:** ingest district disaster-management bulletins automatically.
- **Done when:** a closed road on the Manali route shows a warning on the Help map.
