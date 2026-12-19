# Phase 3 tech spec · Citizen website

## Frontend structure (`web/src/citizen/`)

```
citizen/
  routes/        Landing, Welcome, HouseholdNew, HouseholdJoin, Home, MemberDetail, Help, Sos, Notifications, Settings/*
  components/    RiskCard, LevelBadge, ActionList, WhyDisclosure, TimelineStrip, HazardBars, MemberForm,
                 ChipGroup, HospitalMap (lazy), HospitalListItem, SosSheet, SosStatus, ContactList,
                 NotificationItem, EmptyState, ErrorState, Skeleton
  hooks/         useHousehold, useRisk, useNearestHospitals, useSos, useNotifications
  i18n/          hi.json, en.json, hinglish.json
```

Shared pieces (`web/src/shared/`): API client generated from `openapi.yaml`, auth context (Phase 7), design tokens, layout with bottom nav (phones) and top nav (≥ 1024 px), map wrapper (MapLibre with Amazon Location style in `aws`, OpenStreetMap style in `local`).

## State

- Server state: TanStack Query. Keys: `['household']`, `['risk', householdId]`, `['hospitals', lat, lon, need]`, `['sos', sosId]`, `['notifications']`.
- Risk refetches every 15 minutes while the tab is visible.
- SOS status polls every 5 seconds until acknowledged (Phase 7 may replace polling with push).
- Auth: Cognito tokens via Amplify Auth (Phase 7); in `local`, dev JWT.

## APIs owned by this phase (`services/households/`)

| Method | Path | Body / query | Response | Rules |
| --- | --- | --- | --- | --- |
| POST | `/households` | `{districtId, heating, name?}` | `Household` | Caller becomes owner; one household per owner |
| GET | `/households/me` | none | `Household` with members and contacts | Caller must be owner or linked member |
| PATCH | `/households/{id}` | heating, districtId, name | `Household` | Owner only |
| POST | `/households/{id}/members` | `MemberInput` | `Member` | Owner only; max 8 |
| PATCH | `/households/{id}/members/{memberId}` | `MemberInput` | `Member` | Owner, or the linked member for their own profile |
| DELETE | `/households/{id}/members/{memberId}` | none | 204 | Owner only |
| POST | `/households/{id}/invites` | `{memberId, email}` | `Invite` (code, expiresAt) | Owner only; sends email (Phase 7) |
| POST | `/households/join` | `{code}` | `Household` | Code valid and unexpired; links caller to the member |
| PUT | `/households/{id}/contacts` | `Contact[]` | `Contact[]` | Owner only |
| POST | `/sos` | `{memberId, type, lat, lon, preciseLocation}` | `Sos` | Rate limit 3/household/hour; fans out via Phase 7 notifications and Phase 11 inbox |
| GET | `/sos/{id}` | none | `Sos` with status history | Household members only |
| DELETE | `/me` | none | 204 | Deletes user; if owner, deletes household after warning |

`MemberInput`: `{nickname, relation, ageBand, conditions[], pregnant}`. Validation in Pydantic models generated from `contracts/schemas/member.json`.

Consumed (owned elsewhere): `GET /households/{id}/risk` (Phase 2), `GET /hospitals/nearest` (Phase 11), `GET /meta/scoring` (Phase 2), `GET /notifications` and preferences (Phase 7).

## Data

Tables (definitions in `docs/02-data-model.md`): `Households`, `Invites`, `Sos`. SOS events are published to the `events` SNS topic as `sos.created`.

## Privacy

- Conditions are stored only on `Households` items; no other service reads them except Phase 2 through the core library.
- SOS location: stored as geohash6 unless `preciseLocation` is true, then lat/lon rounded to 4 decimals (about 11 m) and visible only to the receiving hospital.

## Responsive layout

| Width | Layout |
| --- | --- |
| < 640 px | Single column, bottom nav (Home, Help, Saathi, Alerts, Settings), floating SOS |
| 640–1023 px | Single column, wider cards in a 2-column grid |
| ≥ 1024 px | Top nav, member cards in a 3-column grid, map and list side by side on Help |
