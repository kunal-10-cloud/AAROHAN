# Phase 3 PRD · Citizen website

| Field | Value |
| --- | --- |
| Priority | P0 |
| Owner | Person B (frontend); Person A for the households and reports APIs |
| Time box | 6 h |
| Depends on | Phase 0 contracts and mocks; Phase 7 sign-in (mocked with dev JWT until ready) |
| Consumers | Citizens; Phase 10 demo |
| Decisions applied | D-05, D-08, D-09, D-10, D-29, D-30, D-33, D-34, D-40 |

## 1. Problem

Elderly people, their caregivers and parents of young children in North India get winter warnings as raw AQI and temperature numbers. Nobody tells them what those numbers mean for a 68-year-old heart patient or a 6-year-old with asthma, where to go if things get worse, or how to raise an alarm.

## 2. Goal

A responsive website, designed for phones first, where a family signs in, sets up its household in under 2 minutes, and from then on sees each member's risk, what to do, where the nearest hospital with capacity is, and how to get help in one tap.

## 3. Non-goals

- Installable app features: install prompt, offline mode, app-store builds (D-40).
- Anonymous use (D-08).
- SMS or WhatsApp (D-26).
- Languages beyond Hindi, English and Hinglish (D-05).

## 4. Users

| Persona | Profile | Goal on the site |
| --- | --- | --- |
| Sunita (caregiver) | 38, Kanpur, manages the household from her phone | Know when her father is at risk and what to do |
| Ramesh (elderly) | 68, cardiac and hypertension; linked his own account | See his own day in large Hindi text; use voice with Saathi |
| Arjun (parent) | 34, Delhi, son Riya 6 with asthma | Decide on school and outdoor play; check symptoms |
| Gupta family | Lucknow, angithi at night | Get CO warnings at night |

## 5. User stories

| ID | As | I want | So that |
| --- | --- | --- | --- |
| P3-US1 | a new visitor | to sign up with Google in one tap, or with email | I start quickly |
| P3-US2 | a new user | to choose Hindi, English or Hinglish first | I understand everything |
| P3-US3 | a caregiver | to create a household and add my father and child | I see risk for each of them |
| P3-US4 | an elderly member | to accept an invite and see my own profile | I check my day myself |
| P3-US5 | a caregiver | to see today's risk and top actions for every member on one screen | I can plan the day |
| P3-US6 | a parent | to see the next 72 hours for my child and the best time to go out | I don't keep her in all day without reason |
| P3-US7 | anyone | to find the nearest hospital with ICU, paediatric or oxygen capacity | I go to the right place first |
| P3-US8 | anyone in trouble | an SOS button that lets me call 112/108, alerts my family and tells the nearest hospital | help comes faster |
| P3-US9 | a user | to manage notifications and my data | I stay in control |

## 6. Functional requirements

### 6.1 Sign-up and sign-in (UI here; auth service in Phase 7)

| ID | Requirement |
| --- | --- |
| P3-FR1 | Landing page explains Aarohan in one screen with "Continue with Google" and "Sign up with email" buttons, in the browser's language (Hindi if `hi`, else English) with a language switch |
| P3-FR2 | Email sign-up asks for name, email, password (min 8 characters, one number), confirms with a 6-digit code sent by email |
| P3-FR3 | After first sign-in, the user picks a role path: "For my family" (citizen) or "I work in health" (staff, admin, officer or authority, handled in Phase 7) |
| P3-FR4 | Language preference (`hi`, `en`, `hinglish`) is saved on the profile and applies to every screen, advice and Saathi reply |

### 6.2 Household

| ID | Requirement |
| --- | --- |
| P3-FR5 | A citizen either creates a household (choosing its district by location or from a list) or joins one with an invite link/code |
| P3-FR6 | Household owner adds up to 8 members. Each member has: nickname (required, 1–20 characters), relation (self, parent, spouse, child, grandparent, other), age band (`0-4`, `5-17`, `18-59`, `60-74`, `75+`), conditions (asthma, COPD, heart condition, high BP, diabetes, none), pregnant (only for 18–59) |
| P3-FR7 | Household settings: home heating (angithi/coal, gas geyser, electric heater, none), district, family contacts for SOS (see Q-10) |
| P3-FR8 | Owner invites a member by email to link an account to their profile. The invite expires in 7 days. A linked member can edit their own profile but not others' |
| P3-FR9 | Owner can remove a member or transfer ownership. Removing a linked member unlinks their account but doesn't delete it |

### 6.3 Today (home)

| ID | Requirement |
| --- | --- |
| P3-FR10 | One-line household summary, for example "2 of 4 at high risk today" |
| P3-FR11 | One card per member: level shown as colour, word and icon; score 0–100; top hazard; up to 3 actions; a "Why?" disclosure with reasons |
| P3-FR12 | A "Tonight" strip appears for combustion-heated homes on high CO nights (content from Phase 8a) |
| P3-FR13 | An always-visible SOS button (bottom right on phones, top bar on desktop) |
| P3-FR14 | Data freshness note ("Updated 06:05") and pull-to-refresh / refresh button |

### 6.4 Member detail

| ID | Requirement |
| --- | --- |
| P3-FR15 | 72-hour strip of hourly cells coloured by level; today, tomorrow and the day after labelled |
| P3-FR16 | Peak hour marked; best daylight window for going out highlighted |
| P3-FR17 | Tapping an hour shows the five hazards as bars with plain-language labels |
| P3-FR18 | Link to "How we score" |

### 6.5 Find help

| ID | Requirement |
| --- | --- |
| P3-FR19 | Map and list of the nearest 5 hospitals, filterable by need: any, ICU, paediatric, oxygen |
| P3-FR20 | Each hospital shows distance, free beds by need, oxygen status, last update time, "Demo data" badge if seeded and not updated since |
| P3-FR21 | Buttons: call the hospital, get directions (opens Google Maps with the coordinates), and a hill-road warning when relevant (Phase 8e) |
| P3-FR22 | Link to the child symptom checker (Phase 8c) |

### 6.6 SOS (D-30)

| ID | Requirement |
| --- | --- |
| P3-FR23 | SOS opens a full-screen sheet: big "Call 112" and "Call 108 (ambulance)" buttons (`tel:` links), and "Alert my family and nearest hospital" |
| P3-FR24 | The alert asks which member, and one tap for the type: chest pain/breathing, unconscious/fall, child very unwell, cold exposure, suspected CO, other |
| P3-FR25 | Sending creates an SOS with the member, type and location (blurred to about 1 km unless the user allows exact location for the hospital) and notifies family contacts and the nearest hospital's staff (Phase 11) |
| P3-FR26 | The status screen shows sent → acknowledged by hospital (with the hospital name and time) |
| P3-FR27 | Rate limit: 3 SOS per household per hour; a confirm step prevents accidental sends |

### 6.7 Settings and notifications

| ID | Requirement |
| --- | --- |
| P3-FR28 | Edit profile, language, household, members, contacts |
| P3-FR29 | Notification centre listing in-app notifications, newest first, with unread count |
| P3-FR30 | Per-category push and email toggles (danger alerts, CO night, daily digest); SOS can't be turned off |
| P3-FR31 | "How we score" page from `GET /meta/scoring` |
| P3-FR32 | Delete my account (and household if owner, with confirmation and a warning to linked members) |

## 7. Screens and states

| Screen | Route | Empty state | Error state |
| --- | --- | --- | --- |
| Landing | `/` (signed out) | n/a | n/a |
| Sign in / up | `/auth` | n/a | Wrong code, expired code, Google cancelled |
| Choose path | `/welcome` | n/a | n/a |
| Household setup | `/household/new` | "Add the first member" | Validation messages inline |
| Join household | `/household/join/:code` | n/a | Invalid or expired invite |
| Today | `/home` | "Add members to see risk" | "Couldn't load risk. Retry" with the last-loaded time |
| Member detail | `/member/:id` | n/a | Same as Today |
| Find help | `/help` | "No hospitals with this capacity within 50 km" | Map load failure falls back to the list |
| SOS | `/sos` (sheet) | n/a | "Couldn't send. Call 112 now" always visible |
| Notifications | `/notifications` | "Nothing yet" | Retry |
| Settings | `/settings/*` | n/a | Inline |

Every screen has a loading skeleton, never a blank page.

## 8. Design requirements (D-34, D-40)

- **Tone:** warm, friendly, civic. Soft winter palette (warm off-white background, deep blue text, saffron accent). Final colour tokens to be agreed (Q-14).
- **Risk colours:** safe green, caution yellow, high orange, danger red, always with a word and icon.
- **Type:** base 18 px on phones for citizen screens; Hindi set in a Devanagari font (Noto Sans Devanagari); line height 1.5.
- **Layout:** designed at 360 px first; breakpoints at 640 px (large phone), 768 px (tablet), 1024 px (desktop, two-column). Bottom navigation on phones, top navigation on desktop.
- **Touch:** targets at least 48 px; SOS at least 64 px.
- **Accessibility:** WCAG 2.1 AA contrast, visible focus, labelled controls, screen-reader text for each risk card, respects reduced motion.

## 9. Non-functional requirements

- First meaningful paint under 3 s on a mid-range Android phone over 4G; JavaScript bundle under 250 KB gzipped excluding the map, which is lazy-loaded.
- Lighthouse mobile: performance 80+, accessibility 95+.
- Supported browsers: latest Chrome on Android, Safari on iOS 16.4+, desktop Chrome, Edge and Firefox.
- Health conditions are sent only to the risk engine and never shown to staff or authorities.

## 10. Success metrics

- A first-time user signs in, sets up a 3-member household and sees risk in under 2 minutes (tested with 3 people outside the team).
- No untranslated strings in Hindi or Hinglish.
- SOS from home screen to "sent" in 3 taps or fewer.

## 11. Dependencies

| Needs | From | Until then |
| --- | --- | --- |
| Sign-in, roles, invites | Phase 7 | Dev JWT and role picker |
| Risk timelines | Phase 2 | Fixtures |
| Nearest hospitals, SOS delivery to hospitals | Phase 11 | Fixtures |
| Saathi screen | Phase 4 | Hidden by flag |
| Tonight strip, triage, hill warnings | Phase 8 | Hidden by flag |

## 12. Open questions

| # | Question |
| --- | --- |
| Q-10 | How many family contacts per household for SOS, and must they have Aarohan accounts (push needs an account; email doesn't)? |
| Q-14 | Exact brand colours and logo for Aarohan? |
| Q-15 | Should the SOS share exact location with the hospital by default, or ask each time? |
| Q-16 | Is 8 members per household the right limit? |
