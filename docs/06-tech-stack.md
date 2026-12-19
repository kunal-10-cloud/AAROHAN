# 06 · Tech stack

Each row names the default and, where it matters, the local alternative selected by `SARDI_PROFILE` (see `05-local-dev-and-portability.md`).

## Frontend

| Layer | Choice |
| --- | --- |
| Framework | React 18 + TypeScript, built with Vite |
| Styling | Tailwind CSS |
| Routing | React Router |
| Server state | TanStack Query |
| Mocks | MSW (Mock Service Worker) from `contracts/fixtures` |
| Translation | i18next (Hindi, English) |
| Maps | MapLibre GL: Amazon Location style (`aws`), OpenStreetMap-based style (`local`) |
| Charts | Recharts |
| Push | Web Push API with a small service worker for notifications only (no offline caching) |
| Auth UI | Amplify Auth with Cognito (`aws`); dev role picker (`local`) |
| Hosting | AWS Amplify Hosting (`aws`); Vite dev server (`local`) |

## Backend

| Layer | Choice |
| --- | --- |
| Language | Python 3.12 |
| Compute | AWS Lambda; run locally with SAM CLI (`sam local start-api`) |
| API | API Gateway HTTP API |
| Lambda utilities | AWS Lambda Powertools (logs, metrics, tracing, validation) |
| Models | Pydantic v2 |
| HTTP client | httpx (async) |
| Data | pandas, pyarrow (Parquet history) |
| Architecture | Ports and adapters in `services/core`; no vendor SDK outside `adapters/` |

## AI

| Layer | `aws` / `hybrid` | `local` |
| --- | --- | --- |
| Agent framework | Strands Agents | Strands Agents |
| Model | Claude on Amazon Bedrock | Open model through Ollama (`OllamaModel`) |
| Voice | Amazon Polly | Browser speech synthesis |
| Safety | Bedrock Guardrails + our red-flag check | Our red-flag check |
| Prompt prototyping | PartyRock | PartyRock |

## Data, infrastructure and security

| Concern | `aws` | `local` |
| --- | --- | --- |
| Database | DynamoDB | DynamoDB Local |
| Files | S3 | LocalStack S3, or filesystem |
| Schedules | EventBridge Scheduler | `make tick` / APScheduler calling the same handlers |
| Notifications | SNS | LocalStack SNS, or console with a dev inbox page |
| Secrets | SSM Parameter Store / Secrets Manager | LocalStack SSM, or `.env` |
| Encryption | KMS | LocalStack KMS, or a dev key |
| Identity | Cognito | Dev JWT issuer |
| Authorisation | Cedar policies (`cedarpy`) | Cedar policies (`cedarpy`) |
| Geo search | DynamoDB geohash (default), OpenSearch (optional) | Same |
| Monitoring | CloudWatch, AWS Budgets | Console logs |
| Containers | n/a | Docker Desktop |
| Infrastructure as code | AWS SAM | SAM CLI + `infra/local/compose.yaml` |

## External data

| Data | Source |
| --- | --- |
| Weather forecast and history | Open-Meteo (free, no key) |
| Air quality | Open-Meteo Air Quality (CAMS); CPCB via data.gov.in optional |

## Tooling

| Concern | Choice |
| --- | --- |
| Contracts | OpenAPI 3.1, JSON Schema 2020-12, `openapi-typescript` |
| Python tests | pytest, Hypothesis; in-memory adapters instead of AWS mocks |
| Web tests | Vitest, Testing Library, Playwright |
| Lint | ruff (with banned-import rule), ESLint |
| CI | GitHub Actions |
| Task runner | Makefile |
