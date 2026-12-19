# Phase 11 tech spec · Hospital operations and logistics

## Service (`services/hospitals/`)

### APIs

| Method | Path | Who (Cedar action) | Purpose |
| --- | --- | --- | --- |
| GET | `/hospitals?districtId` | any signed-in | List with public capacity |
| GET | `/hospitals/nearest?lat&lon&need&k` | any signed-in | Nearest with capacity for a need (`any`, `icu`, `paeds`, `o2`) |
| GET | `/hospitals/{id}` | staff/admin of it: full; others: public fields | Profile + latest snapshot |
| PATCH | `/hospitals/{id}` | admin (`editHospital`) | Profile, departments, bed totals |
| PUT | `/hospitals/{id}/fleet` | admin | Ambulance list |
| POST | `/hospitals/{id}/updates` | staff/admin (`updateCapacity`) | Full shift update or one section `{section, values, shift}` |
| GET | `/hospitals/{id}/updates?from&to` | staff/admin, officer, authority | History |
| PATCH | `/hospitals/{id}/ambulances/{ambId}` | staff/admin | Status change |
| GET | `/hospitals/{id}/sos?status` | staff/admin (`readSos`) | SOS inbox |
| POST | `/sos/{id}/ack` | staff/admin of the routed hospital | Acknowledge with note |
| POST | `/transfers` | staff/admin of sender | Create request |
| GET | `/hospitals/{id}/transfers?direction&status` | staff/admin, officer | Inbox/outbox |
| POST | `/transfers/{id}/accept` | receiver staff/admin | `{bedReadyAt}` |
| POST | `/transfers/{id}/reject` | receiver staff/admin | `{reason, note}` |
| POST | `/transfers/{id}/status` | sender or receiver | `in_transit`, `arrived`, `cancelled` |
| GET | `/transfers/{id}/candidates` | sender | Ranked receiving hospitals |

### Snapshot model

Every write to `HospitalUpdates` (append-only log) also updates one `HospitalSnapshot` item (latest value per section, with `updatedAt` and `updatedBy` per section) in a DynamoDB transaction. Reads use the snapshot; history uses the log.

### Ranking transfer candidates

```
score = matchesNeed (0/1) × (freeOfNeed / totalOfNeed) × freshness × 1 / (1 + distanceKm / 20)
freshness = 1 if updated this shift, 0.5 if last shift, 0.2 otherwise
```

Return the top 5 within 100 km with distance, free beds of that need and last update time.

### SOS routing

1. On `sos.created`, the `sos_router` Lambda finds the nearest hospital with an emergency department and fresh data (`GeoPort.nearest`).
2. It writes the routing to the `Sos` item and publishes `sos.routed` (Phase 7 notifies staff).
3. An EventBridge Scheduler one-time schedule fires after the re-route timeout; if still unacknowledged, it routes to the next hospital and publishes `sos.escalated` to the district officer.

### Shift reminders

EventBridge schedules at each shift window start minus 15 minutes publish `shift.due`; at window end, a Lambda checks `HospitalSnapshot.lastShiftUpdate` per hospital and publishes `shift.missed` for those without one.

### Transfers and bed reservation

Accepting a transfer runs a DynamoDB transaction: set transfer `accepted`, decrement the receiver's free count for that category, add a `reservedBeds` counter. `arrived` or `cancelled` releases the reservation.

## Data

Tables (definitions in `docs/02-data-model.md`): `Hospitals`, `HospitalSnapshot`, `HospitalUpdates`, `Ambulances`, `Sos` (routing fields), `Transfers`.

## Frontend (`web/src/hospital/`)

```
hospital/
  routes/       Home, ShiftUpdate, SosInbox, Transfers (Incoming, Outgoing, New), Ambulances, History, admin/*
  components/   SectionCard, NumberStepper, BloodGroupGrid, SupplyRow, AmbulanceRow, StaleBadge,
                TransferCard, CandidateList, SosCard, CapacitySummary, HistoryChart
```

- Shift update: one scrolling page with collapsible sections; `NumberStepper` with +/− buttons for one-handed use; changed fields highlighted; sticky "Submit update" button.
- SOS inbox and transfers poll every 5 s while open and show a badge count in the nav.

## Seed data

`data/seed/hospitals.csv`: 5–10 real hospitals per district for 30 districts (name, type, lat, lon, phone from public sources), with demo bed totals, fleet, blood and supplies values marked `isDemoData`. `data/seed/README.md` lists every source.
