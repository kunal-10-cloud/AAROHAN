# Phase 0 · Foundation and contracts

**Goal:** freeze everything the other phases share, so they can be built in parallel. **Time box: 1.5 hours. Owner: whole team, led by Backend.**

## Deliverables

| Item | Detail |
| --- | --- |
| Repo | Monorepo as in `03-phase-independence.md`, on GitHub, `main` protected |
| `contracts/openapi.yaml` | All endpoints below, with request and response schemas |
| `contracts/schemas/` | JSON Schema for household, member, risk, reading, hospital, forecast, report, shelter |
| `contracts/fixtures/` | One realistic response per endpoint (Kanpur, Lucknow, Delhi, Amritsar, Shimla) |
| `contracts/districts.json` | 30 districts, 3 per state, with lat, lon and terrain |
| `contracts/flags.json` | `{ "saathi": true, "timeMachine": true, "alerts": false, "safety": false }` |
| `services/core` | Package skeleton with `aqi.py`, `scoring.py`, `geo.py`, `uplifts.py`, plus pytest |
| `infra/template.yaml` | Root SAM stack, an empty nested stack per phase, SSM parameters for table names |
| `web/` | Vite React TypeScript app with Tailwind, React Router, TanStack Query, MSW, i18next (hi, en) |
| AWS account | Region chosen, Bedrock model access granted, Location Service map and place index created, Budgets alert set |

## API contract (all phases)

`contracts/openapi.yaml` is the single source of truth. It is assembled from the API tables in each phase's TECH_SPEC, which own their paths:

| Path prefix | Owner phase |
| --- | --- |
| `/districts/*` (readings) | 1 |
| `/households/*/risk`, `/meta/scoring` | 2 |
| `/households/*`, `/sos`, `/me` (delete) | 3 |
| `/saathi/*` | 4 |
| `/forecast/*`, `/district/*`, `/meta/method` | 5 |
| `/replay/*` | 6 |
| `/me`, `/applications/*`, `/users/*`, `/notifications/*`, `/me/preferences`, `/me/push-subscriptions` | 7 |
| `/triage`, `/co/*`, `/reports/*`, `/shelters/*`, `/deaths/*`, `/roads/*` | 8 |
| `/hospitals/*`, `/transfers/*`, `/sos/*/ack` | 11 |
| `/authority/*` | 12 |

Errors use RFC 7807 problem JSON: `{type, title, status, detail}`. Every path except `/health` requires a Cognito (or dev) JWT.

## Tasks

- [ ] Create the GitHub repo and folders, and add the team.
- [ ] Choose the AWS region; request Bedrock model access (Claude Sonnet or Haiku); confirm the Polly Hindi voice.
- [ ] Write `districts.json` (30 districts).
- [ ] Write `openapi.yaml`, the schemas and the fixtures.
- [ ] Set up the SAM root stack with a `hello` Lambda deployed through API Gateway.
- [ ] Scaffold the web app: MSW serving fixtures, and Amplify connected to `main`.
- [ ] Add a CI GitHub Action that runs pytest, `npm test` and `sam validate`.

## Done when

- `sam deploy` works from a clean clone.
- The Amplify URL shows the web app running on mocks.
- Every endpoint in the table has a fixture, and MSW serves it.
- Bedrock returns a reply to a test prompt from a Lambda.
