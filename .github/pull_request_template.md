## Ticket

<!-- e.g. S-03 (docs/phases/phase-4-saathi-agent/TASKS.md) -->

## What changed

## How I tested
- [ ] `make lint test`
- [ ] `cd web && npm run build`
- [ ] Ran it: mocks / `make api` local / AWS (delete as needed)

## Contract impact
- [ ] None
- [ ] `contracts/openapi.yaml` changed: fixtures, MSW handler and contract test updated in this PR; both owners asked to review

## Checklist
- [ ] Smallest complete change (ponytail). Skipped on purpose: ...
- [ ] Every touched endpoint checks auth with `identity` and `is_allowed`
- [ ] New UI strings in en/hi/hinglish; data badges on numbers (D-42)
- [ ] No AI attribution lines in commits or in this description
