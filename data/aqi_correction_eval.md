# PM2.5 correction: held-out winter 2026-27

Train rows: 36849 (2025-26). Test rows: 18302.

| City | Hours | MAE raw | MAE corr | RMSE raw | RMSE corr | Bias raw | Bias corr | Cat acc raw % | Cat acc corr % |
|---|---|---|---|---|---|---|---|---|---|
| Delhi | 4515 | 51.8 | 55.1 | 82.0 | 88.9 | -23.6 | -41.4 | 36.0 | 29.5 |
| Kanpur | 3109 | 35.9 | 31.3 | 56.0 | 49.3 | 15.1 | 6.6 | 36.1 | 35.2 |
| Lucknow | 3103 | 40.6 | 25.4 | 60.0 | 42.0 | 23.1 | 4.0 | 32.1 | 40.0 |
| Patna | 2928 | 49.1 | 33.1 | 90.4 | 82.4 | 23.7 | 1.8 | 30.9 | 41.5 |
| Amritsar | 1586 | 40.2 | 22.2 | 56.1 | 29.3 | 20.1 | 4.9 | 28.1 | 43.6 |
| Jaipur | 3061 | 25.9 | 20.1 | 34.2 | 27.5 | -21.2 | 0.1 | 34.0 | 44.6 |
| All | 18302 | 41.4 | 33.8 | 67.7 | 62.8 | 2.6 | -7.7 | 33.5 | 37.9 |

Stations (OpenAQ location id, name):

- Delhi: 5613 ITO - CPCB; 6358 Mandir Marg - DPCC; 235 Anand Vihar - DPCC
- Kanpur: 5662 Nehru Nagar - UPPCB; 234568 FTI Kidwai Nagar - UPPCB
- Lucknow: 5659 Lalbagh - CPCB; 7140 Gomti Nagar - UPPCB
- Patna: 5652 IGSC Planetarium - BSPCB; 10599 Rajbansi Nagar - BSPCB
- Amritsar: 5551 Golden Temple - PPCB
- Jaipur: 5612 Shastri Nagar - RSPCB; 5635 Adarsh Nagar - RSPCB
