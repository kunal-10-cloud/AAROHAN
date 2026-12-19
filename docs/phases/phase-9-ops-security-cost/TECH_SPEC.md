# Phase 9 · Ops, security and cost

**Goal:** show judges this is built like a real service: observable, secure and cheap. **Time box: 2 hours, spread across the day. Owner: Backend.**

## Observability (CloudWatch)

- **Structured logs** with JSON lines from AWS Lambda Powertools (Python): `logger`, `tracer` and `metrics`.
- **Custom metrics:**
  - `IngestDistrictsOk`
  - `RiskLatencyMs`
  - `BedrockCalls`
  - `AdviceCacheHitRate`
  - `SaathiEmergencyCount`
  - `CapacityAlerts`
- **Alarms:**
  - Ingest has fewer than 28 of 30 districts.
  - Lambda error rate is above 2% over 5 minutes.
  - API p95 is above 3 s.
- **Dashboard:** one CloudWatch dashboard named `Aarohan-Ops`. Show it for 5 seconds in the video.
- **Tracing:** AWS X-Ray on API Gateway and the Lambdas (P1).

## Security

- **IAM:** least privilege per function (SAM policy templates such as `DynamoDBReadPolicy`, scoped to named tables).
- **Encryption:** S3 blocks public access and uses SSE-S3. DynamoDB is encrypted at rest by default. Phone numbers use a customer-managed KMS key.
- **API:** throttling (burst 50, rate 20 per second per stage), CORS limited to the Amplify domain, and schema validation on every body.
- **Secrets:** the CPCB key goes in AWS Secrets Manager or an SSM SecureString, never in code.
- **Location Service:** the API key is restricted to the app's referrer domains.
- **Bedrock:** model access limited to the two model IDs used, with prompts that don't include personal data beyond nickname and conditions.
- **Data:** a delete-my-data endpoint removes the household, its subscriptions and its snapshots.

## Cost

- **Budget:** AWS Budgets alerts at $5 and $20.
- **Main cost drivers:** Bedrock tokens (controlled by `AdviceCache`), SES email volume, Polly characters, Location Service map tiles and searches.
- **Cost model:** after the demo, record actual usage from Cost Explorer and compute the cost per 1,000 active households per month for the writeup. Use real figures, not guesses.

## Tasks

- [ ] Add Powertools to every Lambda.
- [ ] Set up the metrics, alarms and dashboard.
- [ ] Review IAM policies.
- [ ] Add the KMS key for phone numbers.
- [ ] Set throttling and CORS.
- [ ] Create the budgets.
- [ ] Write the cost table.

## Done when

- The dashboard shows live metrics.
- An alarm fires when you deliberately break ingest.
- No Lambda has a `*` resource in its policy.
