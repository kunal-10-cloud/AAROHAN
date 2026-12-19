# Phase 11 PRD · Hospital operations and logistics

| Field | Value |
| --- | --- |
| Priority | P0 (hospitals are the primary user, D-07) |
| Owner | Person A (APIs, data), Person B (hospital screens) |
| Time box | 7 h |
| Depends on | Phase 0 contracts; Phase 7 roles (dev JWT until ready); seeded hospitals |
| Consumers | Hospital staff and admins; Phase 3 (nearest hospital, SOS delivery); Phase 5 (capacity for surge); Phase 12 (state rollups) |
| Decisions applied | D-07, D-18 to D-25, D-30 |

## 1. Problem

District hospitals in North India have no shared, current picture of their own beds, oxygen, ambulances, staff, blood and winter supplies, and no structured way to move a patient when they're full. Calls and WhatsApp messages carry this today, and nothing is recorded.

## 2. Goal

Give each hospital a fast, shift-based way to record capacity and logistics, a structured patient-transfer flow between hospitals, and an inbox for citizen SOS alerts, so the district and state can see the real picture.

## 3. Non-goals

- Patient records, admissions or bed-level (named patient) management.
- Real-time ambulance GPS.
- Inventory ordering or procurement.
- Integration with HMIS or state portals.

## 4. Users

| Persona | Role | Main jobs |
| --- | --- | --- |
| Dr. Meena, Medical Superintendent, Kanpur district hospital | Hospital admin | Register hospital, approve staff, keep profile current, watch surge |
| Ravi, duty nurse in charge | Hospital staff | Shift update, SOS inbox, accept transfers |
| Imran, logistics staff | Hospital staff | Ambulances, oxygen cylinders, supplies |

## 5. User stories

| ID | As | I want | So that |
| --- | --- | --- | --- |
| P11-US1 | staff | to submit a full shift update in under 2 minutes, changing only what's different | it's realistic during a busy shift |
| P11-US2 | staff | a reminder when a shift update is due and a warning when it's missed | data stays current |
| P11-US3 | staff | to see incoming SOS alerts and acknowledge them | families know we're responding |
| P11-US4 | staff | to request a transfer to a hospital that has capacity | the patient gets care sooner |
| P11-US5 | staff | to accept or reject incoming transfers with a reason | the sender can plan |
| P11-US6 | staff | to update ambulance status | the district knows what's available |
| P11-US7 | admin | to maintain the hospital profile and departments | the data is accurate |
| P11-US8 | admin | to see who updated what and when | I can follow up |

## 6. Functional requirements

### 6.1 Hospital profile (admin only, D-22)

| ID | Requirement |
| --- | --- |
| P11-FR1 | Profile: name, type (government district, medical college, CHC, private), address, district, lat/lon, phone, emergency phone, departments (from a fixed list: general medicine, paediatrics, cardiology, pulmonology, obstetrics, emergency, ICU) |
| P11-FR2 | Bed inventory definition: total beds per category (categories per Q-04) |
| P11-FR3 | Ambulance fleet list: registration number, type (BLS, ALS, patient transport) |
| P11-FR4 | Profile changes are logged (who, when, what changed) |

### 6.2 Shift updates (D-21)

| ID | Requirement |
| --- | --- |
| P11-FR5 | Three shifts a day; each shift has one update window (shift times per Q-05) |
| P11-FR6 | The update form is pre-filled with the last values; staff change only what differs and submit |
| P11-FR7 | Sections: **Beds** (occupied/free per category), **ICU** (free beds, ventilators free), **Oxygen** (status ok/low/critical, cylinders full/empty, concentrators working), **Ambulances** (each: available, on trip, out of service), **Staff on duty** (doctors, nurses, by department, this shift), **Blood bank** (units per group A+, A-, B+, B-, AB+, AB-, O+, O-), **Supplies** (oxygen cylinders, nebulisers, inhalers, flu vaccines, antivirals, blankets, warmers) |
| P11-FR8 | Each section can also be updated on its own at any time (for example an ambulance leaves) |
| P11-FR9 | Validation: free ≤ total; no negative numbers; a change of more than 50% from the last value asks "Are you sure?" |
| P11-FR10 | Each update records the user, time and shift |
| P11-FR11 | A reminder notification 15 minutes before the window; a `shift.missed` notification if no update arrives by the end of the window |
| P11-FR12 | Data older than one shift is shown as stale (grey with "last updated" time) everywhere it appears |

### 6.3 SOS inbox (D-30)

| ID | Requirement |
| --- | --- |
| P11-FR13 | SOS alerts routed to this hospital appear in a live inbox (newest first) with type, member age band, approximate or precise location, time |
| P11-FR14 | Staff acknowledge with one tap; optional note ("ambulance dispatched", "please come to emergency") sent back to the family |
| P11-FR15 | An SOS not acknowledged in 5 minutes is re-sent to the next nearest hospital and flagged to the district officer (timing per Q-19) |
| P11-FR16 | Health conditions are not shown to the hospital, only the SOS type and age band (open question Q-20) |

### 6.4 Patient transfers (D-23)

| ID | Requirement |
| --- | --- |
| P11-FR17 | Staff create a request: patient age band, sex, need (ICU, ventilator, paediatric ICU, oxygen bed, specialist), urgency (critical, urgent, routine), short clinical note (no name), and pick a receiving hospital from a list ranked by matching capacity and distance |
| P11-FR18 | Receiving hospital staff see it in a transfers inbox and accept (with ETA bed ready) or reject (with reason: no bed, no specialist, other) |
| P11-FR19 | On rejection, the sender is prompted to pick the next hospital; the history is kept |
| P11-FR20 | Statuses: `requested` → `accepted` / `rejected` → `in_transit` → `arrived` / `cancelled`; each change notifies the other side |
| P11-FR21 | A request not answered in the escalation time is flagged to the district officer (time per Q-06) |
| P11-FR22 | Accepting a transfer reserves one bed of that category in the receiver's free count until `arrived` or `cancelled` |

### 6.5 Hospital dashboard

| ID | Requirement |
| --- | --- |
| P11-FR23 | Home for staff/admin: shift update status, capacity summary, open SOS, open transfers (in and out), this hospital's surge forecast and alerts (from Phase 5) |
| P11-FR24 | History view: charts of beds, oxygen and ICU over the past 7 and 30 days |
| P11-FR25 | Admin area: profile, departments, beds definition, fleet, staff list with approvals (Phase 7) |

### 6.6 Public capacity (for citizens)

| ID | Requirement |
| --- | --- |
| P11-FR26 | `GET /hospitals/nearest` returns free beds by need, oxygen status and last-updated time; never staff, blood, supplies or transfers |

## 7. Screens

| Screen | Route | Who |
| --- | --- | --- |
| Hospital home | `/hospital` | staff, admin |
| Shift update | `/hospital/update` | staff, admin |
| SOS inbox | `/hospital/sos` | staff, admin |
| Transfers | `/hospital/transfers` (tabs: incoming, outgoing, new) | staff, admin |
| Ambulances | `/hospital/ambulances` | staff, admin |
| History | `/hospital/history` | staff, admin |
| Admin: profile, beds, fleet, staff | `/hospital/admin/*` | admin |

Hospital screens are designed for phones first (staff update from the ward) and work on desktop (admin office).

## 8. Non-functional requirements

- Shift update submit under 1 s; form usable one-handed on a 360 px screen.
- SOS inbox shows new alerts within 10 s (polling every 5 s, or push).
- Every write is audit-logged with user and time.
- Seeded data is marked `isDemoData` until a staff update replaces it.

## 9. Success metrics

- A shift update takes under 2 minutes for someone who hasn't seen the form before.
- In the demo, a transfer goes from request to accepted in under 30 seconds.
- An SOS is acknowledged and the family sees it in under 15 seconds.

## 10. Open questions

| # | Question |
| --- | --- |
| Q-04 | Which bed categories (general, ICU, paediatric, maternity, isolation, HDU)? |
| Q-05 | Shift times for the 3 update windows, and how long each window is? |
| Q-06 | Transfer escalation time, and to whom? |
| Q-07 | Supplies in counts, days of stock, or both? |
| Q-19 | SOS re-route time if not acknowledged (5 minutes?) |
| Q-20 | Should hospitals see the member's conditions on an SOS (useful clinically, but more sensitive)? |
| Q-21 | Can staff of one hospital see another hospital's detailed logistics, or only free beds? |
