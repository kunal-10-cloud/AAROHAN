# Aarohan

Winter health for North India: a responsive website for families and the hospital system, built for **WeMakeDevs Winter Hacks x AWS** (submissions close **20 Dec 2026, 23:59 IST**).

- **Families** get a 72-hour personal risk forecast for each household member, advice in Hindi, English or Hinglish, the Saathi voice assistant, a child symptom checker, the nearest hospital with capacity, and SOS.
- **Hospitals** record capacity and logistics every shift, move patients through transfer requests, receive SOS alerts and get warned of surges 7 days ahead.
- **District officers and state health authorities** see how capacity, patients and supplies are flowing.

## Where to read

| File | What it holds |
| --- | --- |
| [docs/DECISIONS.md](docs/DECISIONS.md) | Every product decision made so far (the source of truth) |
| [docs/PRD.md](docs/PRD.md) | Master PRD: roles, permissions, flows, notifications, NFRs, open questions |
| [docs/00-overview.md](docs/00-overview.md) | Problem evidence, pitch, judging fit |
| [docs/01-architecture.md](docs/01-architecture.md) | AWS architecture and request flows |
| [docs/02-data-model.md](docs/02-data-model.md) | DynamoDB tables, indexes, S3 layout, privacy |
| [docs/03-phase-independence.md](docs/03-phase-independence.md) | Contract-first rules, repo layout |
| [docs/04-planner.md](docs/04-planner.md) | Effort vs time, build order, schedule for 2 people, risks |
| [docs/05-local-dev-and-portability.md](docs/05-local-dev-and-portability.md) | Local, hybrid and AWS profiles; AWS open-source tools; ports and adapters |
| [docs/06-tech-stack.md](docs/06-tech-stack.md) | Full tech stack |
| [docs/07-layers-and-dependencies.md](docs/07-layers-and-dependencies.md) | Build layers (L0–L5), today's basic flows, phase dependencies |
| [docs/08-demo-datasets.md](docs/08-demo-datasets.md) | Datasets per layer, access checked, synthetic generators, honesty badges |
| [docs/phases/](docs/phases/README.md) | One folder per phase (0–12), each with `PRD.md`, `TECH_SPEC.md`, `TASKS.md` |
| [docs/engineering/](docs/engineering/README.md) | How we work: ownership (proposed), workflow, PR rules, agent skills, Notion summary |

## Phases at a glance

| # | Phase | Priority |
| --- | --- | --- |
| 0 | Foundation and contracts | P0 |
| 1 | Data ingestion and history | P0 |
| 2 | Personal risk engine | P0 |
| 3 | Citizen website | P0 |
| 4 | Saathi AI assistant (text and voice) | P0 |
| 5 | Surge forecast and district officer dashboard | P0 |
| 6 | Time Machine backtest | P0 (core of demo) |
| 7 | Accounts, roles, approvals and notifications | P0 |
| 8 | Safety modules (triage P0; CO, person-in-cold, deaths, hill roads P1) | P0 / P1 |
| 9 | Ops, security, cost | P1 |
| 10 | Demo, PR/FAQ, submission | P0 |
| 11 | Hospital operations and logistics | P0 |
| 12 | Health authority state overview | P1 |

Every phase after 0 depends only on the frozen contracts in `contracts/`, never on another phase's code.
