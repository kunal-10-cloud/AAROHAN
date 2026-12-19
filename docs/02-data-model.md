# 02 · Data model

All DynamoDB tables use on-demand billing. Spatial data is keyed by `districtId`, a short code such as `UP-KNP` (Kanpur Nagar). The full list lives in `contracts/districts.json`:

```json
{ "districtId": "UP-KNP", "name": "Kanpur Nagar", "state": "UP", "lat": 26.4499, "lon": 80.3319, "terrain": "plains", "population": 4581268 }
```

`terrain` is `plains` or `hills`, and it selects the cold-wave thresholds.

## DynamoDB tables

| Table | PK | SK | Key attributes | Written by | TTL |
| --- | --- | --- | --- | --- | --- |
| `Readings` | `districtId` | `ts#<ISO hour>` | pm25, pm10, aqiIn (Indian AQI), tempC, minTempC, windKmh, windChillC, visibilityM, humidity, source, isForecast | Phase 1 | 30 days |
| `Households` | `householdId` | `meta`, `member#<memberId>`, `contact#<n>` | meta: ownerUserId, districtId, heating, name · member: nickname, relation, linkedUserId?, ageBand (`0-4`, `5-17`, `18-59`, `60-74`, `75+`), conditions[] (`asthma`, `copd`, `cardiac`, `hypertension`, `diabetes`, `pregnant`), heating (`angithi`, `gasGeyser`, `electric`, `none`), districtId, lang, nickname | Phase 3 | none |
| `RiskSnapshots` | `memberId` | `ts#<ISO hour>` | score (0–100), level, factors[], actions[] | Phase 2 | 7 days |
| `AdviceCache` | `adviceKey` (hash of factors + lang) | none | text, model, createdAt | Phase 2 | 3 days |
| `Forecasts` | `districtId` | `date#<YYYY-MM-DD>#<category>` | category (`resp`, `cardiac`, `paeds`), baseline, expected, low, high, drivers[], capacityRatio | Phase 5 | 14 days |
| `Reports` | `districtId` | `ts#<ISO>#<id>` | type (`sos`, `personAtRisk`, `symptom`, `coSuspected`, `death`, `capacityAlert`), geohash6, status (`open`, `acknowledged`, `closed`), note | Phases 3, 5, 7, 8 | 90 days |
| `Shelters` | `districtId` | `shelter#<id>` | name, lat, lon, capacity, occupied, updatedAt, isDemoData | Phase 8 | none |
| `Roads` | `districtId` | `road#<id>` | name, status (`open`, `restricted`, `closed`), note, updatedAt, isDemoData | Phase 8e | none |
| `ChatSessions` | `sessionId` | `turn#<n>` | role, text, toolCalls | Phase 4 | 1 day |

### Accounts, notifications (Phase 7)

| Table | PK | SK | Key attributes | TTL |
| --- | --- | --- | --- | --- |
| `Users` | `userId` (Cognito sub) | `profile` | email, name, role, scopeId, status, lang, householdId?, createdAt | none |
| `Applications` | `applicationId` | `v#<n>` | userId, role, scopeId, jobTitle, phone, note, proposedHospital?, status, decidedBy, reason, decidedAt | none |
| `AuditLog` | `entity#<type>#<id>` | `ts#<ISO>#<id>` | actorId, action, before, after, reason | 1 year |
| `Notifications` | `userId` | `ts#<ISO>#<id>` | type, title, body, link, read, idempotencyKey | 90 days |
| `Preferences` | `userId` | `prefs` | per-category `{push, email}` | none |
| `PushSubscriptions` | `userId` | `endpointHash` | endpoint, keys, userAgent, createdAt | none |

### Households (Phase 3)

| Table | PK | SK | Key attributes | TTL |
| --- | --- | --- | --- | --- |
| `Invites` | `code` | `invite` | householdId, memberId, email, expiresAt, acceptedBy | 7 days |
| `Sos` | `sosId` | `sos` | householdId, memberId, ageBand, type, geohash6, lat?, lon?, routedHospitalId, status (`sent`, `routed`, `acknowledged`, `escalated`, `closed`), history[], note | 90 days |

`Households` also holds `contact#<n>` items (name, email, userId?) for SOS family contacts.

### Hospital operations (Phase 11)

| Table | PK | SK | Key attributes | TTL |
| --- | --- | --- | --- | --- |
| `Hospitals` | `districtId` | `hospital#<id>` | name, type, address, lat, lon, geohash4, phone, emergencyPhone, departments[], bedTotals{category: n}, adminUserId, isDemoData | none |
| `HospitalSnapshot` | `hospitalId` | `latest` | beds{category:{occupied,free,reserved}}, icu{free,ventilatorsFree}, oxygen{status,cylindersFull,cylindersEmpty,concentrators}, ambulances{available,onTrip,out}, staffOnDuty{dept:{doctors,nurses}}, blood{group:units}, supplies{item:qty}, sectionUpdatedAt{}, sectionUpdatedBy{}, lastShiftUpdate | none |
| `HospitalUpdates` | `hospitalId` | `ts#<ISO>#<section>` | shift, values, userId | 400 days |
| `Ambulances` | `hospitalId` | `amb#<id>` | regNo, type (BLS, ALS, PTV), status, updatedAt | none |
| `Transfers` | `transferId` | `transfer` | fromHospitalId, toHospitalId, districtFrom, districtTo, ageBand, sex, need, urgency, note, status, history[], requestedAt, decidedAt, reason | 400 days |

GSIs: `Transfers.byTo` (PK `toHospitalId`, SK `requestedAt`), `Transfers.byFrom` (PK `fromHospitalId`, SK `requestedAt`), `Sos.byHospital` (PK `routedHospitalId`, SK `createdAt`).

### Rollups (Phase 12)

| Table | PK | SK | Key attributes | TTL |
| --- | --- | --- | --- | --- |
| `Rollups` | `scope` (`state#UP`, `district#UP-KNP`) | `live`, `day#<date>`, `fdate#<date>`, `flow#<date>#<from>#<to>` | metric map | 2 years |

### Global secondary indexes

| Table | Index | PK | SK | Used for |
| --- | --- | --- | --- | --- |
| `Reports` | `byType` | `type` | `ts` | Authority hotspot feed |
| `Hospitals` | `byGeohash` | `geohash4` | `hospitalId` | Nearest hospital without a scan |
| `Forecasts` | `byDate` | `date` | `capacityRatio` | Districts over capacity on a given day |
| `Shelters` | `byGeohash` | `geohash4` | `shelterId` | Nearest shelter with beds |

## S3 layout

One bucket: `aarohan-data-<accountId>`.

```
history/readings/state=UP/district=UP-KNP/year=2024/part.parquet   hourly past readings
history/events/events.json      known past events with dates, districts and news links
history/uplifts/uplifts.json    published surge multipliers with source URLs
seed/hospitals.csv              real names and locations; capacity demo
seed/shelters.csv               real or plausible shelter sites; occupancy demo
seed/baselines.json             daily baseline admissions per district and category
raw/<source>/<date>/...         raw API pulls, for audit
audio/<sessionId>/<turn>.mp3    Polly output, 1-day lifecycle rule
exports/                        dashboard CSV exports
```

## Privacy rules

- **No real names.** Members carry a nickname the user types ("Papa", "Riya").
- **Applicant phone numbers** are used only for verification by approvers, stored encrypted (KMS) and never shown outside the approval screen.
- **Reports are blurred.** They keep a 6-character geohash (about 1.2 km × 0.6 km cell), never an exact point.
- **Authorities see aggregates.** They see only district totals and geohash cells with 5 or more reports.
- **Everyone signs in (D-08).** Household data is tied to Cognito user ids; health conditions never leave the household's own APIs.
