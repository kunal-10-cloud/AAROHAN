#!/usr/bin/env bash
# Verify gate: same checks as CI, fastest first.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
.venv/bin/ruff check services scripts
(cd services/core && ../../.venv/bin/python -m pytest -q)
(cd web && node --test scripts/*.test.ts >/dev/null && npx oxlint >/dev/null && npm run build --silent >/dev/null)
echo "verify: ok"
