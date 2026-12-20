# Deploy to AWS (ap-south-1, Mumbai; D-51)

Verified locally on 20 Dec: `sam build` (arm64), every function imports in the Lambda image, `scripts/smoke.sh` passes.
Sign-in on AWS uses the one-click demo accounts (D-49).

## Through GitHub (recommended)

`.github/workflows/deploy.yml` builds, tests and deploys the backend and the website on every push to `main` or to
`deploy`. It signs in to AWS with GitHub OIDC; there are no AWS keys in GitHub. On the first deploy it also seeds
the data and runs the first ingest and forecast.

1. Once, with admin credentials for the account (`aws sts get-caller-identity` works) and Bedrock model access
   enabled (step 0.2): `./scripts/aws_bootstrap.sh`.
2. Ship: `git push origin <branch>:deploy` (work not merged yet) or merge to `main`. The run summary lists the
   website and API URLs.

The deploy role `aarohan-github-deploy` can be assumed only by this repo's `main` and `deploy` branches. It has
PowerUserAccess plus IAM on the stack's own `aarohan-demo-*` roles, and it can only create roles that carry the
`aarohan-boundary` permissions boundary (no IAM, Organizations or account actions), so a push cannot mint an admin role.

## By hand

## 0. Once per machine (about 15 min)

1. AWS credentials for the hackathon account: `aws configure` (region `ap-south-1`), then `aws sts get-caller-identity` must print the account.
2. Bedrock: console → Bedrock → Model access → enable **Anthropic Claude Haiku 4.5** (ap-south-1; used through the `in.` India inference profile). Without it Saathi and advice fall back to templates; nothing breaks.
3. SAM CLI. If Homebrew's `sam` fails to start: `python3.13 -m venv ~/.sam-venv && ~/.sam-venv/bin/pip install aws-sam-cli` and add `SAM=~/.sam-venv/bin/sam` to every make command below.
4. Docker Desktop running (the build compiles arm64 wheels in a container).

## 1. Backend (about 10 min)

```bash
export DEV_JWT_SECRET=$(openssl rand -hex 32)   # keep it for redeploys; changing it signs everyone out
make deploy ENV=demo DEV_JWT_SECRET=$DEV_JWT_SECRET
API=$(aws cloudformation describe-stacks --stack-name aarohan-demo --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text)
```

## 2. Data (about 5 min)

```bash
SARDI_PROFILE=aws SARDI_TABLE_PREFIX=aarohan-demo- .venv/bin/python scripts/seed.py
aws lambda invoke --function-name $(aws cloudformation describe-stack-resource --stack-name aarohan-demo --logical-resource-id IngestFunction --query StackResourceDetail.PhysicalResourceId --output text) /dev/stdout
aws lambda invoke --function-name $(aws cloudformation describe-stack-resource --stack-name aarohan-demo --logical-resource-id SurgeFunction --query StackResourceDetail.PhysicalResourceId --output text) /dev/stdout
./scripts/smoke.sh "$API"
```

After this, the hourly ingest and the 06:00 IST forecast run on their own schedules.

## 3. Website (about 10 min)

Amplify console → Create app → GitHub → `kunal-10-cloud/AAROHAN`, branch to deploy. It finds `amplify.yml` (monorepo, `web/`).

- Environment variable: `VITE_API_URL` = the `$API` value above.
- Rewrites and redirects: add a rule so React Router deep links work:
  source `</^[^.]+$|\.(?!(css|gif|ico|jpg|js|png|txt|svg|woff|woff2|ttf|map|json|webmanifest)$)([^.]+$)/>`, target `/index.html`, type `200 (Rewrite)`.

Then open the Amplify URL, sign in as Sunita, send an SOS, and acknowledge it as Kanpur hospital staff.

## Rollback

`aws cloudformation delete-stack --stack-name aarohan-demo` removes the backend. Tables are created by the stack, so their data goes too.
