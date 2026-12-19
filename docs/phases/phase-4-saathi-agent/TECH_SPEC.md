# Phase 4 · Sardi Saathi AI agent

**Goal:** a Hindi and English chat (and optional voice) agent that answers "what should we do?" from the user's own risk data and finds help. **Time box: 4 hours. Owner: AI.**

## User stories

- "Papa ko seene mein dard hai" ("Papa has chest pain"): get urgent guidance and the nearest hospital with ICU beds right away.
- "Kya aaj bacche school bhej sakte hain?" ("Can the children go to school today?"): get an answer grounded in today's AQI and the child's asthma.
- "Raat ko angithi jalana safe hai?" ("Is it safe to light the angithi tonight?"): get tonight's CO risk and ventilation steps.

## Design

- **Model swap:** the agent gets its model from `factory.get_llm().strands_model()`: `BedrockModel` in `aws`/`hybrid`, `OllamaModel` in `local`. Tools and prompts are identical. The eval set runs against both.
- **Framework:** Strands Agents (Python SDK) with `BedrockModel`. Use a Claude model on Bedrock: a smaller model for speed, a larger one if latency allows.
- **Runtime:** a Lambda behind `POST /saathi/chat` (900 s Lambda timeout, but API Gateway caps the call at 30 s, so keep the agent to 3 tool calls at most).
- **Memory:** the last 10 turns from `ChatSessions`.
- **Voice (P1):** the reply goes through Amazon Polly (Hindi neural voice), saved to S3 `audio/` and returned as a presigned URL. Voice input uses the browser's Web Speech API (no AWS service needed).

## Tools

| Tool | Input | Does |
| --- | --- | --- |
| `get_my_risk` | householdId, memberNickname? | Calls `core.scoring` for the member's next 24 h and returns level, peak and actions |
| `find_hospital` | lat/lon or districtId, need (`icu`, `paeds`, `o2`, `any`) | Nearest 3 hospitals with capacity, from `Hospitals` |
| `tonight_advice` | householdId | CO, cold and fog outlook from 20:00 to 06:00 |
| `report_emergency` | type, householdId, note | Writes a `Reports` row; for an SOS it creates the same SOS as the website (Phase 3), which alerts family contacts and the nearest hospital |

## Safety rules (system prompt)

- **Red-flag symptoms** come first: chest pain, difficulty breathing, one-sided weakness or a drooping face, confusion, blue lips, a seizure, or a child who is unusually drowsy. The first line of the reply is always "Call 112 / 108 now", then the nearest hospital.
- **No diagnosis, no drug doses.** Point to a doctor for anything beyond general guidance.
- **Ground every claim** in tool output. If a tool fails, say so plainly.
- **Answer in the user's language and script** (Devanagari or Roman Hindi).
- **Keep it short:** at most 80 words unless the user asks for more.

## Guardrails

- Amazon Bedrock Guardrails (P1): a denied-topics list (medication dosing, diagnosis) plus a PII filter on output.
- Red-flag symptoms are also detected with a keyword list **before** the model runs, so the emergency reply never depends on the model.

## API

`POST /saathi/chat`

```json
{ "sessionId": "s_1", "householdId": "h_123", "text": "Papa ko seene mein dard hai", "lang": "hi", "voice": false }
```

Returns `{ "reply": "...", "toolsUsed": ["find_hospital"], "hospitals": [...], "audioUrl": null, "emergency": true }`.

## UI

A chat screen with quick-reply chips ("Is it safe outside?", "Nearest hospital", "Tonight's angithi risk"), a mic button, a red emergency banner when `emergency` is true, and hospital cards inline.

## Tasks

- [ ] Strands agent with the 4 tools, run locally against fixtures.
- [ ] Red-flag pre-check and an evaluation set: 20 prompts in Hindi and English, with expected tool calls and emergency flags.
- [ ] Lambda packaging (a layer for `strands-agents` and `boto3`) and the API route.
- [ ] Chat UI.
- [ ] Polly voice (P1).
- [ ] Bedrock Guardrails (P1).

## Done when

- All 20 evaluation prompts pass, and all red-flag prompts produce the emergency banner.
- The median reply is under 8 s.
- The demo prompt "Papa ko seene mein dard hai" returns the emergency line and the Kanpur hospital card.
