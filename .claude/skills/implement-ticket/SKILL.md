---
name: implement-ticket
description: Build one Aarohan ticket (e.g. S-03, HO-07, H-01) end to end on its own branch and open a PR. Use when asked to "do", "build" or "implement" a ticket id from docs/phases/*/TASKS.md.
---

# Implement a ticket

Apply the ponytail skill throughout. Do not add AI attribution lines to commits or PRs.

1. **Read.** Find the ticket: `grep -rn "<ID>" docs/phases/*/TASKS.md`. Read its acceptance lines, the phase `TECH_SPEC.md`, and any `docs/DECISIONS.md` entries it cites. Check `docs/engineering/ownership.md`. If the ticket belongs to the other person, stop and say so.
2. **Branch.** `git switch main && git pull && git switch -c feat/<ID>-<slug>`.
3. **Contract first.** If the ticket adds or changes an endpoint, run the `contract-change` skill first.
4. **Core logic.** Put pure functions in `services/core/aarohan_core/<feature>.py` (one module per feature) and tests in `services/core/tests/test_<feature>.py`.
5. **Handler.** Use the `add-endpoint` skill to make a thin Lambda in `services/<service>/app.py`.
6. **Screen.** Use the `add-screen` skill.
7. **Verify.** Run the `integrate-and-verify` skill.
8. **PR.** Commit with message `<ID>: <what>`, then `git push -u origin HEAD` and `gh pr create --fill`. Fill in `.github/pull_request_template.md` and request a review from the partner.

Stop and ask a person if: the ticket conflicts with DECISIONS, the contract needs a breaking change, or the work touches the other owner's folder.
