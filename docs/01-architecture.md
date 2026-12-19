# 01 · Architecture

Fully serverless on AWS. One region for everything: `us-east-1` (N. Virginia), per D-36. Deployed with AWS SAM: one root stack plus one nested stack per phase.

## Diagram

```mermaid
flowchart LR
  subgraph Sources[External data]
    OM[Open-Meteo forecast + air quality + archive]
    CP[CPCB AQI via data.gov.in]
  end

  subgraph Ingest[Phase 1]
    EB[EventBridge Scheduler<br/>hourly + daily]
    LI[Lambda ingest]
  end

  subgraph Store[Storage]
    DDB[(DynamoDB tables)]
    S3[(S3 history + seed)]
  end

  subgraph Compute[API layer]
    APIGW[API Gateway HTTP API]
    LR[Lambda risk - Phase 2]
    LS[Lambda surge - Phase 5]
    LT[Lambda replay - Phase 6]
    LA[Lambda Saathi agent<br/>Strands + Bedrock - Phase 4]
    LSF[Lambda safety - Phase 8]
  end

  subgraph Edge[Frontend]
    AMP[Amplify Hosting<br/>React responsive website]
    COG[Cognito - Phase 7]
    LOC[Amazon Location Service<br/>maps + places]
  end

  subgraph Notify[Phase 7]
    SNS[SNS topics + SES email + Web Push]
    POL[Polly voice]
  end

  OM --> LI
  CP --> LI
  EB --> LI
  LI --> DDB
  LI --> S3
  AMP --> APIGW
  AMP --> LOC
  COG --> APIGW
  APIGW --> LR & LS & LT & LA & LSF
  LR --> DDB
  LS --> DDB
  LT --> S3
  LA --> LR
  LA --> LS
  EB --> LS
  LS --> SNS
  LR --> SNS
  LA --> POL
  CW[CloudWatch logs, metrics, alarms - Phase 9] -.-> Compute
```

## AWS services and their jobs

| Service | Job | Phase |
| --- | --- | --- |
| AWS Amplify Hosting | Hosts the React responsive website (citizen app and authority dashboard) with CI from GitHub | 0, 3, 5 |
| Amazon API Gateway (HTTP API) | Single API surface, JWT authorizer from Cognito | 0 |
| AWS Lambda (Python 3.12) | Ingest, risk, surge, replay, agent, alerts, safety | 1–8 |
| Amazon DynamoDB | Readings, households, risk snapshots, hospitals, forecasts, reports, shelters | all |
| Amazon S3 | Past winters (Parquet), seed data, raw pulls, exports | 1, 6 |
| Amazon EventBridge Scheduler | Hourly ingest, 06:00 IST daily surge forecast, evening CO-risk alert run | 1, 5, 7 |
| Amazon Bedrock | Claude model for advice text and the Saathi agent | 2, 4 |
| Strands Agents (AWS open source) | Agent loop with tools for Saathi | 4 |
| Amazon Location Service | Base map tiles, place search for hospitals and shelters, routing | 3, 5, 8 |
| Amazon Cognito | Sign-in for all roles: Google federation and email + password; groups per role | 7 |
| Amazon SNS | Internal fan-out of events (SOS, surge, transfers) to the notification Lambda | 7 |
| Amazon SES | Transactional email (approvals, SOS, transfers, surge alerts, digests) | 7 |
| Amazon Polly | Hindi voice for Saathi replies (confirm the available hi-IN voices in us-east-1) | 4 |
| Amazon CloudWatch | Logs, metrics, alarms, one ops dashboard shown in the demo | 9 |
| AWS SAM | Infrastructure as code, one command deploy | 0 |
| AWS Budgets | Spend alert at $5 and $20 | 9 |

Check the Polly voice name and Bedrock model availability in your chosen region in the first 30 minutes.

## Request flows

**Citizen opens the app**

1. Amplify serves the website. The user is signed in through Cognito (Google or email), and the household id comes from their profile.
2. `GET /households/{id}/risk?hours=72` goes to the risk Lambda.
3. The risk Lambda reads `Readings` for the district (forecast rows), scores each member, and caches the result in `RiskSnapshots`.
4. If advice text for that factor set is not cached, it calls Bedrock once and stores the text by `hash(factors, lang)`.
5. The UI renders the timeline and the actions.

**Daily surge forecast**

1. EventBridge fires at 06:00 IST and runs the surge Lambda for all 30 districts.
2. For each district and each of the next 7 days, it computes expected admissions per category from baseline × uplifts (see Phase 5).
3. It writes `Forecasts` and compares the forecast with `Hospitals` capacity.
4. Where the capacity ratio is 0.85 or above, it writes an alert to `Reports` (type `capacityAlert`) and publishes to the SNS topic `authority-alerts`.

**Saathi chat**

1. `POST /saathi/chat` sends `{sessionId, text, householdId, lang}`.
2. The Strands agent (on Bedrock) runs with tools `get_my_risk`, `find_hospital`, `tonight_advice`, `report_emergency`.
3. Its tools call the same internal functions as the public APIs (shared Python package `aarohan_core`), not HTTP, to keep latency low.
4. It returns text plus an optional Polly audio URL (presigned S3 URL).

## Environments

| Env | Purpose | Data |
| --- | --- | --- |
| `local` | `sam local start-api` plus MSW mocks in the UI | fixtures |
| `dev` | Shared team stack | real readings, seeded hospitals |
| `demo` | Frozen stack for the video and judges | same as dev, frozen at T-2h |

## Non-functional targets

- `GET /risk` p95 under 800 ms when the advice is cached, under 4 s on the first Bedrock call.
- Saathi reply under 8 s (API Gateway's 30 s timeout is the hard ceiling).
- Ingest for 30 districts finishes in under 60 s.
- Cost at demo scale stays under the AWS Budgets alert. Measure it on the day; don't guess it.
