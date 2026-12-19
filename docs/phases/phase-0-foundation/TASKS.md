# Phase 0 tasks and test plan

Estimates are in hours of focused work. `Dep` lists the tickets that must be done first.

Owners: **A** = Person A (backend, data, AI, infra), **B** = Person B (frontend, design, demo).

## Tickets

| ID | Ticket | Owner | Est | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| F-01 | Create the GitHub repo, folder skeleton, `.gitignore`, `.editorconfig`, `Makefile`, `.env.example` | A | 0.25 | none | Clone builds the folder tree in `docs/03-phase-independence.md` |
| F-02 | Pick the region, request Bedrock model access, check the Polly Hindi voice, set an AWS Budgets alert | A | 0.25 | none | Access granted or fallback region chosen; budget emails confirmed |
| F-03 | Write `districts.json` (30 districts) | A | 0.5 | F-01 | Validates against `schemas/district.json`; 3 per state/UT |
| F-04 | Write `openapi.yaml` and `schemas/*` | A | 0.75 | F-01 | `npx @redocly/cli lint` passes |
| F-05 | Write fixtures for every operation | A | 0.5 | F-04 | `scripts/validate_fixtures.py` passes |
| F-06 | SAM root stack: HTTP API, CORS, a `hello` Lambda, empty nested stacks, SSM table-name parameters | A | 0.5 | F-01 | `sam deploy` prints the API URL; `GET /hello` returns 200 |
| F-07 | `services/core` package: `pyproject.toml`, empty modules, pytest, ruff | A | 0.25 | F-01 | `pytest` runs and passes on a placeholder test |
| F-08 | Web shell: Vite React TS, Tailwind, Router, TanStack Query, i18next, MSW from fixtures; Amplify app on `main` | B | 0.75 | F-05 | Amplify URL renders a page that lists districts from mocks |
| F-09 | Generate the TypeScript API types from `openapi.yaml` (`openapi-typescript`) | B | 0.25 | F-04 | `web/src/shared/api/types.ts` compiles |
| F-10 | Bedrock smoke-test Lambda | A | 0.25 | F-02, F-06 | `GET /hello/bedrock` returns model text |
| F-12 | Ports (`Protocol` classes) and the factory in `core`; `config.py` with profiles `local`, `hybrid`, `aws` | A | 0.5 | F-07 | `get_table()` returns the right adapter per profile |
| F-13 | Adapters: DynamoDB (endpoint-aware), memory; S3 (endpoint-aware), filesystem; SNS, console; SSM, env; Bedrock, Ollama, templates | A | 0.75 | F-12 | Port contract tests pass for every adapter |
| F-14 | `infra/local/compose.yaml` (DynamoDB Local, LocalStack, optional OpenSearch), `infra/resources.yaml`, `make up/seed/api/web` | A | 0.5 | F-06 | Fresh clone runs end to end locally with Docker Desktop |
| F-15 | Identity and authz: dev-JWT issuer, Cognito verifier stub, Cedar policies in `contracts/policies/*.cedar` with `cedarpy` | A | 0.5 | F-12 | Policy tests: citizen denied capacity update, authority allowed |
| F-11 | CI workflow (`.github/workflows/ci.yml`) | A | 0.25 | F-04–F-08 | A PR shows all checks green |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| Fixtures match schemas | Contract | `scripts/validate_fixtures.py` with `jsonschema` in CI |
| OpenAPI is valid | Lint | Redocly lint in CI |
| Infrastructure is valid | Lint | `sam validate --lint` |
| Deploy works from clean clone | Smoke | Fresh clone in a temp folder, `make deploy ENV=dev`, `curl /hello` |
| Mocks serve every operation | Unit | Vitest loops every fixture through the MSW handler |
| Port contract tests | Contract | Same pytest suite per port, parametrised over each adapter |
| No vendor imports leak | Lint | ruff `flake8-tidy-imports` banned-api rule for `boto3`, `ollama`, `opensearchpy` outside `adapters/` |
| Local profile end to end | Smoke | `make up seed api`, then `curl localhost:3000/districts` |

## Exit checklist

- [ ] All tickets accepted.
- [ ] `contracts/VERSION` set to `1.0.0` and tagged `contracts-v1`.
- [ ] Team told: "contracts frozen, go".
