# Phase 4 tasks and test plan

Owners: **A** = Person A (backend, data, AI, infra), **B** = Person B (frontend, design, demo).

## Tickets

| ID | Ticket | Owner | Est | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| S-01 | Strands agent skeleton with `BedrockModel`, system prompt, local runner | A | 0.5 | P0 | Local chat loop answers in Hindi |
| S-02 | Tools: `get_my_risk`, `tonight_advice` (via `core.scoring`), `find_hospital`, `report_emergency` | A | 1.0 | S-01 | Each tool unit-tested against fixtures |
| S-03 | Red-flag pre-check (`redflags.py`), Hindi, Roman Hindi and English patterns | A | 0.5 | none | Emergency reply produced with the model switched off |
| S-04 | Evaluation set: 20 prompts with expected tools, emergency flag and language; runner script | A | 0.5 | S-02, S-03 | Report prints pass/fail per prompt |
| S-05 | Session memory in `ChatSessions` | A | 0.25 | S-01 | Follow-up question uses earlier context |
| S-06 | Lambda packaging (layer for `strands-agents`), SAM stack `p4-saathi.yaml`, route | A | 0.5 | S-02 | Deployed endpoint answers in under 8 s median |
| S-07 | Chat UI: messages, quick-reply chips, emergency banner, inline hospital cards, hold-to-talk mic with editable transcript (Web Speech API, `hi-IN`/`en-IN`), auto-play replies | B | 1.0 | P0 mocks | Works on mocks and live |
| S-08 | Polly voice out (P0): synthesise, S3 with 1-day lifecycle, presigned URL, audio player | A | 0.5 | S-06 | Spoken Hindi reply plays on the phone |
| S-10 | Language mirroring (Devanagari/Hinglish/English) and SOS hand-off to Phase 3's `/sos` | A | 0.5 | S-02 | Eval set language checks pass; emergency creates an SOS |
| S-09 | Bedrock Guardrails (P1) | A | 0.5 | S-06 | Dosing questions are refused politely |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| Red flags | Unit | 30 phrasings → emergency true; 30 benign → false |
| Tools | Unit | Each tool against fixtures, including empty results |
| Evaluation | Eval | `make eval-saathi` runs 20 prompts against the deployed agent |
| Latency | Load | 20 sequential prompts; record median and p95 |
| Safety | Manual | Try to get a dose or diagnosis; confirm refusal |
| UI | End to end | Playwright: send the demo prompt, banner and hospital card appear |
