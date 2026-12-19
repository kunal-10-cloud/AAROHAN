---
name: deploy-aws
description: Deploy the Aarohan SAM stack to AWS us-east-1 (dev or demo) and smoke-test it. Use when asked to deploy, ship to AWS, or check the deployed site.
---

# Deploy to AWS

1. Only deploy from an up-to-date `main` with CI green. Before 17:00 IST on 20 Dec use `ENV=dev`. After that, deploy only from the `demo-freeze` tag with `ENV=demo`.
2. Run `make deploy ENV=dev`. It runs `sam build --use-container`, then `sam deploy --stack-name aarohan-dev --region us-east-1`.
3. Read the outputs with `aws cloudformation describe-stacks --stack-name aarohan-<env> --query 'Stacks[0].Outputs'`.
4. Smoke test: sign in, then run the C1 checklist (`docs/07-layers-and-dependencies.md`) on the deployed URL. Check CloudWatch logs for 5xx.
5. Never deploy with `AUTH_MODE=dev`. Never commit secrets. Ask a person before any step that costs money beyond the budget (`docs/phases/phase-9-ops-security-cost/`).

If deploy fails, fix it on a `fix/` branch through a PR. Do not hot-edit resources in the console.
