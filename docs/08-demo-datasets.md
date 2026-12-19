# 08 · Demo datasets

Which datasets Aarohan integrates, in which layer, and how each is labelled. Access details were checked live on 19 Dec 2026; anything not confirmed is marked.

## 1. Datasets we use

| # | Dataset | Used for | Access (checked 19 Dec 2026) | Licence | Layer | Badge |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Open-Meteo Forecast API** | Hourly temperature, wind, humidity, visibility for the next 72 h / 7 days | No key | Data CC BY 4.0; free tier is non-commercial (fine for a hackathon) | C1 | Modelled |
| 2 | **Open-Meteo Air Quality API** | PM2.5, PM10 (and CO, NO₂) forecast; history **from about Aug/Sep 2022 for India** (earlier dates return null) | No key | As above | C1 (forecast), C3 (history) | Modelled |
| 3 | **Open-Meteo Historical Weather (ERA5)** | Past temperatures for the Time Machine; **our own cold-wave flags** using IMD criteria | No key; history back to 1940 | As above | C3 | Modelled |
| 4 | **OpenStreetMap via Overpass** | Real hospital names and locations for the 30 districts | No key; requests need a User-Agent header (bare requests get HTTP 406); fetch once and cache to `data/seed/hospitals_osm.json` | ODbL; show "© OpenStreetMap contributors" | C1 | Real (location) |
| 5 | **geoBoundaries IND ADM2** | District boundary GeoJSON for maps and dashboards | No key | ODbL 1.0 | C1 (district lookup), C3 (maps) | Real |
| 6 | **NFHS-5 district indicators** (CSV copies on GitHub of the official fact sheets; the 707-district version covers all 30 of our districts) | Realistic synthetic households per district: age mix, hypertension, diabetes, solid cooking fuel (CO risk) | No key | CC BY 4.0 (GitHub copy); spot-check values against the official PDFs on rchiips.org | C3 | Real (rates), Synthetic (households) |
| 7 | **Published surge figures** (ICMR study via Business Standard, Delhi hospital reports, LNJP report) | Surge uplifts in `uplifts.json` | Manual, with source links | Cited, not redistributed | C2 | Real (citations) |
| 8 | **data.gov.in CPCB real-time AQI** | "Measured by a government station" badge next to the modelled AQI | Free API key after registering at data.gov.in | GODL-India (not confirmed) | C3 | Real (measured) |
| 9 | **NASA FIRMS (VIIRS)** | Stubble-fire layer over Punjab and Haryana; the "fires → smoke → Delhi AQI" story | Free MAP_KEY by email | NASA open data (not confirmed) | L4 | Real (satellite) |
| 10 | **DUSIB night shelter pages** (delhishelterboard.in) | Real Delhi shelter locations and capacity for person-in-cold matching | No key; HTML pages per shelter, so a hand-curated subset (no bulk file found) | Unstated | L4 | Real (location), Synthetic (occupancy) |

## 2. Datasets we don't use

| Dataset | Why not |
| --- | --- |
| HMIS monthly reports | Login with mobile OTP; format and captcha unconfirmed. Too risky for the time we have |
| IMD warnings archive | Past warnings only as daily PDFs or by request. We compute cold-wave days from Open-Meteo instead |
| GADM boundaries | Non-commercial and no redistribution without permission |
| data.gov.in hospital directory | Needs a key; coordinates reported as messy. OSM is easier and cleaner for the demo |
| OpenAQ v3 | Needs a key, and CPCB coverage and licence weren't confirmed. data.gov.in CPCB covers the same need |
| Synthea | Built around US health data; adapting it to Indian households would take longer than our own NFHS-based generator |
| Kaggle AQI 2015–2020 | Older than our replay events; Open-Meteo history covers 2022 onwards |

## 3. Synthetic data we generate

| Generator | Output | Based on | Layer |
| --- | --- | --- | --- |
| `data/seed/hospitals.py` | Bed totals per category, initial free beds, oxygen status for each OSM hospital | Hospital type; totals scaled by type (district hospital, medical college, CHC, private). Assumptions written in `data/seed/README.md` | C1 |
| `data/seed/personas.json` | The 4 demo households (Sunita and Ramesh in Kanpur, Arjun and Riya in Delhi, the Gupta family in Lucknow, Pooja in Patna) | Personas in the Phase 2 and 3 PRDs | C1 |
| `data/seed/households.py` | About 5,000 synthetic households per district for dashboard numbers such as "1,240 high-risk elderly in Kanpur tonight" | NFHS-5 district rates | C3 |
| `data/seed/history_capacity.py` | Past daily bed occupancy for Time Machine and trend charts | Baseline × published uplifts applied to real past weather | C3 |

All synthetic records carry `isSynthetic: true`.

## 4. Data honesty badges (new requirement)

Every number on screen carries one of four badges, with a tooltip naming its source:

| Badge | Meaning | Example |
| --- | --- | --- |
| **Real** | Observed or official data | Hospital location (OSM), station AQI (CPCB) |
| **Modelled** | From a forecast or reanalysis model | Open-Meteo PM2.5, temperature |
| **Estimated** | Computed by Aarohan from real inputs and published figures | Risk score, surge forecast |
| **Demo data** | Synthetic, generated for the demo | Seeded bed counts, synthetic households |

## 5. Time Machine events, given the data range

Open-Meteo air-quality history starts around Aug/Sep 2022, so replay events must be from **winter 2022–23 onwards**:

| Event | Window | Districts | Signals available |
| --- | --- | --- | --- |
| Delhi severe AQI, early November 2023 | 1–15 Nov 2023 | Delhi, Gurugram, Ghaziabad | PM2.5, weather |
| North India cold wave and dense fog | 5–20 Jan 2024 | Kanpur, Lucknow, Patna, Amritsar | Min temperature, visibility |
| Delhi severe AQI peak | 10–25 Nov 2024 | Delhi, Gurugram, Ghaziabad | PM2.5, weather |
| Yamuna Expressway fog pile-up | 14–18 Dec 2025 | Mathura, Agra | Visibility |

Dates and outcomes must be checked against their news sources before the demo (Phase 6, T-01).

## 6. Offline fallback

Every external response used in the demo is saved under `data/snapshots/<source>/<date>/` and as fixtures in `contracts/fixtures/`. With `USE_SNAPSHOT=true`, ingestion reads those files, so the demo works even if Open-Meteo or Overpass is slow.

## 7. Keys to request today (free, used tomorrow)

- [ ] data.gov.in API key (CPCB station AQI)
- [ ] NASA FIRMS MAP_KEY

## Sources

- Open-Meteo: https://open-meteo.com/en/docs/air-quality-api, https://open-meteo.com/en/docs/historical-weather-api, https://open-meteo.com/en/terms
- Overpass API: https://overpass-api.de/api/interpreter (OpenStreetMap, ODbL)
- geoBoundaries: https://www.geoboundaries.org/api/current/gbOpen/IND/ADM2/
- NFHS-5 fact sheets: http://rchiips.org/nfhs/ ; district CSV copies on GitHub (pratapvardhan/NFHS-5, SaiSiddhardhaKalla/NFHS)
- data.gov.in CPCB AQI: https://api.data.gov.in/resource/3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69
- NASA FIRMS: https://firms.modaps.eosdis.nasa.gov/api/
- DUSIB shelters: https://delhishelterboard.in
