# Phase 10 · Demo, PR/FAQ and submission

**Goal:** a submission judges remember, and an Amazon recruiter can read in 2 minutes. **Time box: 3 hours, finishing at least 2 hours before the deadline. Owner: Data/Story, with everyone on the video.**

## Deliverables (from the hackathon page)

- Public GitHub repo with a README (setup, architecture image, AWS services list, data honesty notes).
- Writeup in PR/FAQ format.
- Demo video **under 3 minutes** showing what it does, who it is for and where AWS fits. There is no live demo.
- Each team member's student verification on AWS Builder Center (mandatory) plus a profile picture and bio.

## Demo script (2:50)

| Time | Scene | Shows |
| --- | --- | --- |
| 0:00–0:20 | Hook | "Last winter an NGO counted 474 homeless deaths in Delhi alone, and hospitals saw smog surges only when patients arrived." Ramesh, 68, Kanpur, heart patient |
| 0:20–0:55 | Citizen app | 3-step setup in Hindi; Papa's card turns red at 6 AM; "Skip the morning walk"; 72-hour strip |
| 0:55–1:25 | Saathi | Voice: "Papa ko seene mein dard hai". Emergency banner, nearest hospital with ICU beds, Polly voice reply |
| 1:25–1:55 | Dashboard | Kanpur predicted to exceed ICU capacity on Thursday; drivers "AQI 420, wind chill 3°C"; officer updates beds |
| 1:55–2:25 | Time Machine | Replay Nov 2024: Delhi flagged 2 days before the headline (source shown) |
| 2:25–2:50 | AWS and close | Architecture diagram with service logos, CloudWatch dashboard, cost per 1,000 households, roadmap |

Recording tips:
- Record screen and voice separately, then edit.
- Use the frozen `demo` stack.
- Keep a backup recording of each scene.

## PR/FAQ outline (`docs/PRFAQ.md`)

1. **Headline:** "Aarohan warns North Indian families and hospitals days before winter turns deadly."
2. **Subhead:** who it serves and what it does, in one line.
3. **Problem paragraph:** the evidence table, condensed.
4. **Solution paragraph:** two sides, one forecast.
5. **Quotes:** a hypothetical citizen quote and a district officer quote, **clearly marked as illustrative**.
6. **How it works:** a few lines plus the architecture.
7. **External FAQ:** Is my data private? Does it work without the internet? Which languages? Is this medical advice?
8. **Internal FAQ:**
    - Where does hospital data come from?
    - How accurate is the forecast? (Answer with the Time Machine lead times and the limits.)
    - What does it cost?
    - What happens with real HMIS data?
    - How does it scale to all of India?

## Submission checklist

- [ ] Repo public, README complete, licence added (MIT).
- [ ] Architecture image exported to `docs/architecture.png`.
- [ ] `docs/PRFAQ.md` written.
- [ ] Video uploaded (YouTube unlisted or as the form asks) and length checked under 3:00.
- [ ] Demo URLs work in an incognito window.
- [ ] All members student-verified on AWS Builder Center.
- [ ] Submitted before 22:00 IST on 20 Dec 2026 (2 hours of buffer before the deadline).
