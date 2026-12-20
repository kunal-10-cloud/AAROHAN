# data/seed

| File | What | Real or demo |
| --- | --- | --- |
| `hospitals_osm.json` | Up to 3 hospitals per district from OpenStreetMap (Overpass, `amenity=hospital` with a name, within 15 km of the district HQ; widened once to 40 km if none). Made by `scripts/fetch_osm_hospitals.py`. © OpenStreetMap contributors, ODbL | Real (name, location) |
| `hospitals.py` | Adds ids, type and capacity to each OSM hospital | Capacity is demo data |
| `personas.json` | The 4 demo households from the Phase 2/3 PRDs | Demo data |

Load everything with `make seed` (idempotent; reruns overwrite the same items).

## Assumptions in `hospitals.py`

- **Choice of hospitals:** names containing government, district, civil, sadar, medical college, AIIMS, PGI or institute are preferred; the rest is OSM order.
- **Ids:** `<districtId>-H01`, `-H02`, ... in the order of `hospitals_osm.json`.
- **Type** is guessed from the name only: medical college / AIIMS / PGI -> `medical_college`; district, civil, sadar, government, zonal, regional -> `district_hospital`; CHC/PHC -> `chc`; named exceptions for Hallet (`medical_college`), Ursula Horsman and Kanshiram (`district_hospital`); anything else -> `hospital` (neutral, operator unknown). Wrong guesses only change demo numbers.
- **Bed totals by type** (rough orders of magnitude for North Indian facilities, not sourced figures):

  | Type | General | ICU | Oxygen |
  | --- | --- | --- | --- |
  | medical_college | 600 | 40 | ok |
  | district_hospital | 200 | 12 | ok |
  | hospital | 100 | 10 | ok |
  | chc | 30 | 0 | low |

- **Initial free beds:** 10–30% of general, 5–25% of ICU, ventilators free = half of free ICU. Random with a fixed seed (42), so every reseed gives the same numbers.
- Every capacity field is marked `isSynthetic: true` (and `isDemoData: true` on the Hospitals item). Name and location are real.
- Each hospital gets two demo users: `staff-<hospitalId>` (hospital_staff) and `admin-<hospitalId>` (hospital_admin), status approved.

## Personas

Sunita's household is pinned at 26.48, 80.31 (Swaroop Nagar, about 0.6 km from LLR Hallet) so her SOS routes to `UP-KNP-H01`, the one-click staff demo account; the other personas get a random spot within 3 km of the district HQ. Names and profiles are as in the PRDs (Sunita 38 and Ramesh 68 in Kanpur; Arjun 34 and Riya 6 in Delhi; the Gupta family in Lucknow with an angithi; Pooja 27, pregnant, in Patna). Invented details: the Gupta household has two members ("Gupta ji" and "Dadi"), Pooja uses an angithi (the PRD lists CO as her risk), Delhi maps to `DL-NDL`. Citizen user ids are `demo-sunita`, `demo-ramesh`, `demo-arjun`, `demo-gupta`, `demo-pooja`.
