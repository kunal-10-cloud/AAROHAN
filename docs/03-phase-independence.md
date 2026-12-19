# 03 · How the phases stay independent

Only Phase 0 is shared. Every other phase depends only on the contracts Phase 0 freezes, never on another phase's code. Phases 1 to 9 can be built in parallel, in any order, and any one of them can be dropped without breaking the rest.

## Rules

1. **Contracts first.** Phase 0 freezes `contracts/openapi.yaml`, `contracts/schemas/*.json`, the table keys in `02-data-model.md` and `contracts/districts.json`. A contract change needs the whole team to agree and bumps `contracts/VERSION`.
2. **Fixtures for everything.** Every endpoint has a fixture in `contracts/fixtures/`. The UI runs on MSW (Mock Service Worker) until the real API is live, then switches with `VITE_USE_MOCKS=false`.
3. **One nested SAM stack per phase.** Each deploys, fails or rolls back alone. Tables are owned by the stack of the phase that writes them; other phases get the table name through SSM Parameter Store (`/aarohan/<env>/tables/<name>`).
4. **Feature flags.** Each phase is shown only when its flag is on (`contracts/flags.json`, served from S3), so the demo never shows a half-built screen.
5. **Shared library, not shared services.** Pure functions (AQI calculation, scoring, geohash) live in `services/core/aarohan_core`, which is versioned and has unit tests. Phases import it; they don't call each other over HTTP.

## Phase input/output matrix

| Phase | Reads | Writes | Runs alone with |
| --- | --- | --- | --- |
| 1 Ingestion | Open-Meteo, CPCB | `Readings`, S3 `history/` | nothing |
| 2 Risk engine | `Readings` | `RiskSnapshots`, `AdviceCache`, `/risk` | `fixtures/readings.json` |
| 3 Citizen UI | `/households`, `/risk`, `/hospitals/nearest` | `Households`, `Reports` | MSW mocks |
| 4 Saathi agent | core library, `Readings`, `Hospitals` | `ChatSessions`, `/saathi/chat` | fixture-backed tool stubs |
| 5 Hospitals and surge | `Readings`, `Hospitals`, `seed/baselines.json` | `Forecasts`, `Reports` (`capacityAlert`), `/surge`, `/hospitals` | seeded hospitals, fixture readings |
| 6 Time Machine | S3 `history/` | `/replay` | static history files |
| 7 Alerts and auth | `RiskSnapshots`, `Forecasts`, `Reports` | SNS, Cognito, `Subscriptions` | synthetic events |
| 8 Safety modules | own tables, `Readings` | `Shelters`, `Reports`, own APIs | own fixtures |
| 9 Ops | all stacks | alarms, dashboards, budgets | nothing |
| 10 Demo | deployed URLs | video, writeup | nothing |

## Repo layout

```
aarohan/
  README.md
  docs/                      this plan, PR/FAQ, demo script
  contracts/
    VERSION
    openapi.yaml
    schemas/                 household, member, risk, reading, hospital, forecast, report, shelter
    fixtures/                one JSON per endpoint response
    districts.json
    flags.json
  infra/
    template.yaml            root SAM stack
    stacks/                  p1-ingest.yaml ... p9-ops.yaml
  services/
    core/aarohan_core/     aqi.py, scoring.py, geo.py, uplifts.py, models.py
    ingest/                  Phase 1
    risk/                    Phase 2
    households/              Phase 3 (households and reports APIs)
    saathi/                  Phase 4
    surge/                   Phase 5
    replay/                  Phase 6
    alerts/                  Phase 7
    safety/                  Phase 8 (co, shelters, triage, deaths, hills)
  web/                       React + Vite + TypeScript + Tailwind
    src/citizen/             Phase 3
    src/authority/           Phase 5 dashboard, Phase 6 replay
    src/shared/              api client, map, i18n (hi, en), risk colours
    src/mocks/               MSW handlers built from contracts/fixtures
  data/                      scripts to pull history, build seeds, uplift sources
```

## Branching

- `main` deploys to `dev` automatically (Amplify for the web app, a GitHub Action running `sam deploy` for the backend).
- One branch per phase (`p3-citizen-ui`). Merge small and often, and rebase on contract changes.
- Tag `demo-freeze` at T-2h. The `demo` stack deploys from that tag only.
