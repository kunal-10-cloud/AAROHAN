---
name: integrate-and-verify
description: Run Aarohan's full local check (lint, tests, web build, SAM build, local API end to end) before a PR or after merging main. Use before pushing, or when asked to verify that a flow works on the real backend.
---

# Integrate and verify

From the repo root:

```bash
make setup                      # once: venv + core deps
make lint test                  # ruff + pytest (same as CI)
(cd web && npm ci && npm run lint && npm run build)
make up && make seed            # DynamoDB Local + tables + hospitals/personas
make api                        # sam build + sam local start-api (needs Docker)
```

Then, with the API running, run the web app against it (`make web`, with mocks turned off, see `web/src/mocks/README.md`). Walk the flows the change touches. For C1, walk the checklist in `docs/07-layers-and-dependencies.md` § "C1 done when": household → risk → help → SOS → hospital acknowledges.

Report what passed and what you could not run (for example, no Docker). `make down` stops the local stack.
