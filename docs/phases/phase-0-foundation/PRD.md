# Phase 0 PRD · Foundation and contracts

| Field | Value |
| --- | --- |
| Priority | P0 (blocks nothing after it is done; everything reads its output) |
| Owner | Person A, with Person B for screens |
| Time box | 3 h (1.5 h for contracts, 1.5 h for ports, adapters and the local stack) |
| Depends on | nothing |
| Unblocks | Phases 1–9 (through contracts only) |

## Problem

Four people building ten phases in 30 hours will collide on shapes of data, URLs and table names. Every mismatch costs an integration hour we don't have.

## Goal

Freeze every shared interface in the first 90 minutes, so each phase can be built, tested and deployed alone against mocks.

## Non-goals

- No business logic (scoring, forecasting, agent).
- No real data ingestion.
- No UI screens beyond a shell that proves mocks and hosting work.

## Users of this phase

| User | Needs |
| --- | --- |
| Phase owners (engineers) | A spec they can code against without asking anyone |
| Frontend | Realistic mock responses for every endpoint |
| CI | One command to lint, test and validate infrastructure |

## Functional requirements

| ID | Requirement |
| --- | --- |
| P0-FR1 | `contracts/openapi.yaml` (OpenAPI 3.1) defines every endpoint in the TECH_SPEC table, with request, response and error schemas |
| P0-FR2 | `contracts/schemas/*.json` (JSON Schema 2020-12) define household, member, reading, risk, hospital, forecast, report, shelter, replay |
| P0-FR3 | `contracts/fixtures/<operationId>.json` exists for every operation and validates against its schema |
| P0-FR4 | `contracts/districts.json` lists 30 districts (3 per state/UT) with id, name, state, lat, lon, terrain, population |
| P0-FR5 | `contracts/flags.json` lists one boolean per optional feature |
| P0-FR6 | `infra/template.yaml` deploys a root stack with an HTTP API, one nested stack per phase (empty), and SSM parameters for table names |
| P0-FR7 | `services/core` installs as a Python package with pytest wired |
| P0-FR8 | `web/` builds, serves all fixtures through MSW and deploys on Amplify from `main` |
| P0-FR9 | CI runs on every pull request: `ruff`, `pytest`, `npm run lint`, `npm test`, `sam validate --lint`, fixture-schema validation |
| P0-FR10 | Bedrock returns a response to a test prompt from a deployed Lambda |
| P0-FR11 | `core` defines ports (table, blob, llm, notifier, secrets, identity, authz, geo, speech, clock) with an `aws`, a `local` and an in-memory adapter each, chosen by `SARDI_PROFILE` (see `docs/05-local-dev-and-portability.md`) |
| P0-FR12 | `make up` starts DynamoDB Local and LocalStack (and optional OpenSearch) with Docker Desktop; `make seed` creates tables and buckets from `infra/resources.yaml` |
| P0-FR13 | `make api` runs the Lambdas with `sam local start-api` against the local stack; `make web` points the UI at it |
| P0-FR14 | CI bans vendor SDK imports outside `adapters/` and runs each port's contract tests against every adapter |

## Non-functional requirements

- One-command deploy from a clean clone: `make deploy ENV=dev`.
- The whole app runs with no AWS account in the `local` profile; switching profiles needs no code change.
- No secrets in the repo; `.env.example` lists every variable.
- Contract changes need a pull request labelled `contract` approved by two people, and bump `contracts/VERSION`.

## Success metrics

- Zero integration bugs caused by shape mismatches at Checkpoint 1.
- Every phase owner starts coding within 15 minutes of the freeze.

## Risks

| Risk | Mitigation |
| --- | --- |
| Bedrock access pending | Request first; static templates let Phase 2 continue |
| Over-designing the spec | Time box: anything unclear becomes `additionalProperties: true` with a TODO |

## Open questions

- Region is decided: `us-east-1` (D-36). Confirm Claude model access in Bedrock there in the first 30 minutes.
- Will the folder be renamed to remove the leading and trailing spaces? (Recommended before `sam build`.)
