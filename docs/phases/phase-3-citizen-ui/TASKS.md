# Phase 3 tasks and test plan

Owners: **A** = Person A (backend, data, AI, infra), **B** = Person B (frontend, design, demo).

## Tickets

| ID | Ticket | Owner | Est (h) | Dep | Acceptance |
| --- | --- | --- | --- | --- | --- |
| C-01 | Layout, responsive nav, design tokens, risk colours, i18n (hi, en, hinglish) | B | 0.75 | P0 | All routes render at 360, 768 and 1280 px; language switch changes every label |
| C-02 | Landing and auth screens wired to Phase 7 (dev JWT until ready) | B | 0.5 | C-01 | Google button and email sign-up flow on mocks |
| C-03 | Welcome path chooser | B | 0.25 | C-02 | "For my family" leads to household setup |
| C-04 | Household setup: district picker/geolocation, heating, `MemberForm` | B | 0.75 | C-01 | Validation per P3-FR6; saved household on mocks |
| C-05 | Invites: send, join by link, expired/invalid states | B | 0.5 | C-04 | Join flow links the member on mocks |
| C-06 | Home: summary line, `RiskCard`, actions, Why, refresh, Tonight slot | B | 0.75 | C-01 | Kanpur fixture shows 3 members correctly |
| C-07 | Member detail: `TimelineStrip`, `HazardBars`, peak and best window | B | 0.75 | C-06 | 72 cells; tap shows hazards |
| C-08 | Help: lazy map, list, need filter, call/directions | B | 0.75 | C-01 | 5 nearest from fixture; filter works |
| C-09 | SOS sheet, type picker, confirm, status screen | B | 0.75 | C-01 | 3 taps to send; status updates on mock acknowledgement |
| C-10 | Notifications list and Settings (profile, household, contacts, preferences, delete) | B | 0.75 | C-01 | All settings save on mocks |
| C-11 | Households, invites, contacts APIs and tables | A | 1.0 | P0, Phase 7 identity port | Endpoints match the table in TECH_SPEC; owner rules enforced |
| C-12 | SOS API, rate limit, `sos.created` event | A | 0.5 | C-11 | 4th SOS in an hour returns 429; event published |
| C-13 | Delete-me endpoint | A | 0.25 | C-11 | No items remain for the user |
| C-14 | Switch to live API; test on a real Android phone and an iPhone | B | 0.5 | all above | Full flow works with mocks off |

## Test plan

| Test | Type | How |
| --- | --- | --- |
| Components | Unit | Vitest + Testing Library: `RiskCard`, `TimelineStrip`, `MemberForm`, `SosSheet` |
| Translations | Unit | Script fails if any key is missing in `hi.json` or `hinglish.json` |
| Household rules | Unit (API) | Owner vs linked member permissions; 9th member rejected |
| Invite expiry | Unit (API) | Code older than 7 days rejected |
| SOS rate limit | Unit (API) | 4th call in an hour returns 429 |
| Sign-up to risk | End to end | Playwright: sign up → household → 3 members → home |
| SOS | End to end | Playwright: SOS → sent → acknowledged (mocked hospital) |
| Responsive | Visual | Playwright screenshots at 360, 768, 1280 px |
| Accessibility | Automated | axe on every route; Lighthouse mobile accessibility 95+ |
| Real devices | Manual | Android Chrome and iPhone Safari on 4G |
