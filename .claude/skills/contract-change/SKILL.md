---
name: contract-change
description: Add or change an endpoint or schema in contracts/openapi.yaml together with its fixture, MSW mock and contract test. Use whenever an API shape changes or a new endpoint is needed.
---

# Contract change

Read the protocol in `docs/engineering/workflow.md` § Contract changes. Both owners must approve.

1. Edit `contracts/openapi.yaml`. Give each new operation an `operationId` and add `security`, following the operations already there. **Additive only.** Ask a person before you rename or remove anything.
2. Add or update `contracts/fixtures/<operationId>.json` with a realistic 2xx body. Use district ids from `contracts/districts.json`.
3. Import the fixture in `web/src/mocks/handlers.ts` and add a handler at the end of the owner's block.
4. Run `make test`. `services/core/tests/test_contract.py` checks every fixture against its schema, and `test_handlers_contract.py` checks the handlers.
5. If possible, open this as its own small PR titled `contract: <operationId>` so the partner can build against it right away.
