# Principles taken from AI Hero skills

Sources (read 19 Dec 2026):
- https://www.aihero.dev/skills
- https://github.com/mattpocock/skills (Matt Pocock, MIT). See for example `skills/engineering/tdd/SKILL.md`
- https://www.aihero.dev/how-to-make-codebases-ai-agents-love

Our skills in `.claude/skills/` are written for this repo. No text was copied from these sources.

## What we adopt

| Principle | How it shows up here |
| --- | --- |
| One folder per skill, `SKILL.md` with only `name` and `description`. The description says *when* to use the skill. | Every skill in `.claude/skills/`. |
| Small skills that call each other by name instead of repeating each other. | `implement-ticket` calls `add-endpoint`, `add-screen`, `contract-change` and `review-pr`. |
| Skills point to docs. They do not copy them. | Skills link to `docs/DECISIONS.md`, phase `TASKS.md` and `contracts/openapi.yaml`. |
| One shared glossary and decision log that agents read first. | `docs/DECISIONS.md` (D-01..D-48) plays this part. Skills read it before they act. |
| Vertical slices: one ticket goes through contract, core logic, handler, UI and test, end to end. | `implement-ticket`. This is also why work is split by feature. |
| A human stays in the loop at the seams: interfaces are agreed before code. | `contract-change` needs both owners. The partner reviews every PR. |
| Review is its own step with its own checklist. | `review-pr`. |

## What we reject (for a 2-person, 30-hour build)

- **Grilling and spec loops before every task** (`/grill-me`, `/to-spec`, `/to-tickets`). Our specs and tickets already exist in `docs/phases/*/`. Another planning round would cost hours we do not have.
- **Strict red-green-refactor TDD for every change.** We use the ponytail rule instead: new non-trivial logic gets one small test.
- **Issue-tracker triage skills and setup wizards.** Ticket ids in `TASKS.md` plus PRs are enough.
- **Fan-out review with parallel subagents.** One reviewer agent plus the partner is enough at this size.
- **Installing their skill pack as a dependency.** Our skills stay in this repo, so anyone can edit them.
