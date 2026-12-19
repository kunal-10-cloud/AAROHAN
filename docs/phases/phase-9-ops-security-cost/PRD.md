# Phase 9 PRD · Ops, security and cost

| Field | Value |
| --- | --- |
| Priority | P1 |
| Owner | Person A |
| Time box | 2 h, spread across the build |
| Depends on | Phase 0 stacks; applies to every phase's resources |
| Consumers | The team (during the hackathon); judges and Amazon reviewers (as evidence of engineering maturity) |

## Problem

Hackathon projects usually look fine in the demo and are opaque, insecure and unpriced underneath. Amazon reviewers look for operational thinking.

## Goal

Make Aarohan observable, least-privilege and measurably cheap, and show the evidence in the video and writeup.

## Non-goals

- Multi-region failover.
- Formal compliance certification.

## Functional requirements

| ID | Requirement |
| --- | --- |
| P9-FR1 | Structured JSON logs, metrics and tracing via AWS Lambda Powertools in every Lambda |
| P9-FR2 | Custom metrics: ingest success, risk latency, Bedrock calls, cache hit rate, Saathi emergencies, capacity alerts |
| P9-FR3 | Alarms: ingest under 28 of 30, Lambda errors above 2% over 5 min, API p95 above 3 s |
| P9-FR4 | One CloudWatch dashboard `Aarohan-Ops` |
| P9-FR5 | Least-privilege IAM per function; no `*` resources |
| P9-FR6 | API throttling and CORS limited to the app domains |
| P9-FR7 | Secrets in Secrets Manager or SSM SecureString |
| P9-FR8 | AWS Budgets alerts at $5 and $20 |
| P9-FR9 | Cost per 1,000 active households per month, computed from measured usage |
| P9-FR10 | Delete-my-data removes all of a household's items |

## Success metrics

- Alarm fires when ingest is deliberately broken.
- IAM review finds no wildcard resources.
- The writeup includes a measured cost table.

## Risks

| Risk | Mitigation |
| --- | --- |
| Time pressure pushes this to the end | Powertools and IAM templates added from Phase 0 onwards |
