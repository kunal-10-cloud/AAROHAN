# Workflow for two people and about 30 hours

Applies to both people and to every agent they run. These rules come from the user and are not optional:
- Make the **smallest complete change** in all code writing and all reviews.
- **No AI attribution** in commits or PRs: no `Co-Authored-By: Claude` and no "Generated with" lines.

## Branches

- One branch per ticket, made from the latest `main`: `feat/<ticket-id>-<slug>` (for example `feat/S-03-saathi-tools`, `feat/HO-07-transfers`).
- Use `fix/<slug>` for bugs and `docs/<slug>` for docs.
- Small related tickets may share one branch. Give the branch all the ids: `feat/H-01-H-02-forecast`.
- Rebase on `main` before you open the PR. Keep each branch short-lived: open the PR within about 3 hours.

## Pull requests

- Use `.github/pull_request_template.md`: ticket id, what changed, how you tested it, contract impact.
- **The partner reviews before merge.** CI (`.github/workflows/ci.yml`: ruff, pytest, web build) must be green.
- The reviewer answers within 30 minutes or says when they will. Read the whole diff yourself.
- Squash merge. The PR title is `<ticket-id>: <what>`.
- After the 17:00 IST freeze on 20 Dec, only fixes are allowed. Both people approve each one.

## Contract changes

`contracts/openapi.yaml` is the interface between the two people.

1. Any change to `openapi.yaml` or `contracts/schemas/` needs **both** owners to approve. CODEOWNERS enforces this.
2. In the **same PR**: update `contracts/fixtures/<operationId>.json`, update the MSW handler in `web/src/mocks/handlers.ts`, and make sure `services/core/tests/test_contract.py` passes.
3. Make additive changes only, such as new fields and new endpoints. To rename or remove something, both people must agree first in chat.
4. Merge contract-only PRs first, so the other person can build against the fixtures.

## Definition of done (for each ticket)

- [ ] The ticket's acceptance lines in `docs/phases/*/TASKS.md` are met.
- [ ] The contract, fixtures and mock are updated if the API changed.
- [ ] New logic has a test in `services/core/tests/`. `make lint test` passes and `cd web && npm run build` passes.
- [ ] The screen works with mocks **and** against `make api` (local) for touched flows.
- [ ] Any new UI strings exist in en, hi and hinglish. Every number on screen carries a data badge (D-42).
- [ ] The partner approved the PR and CI is green.

## Avoiding merge conflicts in shared files

| File | Rule |
| --- | --- |
| `infra/template.yaml` | Add new functions and tables **at the end of the owner's section**. Ananya's go under `# --- Ananya features ---` and Kunal's under `# --- Kunal features ---`. Kunal adds both marker comments in his first infra PR. Never reformat the file. |
| `web/src/App.tsx` | Add one route line per area, in alphabetical order. Put the screen itself in `web/src/<area>/index.tsx`, never in App. |
| `web/src/mocks/handlers.ts` | Add new handlers at the end of the owner's block (use marker comments as above). Import fixtures in one alphabetical list. |
| `services/core/aarohan_core/` | New logic goes in a **new module** per feature (`surge.py`, `transfers.py`, `saathi.py`). Edits to shared modules (`auth`, `authz`, `http`, `adapters/`) go in their own small PR. |

If you get a conflict anyway, rebase and keep both sides. Do not "clean up" the other person's lines.
