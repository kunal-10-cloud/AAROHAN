# Phase 4 PRD · Sardi Saathi AI agent

| Field | Value |
| --- | --- |
| Priority | P0 (text and voice in and out, D-28), P1 (Guardrails) |
| Decisions applied | D-05, D-27, D-28, D-29, D-30 |
| Owner | Person A, with Person B for screens |
| Time box | 4 h |
| Depends on | Phase 0 contracts; `core` library; reads `Readings`, `Households`, `Hospitals` (fixtures until live) |
| Consumers | Phase 3 UI (`/saathi`), Phase 10 demo |

## Problem

Many users, especially older ones, won't read charts. They ask questions in their own words, often in Hindi or Hinglish, and sometimes in an emergency.

## Goal

A Hindi and English conversational agent that answers "what should we do?" from the household's own risk data, finds the right hospital, and puts emergencies first.

## Non-goals

- Diagnosis, prescriptions or dosing.
- Open-ended general chat unrelated to winter health.
- Phone (IVR) access in the MVP.

## User stories

| ID | As | I say | I get |
| --- | --- | --- | --- |
| P4-US1 | a worried daughter | "Papa ko seene mein dard hai" | "Call 112 now" first, then the nearest hospital with ICU beds |
| P4-US2 | a parent | "Kya aaj bacche school bhej sakte hain?" | An answer based on today's AQI and my child's asthma |
| P4-US3 | an angithi household | "Raat ko angithi jalana safe hai?" | Tonight's CO risk and 3 ventilation steps |
| P4-US4 | an elderly user | (speaking) a question in Hindi | A spoken Hindi reply and the same text on screen |
| P4-US5 | a user typing Hinglish | "bachhe ko saans lene mein dikkat hai" | A reply in Hinglish (Roman script), matching how I wrote |

## Functional requirements

| ID | Requirement |
| --- | --- |
| P4-FR1 | `POST /saathi/chat` accepts text, session id, household id, language and a voice flag |
| P4-FR2 | A keyword and pattern red-flag check runs before the model and forces the emergency reply and banner |
| P4-FR3 | The agent uses the tools `get_my_risk`, `find_hospital`, `tonight_advice` and `report_emergency` only |
| P4-FR4 | Replies answer in the user's language and script, in 80 words or fewer by default |
| P4-FR5 | Each reply returns the tools used, any hospital cards and an `emergency` flag |
| P4-FR6 | The last 10 turns are kept per session for 24 h |
| P4-FR7 | Voice out: every reply can be played aloud; Polly synthesises it and returns a presigned URL; auto-play when the question was spoken |
| P4-FR9 | Voice in: a hold-to-talk mic button uses the browser's speech recognition (`hi-IN` or `en-IN` from the user's language); the transcript is shown and editable before sending. Browsers without speech recognition hide the mic (Q-27) |
| P4-FR10 | The reply language follows the user's input: Devanagari in → Devanagari out; Roman Hindi in → Hinglish out; English in → English out |
| P4-FR11 | An emergency from Saathi creates the same SOS as the website (Phase 3): call buttons shown, family contacts and nearest hospital notified |
| P4-FR8 | Guardrails (P1): denied topics (dosing, diagnosis) and output PII filtering |

## Non-functional requirements

- Median reply under 8 s; hard limit under API Gateway's 30 s.
- At most 3 tool calls per turn.
- No personal data beyond nickname, age band and conditions is sent to the model.
- Every factual claim comes from a tool result.

## Success metrics

- 20 of 20 evaluation prompts pass (tools called, emergency flag, language).
- 100% of red-flag prompts produce the emergency reply even with the model disabled.

## Risks

| Risk | Mitigation |
| --- | --- |
| Model latency | Smaller model, short context, tool-call limit |
| Unsafe medical content | Pre-check, system prompt, Guardrails, eval set |
| Hinglish misunderstanding | Eval set includes Roman Hindi and mixed-language prompts |

## Open questions

- Q-27: Speech recognition isn't available in every browser (for example Firefox). Is hiding the mic there acceptable, or should we add server-side transcription (Amazon Transcribe, which supports Hindi)?

- Which Claude model on Bedrock balances speed and Hindi quality best? Decide from the eval set.
