# 05 · Local development and tool portability

Aarohan runs in three **profiles** from the same code. Switching between them is one environment variable (`SARDI_PROFILE`), never a code change.

| Profile | Where it runs | AWS account | Use |
| --- | --- | --- | --- |
| `local` | Laptop, fully offline-capable, AWS open-source tools only | Not needed | Daily development, tests, CI, a fallback demo |
| `hybrid` | Laptop for compute, real Bedrock and Polly | Needed for AI only | Testing Hindi quality and agent behaviour |
| `aws` | Fully deployed on AWS | Needed | The demo stack and judges' URLs |

The hackathon rules accept both: projects built locally with AWS open-source tools and projects deployed on AWS "are scored with the same care", as long as the video shows the AWS part. Supporting both is our insurance: if the cloud stack breaks on the day, the local profile still demos.

## AWS open-source tools from the hackathon page, and how we use them

The page lists 10 tools under "Runs locally, no AWS account needed".

| Tool | Use in Aarohan | Phase | Verdict |
| --- | --- | --- | --- |
| **Strands Agents** | The Saathi agent. `BedrockModel` in `aws`/`hybrid`, `OllamaModel` (local model through Ollama) in `local`. The same agent code and tools in both | 4 | **Core** |
| **SAM CLI** | Infrastructure as code; `sam local start-api` and `sam local invoke` run our real Lambdas in containers on the laptop | 0, all | **Core** |
| **LocalStack** | Local S3, SNS, SSM, KMS, EventBridge and Secrets Manager. Needs a free account and `LOCALSTACK_AUTH_TOKEN` since March 2026; the free Hobby plan is non-commercial, which fits a student hackathon | 0, 1, 5, 7 | **Core** for `local` |
| **Cedar** | Authorisation policies (who can update hospital capacity, see hotspots, submit deaths), evaluated with `cedarpy`. The same policy files can later run on Amazon Verified Permissions | 7 | **Core** (replaces hand-written role checks) |
| **OpenSearch** | Optional search adapter: geo-distance search for nearest hospitals and shelters, and full-text search over the advice library for Saathi | 5, 8 | **Optional** adapter; DynamoDB geohash is the default |
| **PartyRock** | No-code Bedrock playground to prototype and compare the advice and Saathi prompts in Hindi before coding them | 2, 4 | **Design-time only**; show prompt screenshots in the writeup |
| **Firecracker** | The micro-VM technology under AWS Lambda; we benefit from it in `aws` but don't run it ourselves | n/a | Mention only |
| **Corretto** | Amazon's Java distribution; our backend is Python | n/a | Not used |
| **EKS Anywhere** | Kubernetes on your own hardware; we have no Kubernetes | n/a | Not used |

Not on the list but also free and from AWS: **DynamoDB Local** (the official local DynamoDB) and **AWS Lambda Powertools** (open source). We use both.

## Architecture rule: ports and adapters

Business logic never imports `boto3`, `ollama` or any vendor SDK directly. It talks to a **port** (a small Python `Protocol`). Each port has adapters, and a single factory picks the adapter from configuration.

```
services/core/aarohan_core/
  ports/          table.py  blob.py  llm.py  notifier.py  secrets.py  authz.py  geo.py  clock.py  speech.py
  adapters/
    table/        dynamodb.py (AWS + DynamoDB Local + LocalStack)   memory.py
    blob/         s3.py (AWS + LocalStack)                          filesystem.py
    llm/          bedrock.py   ollama.py   static_templates.py
    notifier/     sns.py (AWS + LocalStack)   console.py
    secrets/      ssm.py (AWS + LocalStack)   env.py
    authz/        cedar_local.py   verified_permissions.py (later)
    geo/          geohash_table.py   opensearch.py
    speech/       polly.py   none.py
  config.py       reads SARDI_PROFILE + overrides, returns a Settings object
  factory.py      get_table("Readings"), get_llm(), get_notifier() ...
```

### Ports

| Port | Methods | `aws` | `local` | Tests |
| --- | --- | --- | --- | --- |
| `TablePort` | `get`, `put`, `batch_put`, `query`, `delete` | DynamoDB | DynamoDB Local | in-memory |
| `BlobPort` | `get_bytes`, `put_bytes`, `list`, `presign` | S3 | LocalStack S3 or filesystem | filesystem (tmp) |
| `LLMPort` | `complete(system, messages)`, `strands_model()` | Bedrock | Ollama | static templates |
| `NotifierPort` | `sms(to, text)`, `email(to, subject, text)`, `publish(topic, msg)` | SNS | LocalStack SNS or console | console (captured) |
| `SecretsPort` | `get(name)` | SSM / Secrets Manager | LocalStack SSM or `.env` | env |
| `AuthzPort` | `is_allowed(principal, action, resource)` | Cedar (same policies) | Cedar | Cedar |
| `IdentityPort` | `verify(token) → principal` | Cognito JWT | local dev JWT issuer (signed with a dev key) | fixed principals |
| `GeoPort` | `nearest(kind, lat, lon, need, k)` | DynamoDB geohash | same, or OpenSearch | in-memory |
| `SpeechPort` | `synthesize(text, lang) → url` | Polly | none (browser speech) | none |
| `ClockPort` | `now()` | system clock | system or frozen | frozen |

Scheduling is not a port: EventBridge calls the handlers in `aws`, and `make tick` (or a small APScheduler process) calls the same handlers in `local`.

### Configuration

`config/profiles/local.env`, `hybrid.env` and `aws.env` set defaults. Any single port can be overridden:

```
SARDI_PROFILE=local
SARDI_TABLE_BACKEND=dynamodb          # dynamodb | memory
SARDI_DYNAMODB_ENDPOINT=http://localhost:8000
SARDI_BLOB_BACKEND=s3                 # s3 | filesystem
SARDI_S3_ENDPOINT=http://localhost:4566
SARDI_LLM_BACKEND=ollama              # bedrock | ollama | templates
SARDI_LLM_MODEL=llama3.1
SARDI_NOTIFIER_BACKEND=console        # sns | console
SARDI_GEO_BACKEND=geohash             # geohash | opensearch
SARDI_SPEECH_BACKEND=none             # polly | none
SARDI_AUTH_MODE=dev-jwt               # cognito | dev-jwt
```

Adapters that talk to AWS take an optional endpoint URL. With LocalStack or DynamoDB Local the endpoint is set; on AWS it's empty. That's the only difference.

### Frontend

The web app reads `VITE_API_BASE_URL`, `VITE_USE_MOCKS`, `VITE_AUTH_MODE` (`cognito` or `dev`) and `VITE_MAP_STYLE` (Amazon Location style URL, or an open OpenStreetMap-based style for `local`). Maps use MapLibre in both cases, so only the style URL changes.

## Local stack

`make up` starts the local services with Docker Desktop from `infra/local/compose.yaml`:

| Container | Port | Replaces |
| --- | --- | --- |
| `amazon/dynamodb-local` | 8000 | DynamoDB |
| `localstack/localstack` (needs auth token) | 4566 | S3, SNS, SSM, KMS, EventBridge, Secrets Manager |
| `opensearchproject/opensearch` (optional profile) | 9200 | Geo search adapter |
| Ollama (runs natively on the laptop) | 11434 | Bedrock |

Then `make seed` creates tables and buckets from the same definitions SAM uses, and `make api` runs `sam local start-api` against them. `make web` starts Vite pointing at the local API.

If LocalStack isn't available (no token, no network), set `SARDI_BLOB_BACKEND=filesystem`, `SARDI_NOTIFIER_BACKEND=console` and `SARDI_SECRETS_BACKEND=env`. Everything still runs.

## Rules that keep switching painless

1. **No vendor SDK outside `adapters/`.** CI fails if `boto3`, `ollama` or `opensearchpy` is imported elsewhere (a ruff banned-import rule).
2. **Every port has an in-memory or no-op adapter**, so unit tests never need a network.
3. **Contract tests per port:** the same test suite runs against every adapter of that port (`pytest -m "port_table"` with each backend), so a new adapter must pass identical behaviour checks.
4. **One source of truth for resources:** table and bucket definitions live in `infra/resources.yaml`. SAM reads them for AWS; `make seed` reads them for local.
5. **Model-agnostic prompts:** prompts live in `services/*/prompts/*.md` and avoid features only one model has. The Saathi eval set runs against Bedrock and Ollama and reports both.
6. **Feature parity table** in CI output: which features are degraded in `local` (Polly voice, real email and push delivery, Amazon Location tiles).

## What degrades in `local`

| Feature | `aws` | `local` |
| --- | --- | --- |
| Advice text and Saathi quality | Claude on Bedrock, good Hindi | Smaller open model, weaker Hindi; templates as backstop |
| Voice replies | Polly | Browser speech synthesis |
| Email | Amazon SES | Printed to console and shown on a `/dev/inbox` page |
| Browser push | Web Push (VAPID) | Web Push with dev VAPID keys |
| Sign-in | Cognito (Google + email) | Dev JWT with a role picker |
| Maps | Amazon Location | OpenStreetMap-based tiles |

## Sources

- Hackathon tools list and judging rules: https://www.wemakedevs.org/aws/winter, https://www.wemakedevs.org/aws/rules
- LocalStack account requirement from March 2026 (secondary sources; confirm on localstack.cloud before relying on details): https://github.com/awspring/spring-cloud-aws/issues/1586, https://agentdeals.dev/vendor/localstack
- Strands model providers (Bedrock, Ollama, LiteLLM): https://strandsagents.com/docs/user-guide/concepts/model-providers/, https://strandsagents.com/docs/user-guide/concepts/model-providers/ollama/
