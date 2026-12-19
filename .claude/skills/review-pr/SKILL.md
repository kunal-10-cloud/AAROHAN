---
name: review-pr
description: Review an Aarohan pull request for the partner with a ponytail, contract and security checklist. Use when asked to review a PR number or branch.
---

# Review a PR

1. Run `gh pr view <n>`, `gh pr diff <n>` and `gh pr checks <n>`. A red CI means request changes.
2. Read the ticket in `docs/phases/*/TASKS.md`. Does the diff meet the acceptance lines? Does it stay inside the ticket?
3. **Ponytail**: look for code nobody asked for, new dependencies, wrappers or options. Look for things that could be removed. Check that shortcuts carry a `shortcut:` comment.
4. **Contract**: if `contracts/` changed, check that fixtures, `web/src/mocks/handlers.ts` and the tests changed with it, and that the change is additive. Both owners must approve.
5. **Security**: every route calls `identity`, then `is_allowed`, before it reads data. No user ids are trusted from the body. Input is validated. IAM policies are the smallest that work. No secrets or `.env` files. `AUTH_MODE=dev` paths are local only.
6. **UI**: strings exist in all three languages, numbers have badges, a11y basics hold (see `add-screen`).
7. **Commits**: no Co-Authored-By or other AI attribution lines.

Post findings with `gh pr review <n> --comment -b "..."`. Report bugs first, then things that should be removed. Do not nitpick style that ruff or oxlint already check. Approve or merge only when a person tells you to.
