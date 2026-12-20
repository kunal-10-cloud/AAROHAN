# Plan: hackathon-ready (20 Dec 2026, deadline 23:59 IST)

Branch `feat/hackathon-ready` (includes Ananya's `fix/e2e-journey-findings`). Verify gate: `.claude/verify.sh`.
Rule: fix what the demo shows; no new modules.

| # | Task | Owner | Done when |
|---|---|---|---|
| 1 | Risk actions use the worst hazards of the next 24 h (not only the current hour); infection action; `peak.top`/`peak.level`; card shows the coming peak | me | Ramesh (60-74, cardiac) gets "skip the early walk" at 11 AM when 7 AM tomorrow is cold danger; tests |
| 2 | Surge: district alerts empty while a hospital shows 87%; paeds 0 shown; flat 7-day bars drawn above the 85% line | subagent | Root cause found, fixed with a test, chart matches numbers |
| 3 | Demo data: Sunita's SOS reaches the demo hospital (UP-KNP-H01); hospital types; `make ingest` / `make forecast` | subagent | Fresh `make up seed ingest forecast` gives a working demo |
| 4 | AWS sign-in = option A (demo accounts on AWS, decided by Kunal 20 Dec): no API authorizer, `AUTH_MODE=dev` on AWS; Cognito/Google left out of the deploy | me | `sam build` + `sam local start-api` serve the web app end to end |
| 5 | Deploy (`sam deploy`, seed, ingest, forecast, Amplify Hosting) | Kunal + me | Demo flows work on the AWS URL |

Risk accepted for 4: anyone with the URL can mint any role's token. Data is demo data; say so in the writeup.
