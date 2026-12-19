# Phase 6 tasks and test plan

Owners: **A** = Person A (backend, data, AI, infra), **B** = Person B (frontend, design, demo).

## Tickets

| ID | Ticket | Owner | Est | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| T-01 | Verify `events.json` dates and links (shared with I-08) | A | 0.5 | I-08 | Every event's dates match its source |
| T-02 | `services/replay/build_replays.py`: load Parquet, run `core.scoring` and `core.uplifts` per day, compute lead times | A | 1.0 | Phase 1 history, `core` | One JSON per event in `replays/` |
| T-03 | Replay Lambda serving the precomputed files; `GET /replay/events`, `GET /replay` | A | 0.25 | T-02 | Responses validate; under 1 s |
| T-04 | SAM stack `p6-replay.yaml` | A | 0.15 | T-03 | Deployed |
| T-05 | `/authority/time-machine` screen: picker, slider with play/pause, map, news panel, lead-time badge, limitation note | B | 1.0 | P0 mocks | Plays an event from start to end |
| T-06 | Show `core` version in the UI and in each replay file | A | 0.1 | T-02 | Versions match the live engine |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| No look-ahead | Unit | Replay for day D never reads data after D+3 (risk) or D+6 (surge); assertion in the builder |
| Lead time | Unit | Synthetic event with a known first-alert day |
| Same engine | Unit | Hash of `core` version in replay equals the deployed version |
| Screen | End to end | Playwright: pick Delhi Nov 2024, press play, badge shows the lead time |
