# Aarohan: project summary

*WeMakeDevs x AWS Winter Hacks. Deadline 20 Dec 2026, 23:59 IST. Feature freeze 17:00 IST, submit by 22:00 IST.*
*Team: Ananya (GitHub ANANYA542) and Kunal (kunal-10-cloud). Repo: github.com/kunal-10-cloud/AAROHAN (private). The repo docs are the source of truth. This page is a summary.*

## What it is

Aarohan is a winter-health website for North India: 29 districts in 10 states/UTs. It is a responsive, mobile-first website in Hindi, English and Hinglish.

- **Citizens**: a 72-hour personal risk forecast for each family member (cold, air quality and other hazards), Saathi (an AI assistant with voice), finding a nearby hospital with free beds, and SOS.
- **Hospitals**: shift capacity updates (beds, ICU, oxygen, later logistics), an SOS inbox with acknowledge, transfers between hospitals, and surge forecasts.
- **District officers and the state health authority**: dashboards.
- **Time Machine**: replays past winters to show the warnings Aarohan would have given.

## Architecture in brief

The browser runs a React/Vite site. It calls an API Gateway HTTP API, which runs Python 3.12 Lambdas (one per service: risk, households, hospitals, SOS, Saathi, surge and others). Every Lambda shares a core layer (`aarohan_core`) for auth, Cedar permissions, risk scoring and DynamoDB adapters.

- Data is stored in DynamoDB and S3. Weather and air-quality data is pulled from Open-Meteo every hour.
- Cognito handles sign-in (email and Google). Bedrock (Claude) powers Saathi and advice. Polly provides voice.
- Everything runs on AWS us-east-1. A local profile runs the same code with DynamoDB Local and dev tokens.
- The API contract (`contracts/openapi.yaml`) comes first. The UI is built against fixtures and mocks, so the front end and back end can be built in parallel.

Full details: `docs/01-architecture.md`.

## Status by layer (19 Dec, evening)

| Layer | Status |
| --- | --- |
| L0 Foundation (repo, contract, sign-in, CI, local stack) | Done |
| C1 Basic flows (citizen risk → help → SOS; hospital shift update → inbox → acknowledge) | Backend and both UIs built on mocks. Next: run end to end on the real backend, then deploy to AWS |
| C2 Intelligence (Saathi with voice, Bedrock advice, surge alerts, notifications, approvals) | Not started |
| C3 Network and evidence (transfers, logistics, district dashboard, Time Machine, child triage) | Not started |
| L4 Breadth (health authority, safety modules, ops) | Only if time is left |
| L5 Ship (freeze, demo, video, submission) | 20 Dec, 17:00–22:00 IST |

## Who owns what (PROPOSED, to confirm)

- **Ananya**: C1 end to end and deploy, Saathi and advice, notifications/approvals/invites, SOS re-route, child triage, health authority overview, README and submission. Also owns the API contract, the core package and the web shell.
- **Kunal**: surge forecast and alerts, transfers and logistics, district dashboard, history and Time Machine, safety modules, ops, demo video. Also owns the infra template and CI.

Details and the RACI table: `docs/engineering/ownership.md`.

## How we work

- Each person owns whole features: backend, UI and tests.
- One branch per ticket (`feat/<ticket-id>-slug`) and one PR per branch. **The partner reviews**, and CI must be green before merge.
- Any change to the API contract needs both people. Fixtures, mocks and contract tests are updated in the same PR.
- Make the smallest complete change. Commits carry no AI attribution lines.
- Claude Code skills in the repo (`.claude/skills/`) run the routine steps: implement-ticket, contract-change, add-endpoint, add-screen, review-pr, integrate-and-verify, deploy-aws, demo-prep.

Details: `docs/engineering/workflow.md`.

## Links (in the repo)

- Decisions (source of truth): `docs/DECISIONS.md`
- Product requirements: `docs/PRD.md`
- Layers and tickets: `docs/07-layers-and-dependencies.md`
- Plan and schedule: `docs/04-planner.md`
- Tickets per phase: `docs/phases/*/TASKS.md`
- Engineering docs: `docs/engineering/README.md`
