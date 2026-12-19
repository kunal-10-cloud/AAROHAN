# Phase 10 PRD · Demo, PR/FAQ and submission

| Field | Value |
| --- | --- |
| Priority | P0 |
| Owner | Person B, with Person A on the recording |
| Time box | 3 h, done by 22:00 IST on 20 Dec 2026 |
| Depends on | Deployed `demo` stack (whatever is live at the 17:00 freeze) |
| Consumers | Judges, Amazon University Talent Acquisition reviewers |

## Problem

There is no live demo. Judges see a video of 3 minutes or less, a repo and a writeup. A great product with a weak video loses.

## Goal

A submission that makes the idea, the AWS build and the team's engineering judgement clear in 3 minutes, and reads well to an Amazon recruiter in 2.

## Functional requirements

| ID | Requirement |
| --- | --- |
| P10-FR1 | Video under 3:00 following the scripted scenes in TECH_SPEC, with captions |
| P10-FR2 | The video shows where AWS fits (architecture with services, CloudWatch dashboard) |
| P10-FR3 | `docs/PRFAQ.md` in Amazon PR/FAQ format; illustrative quotes clearly marked |
| P10-FR4 | README: what it is, live URLs, architecture image, AWS services, setup, data honesty, team |
| P10-FR5 | Public repo with an MIT licence |
| P10-FR6 | All members student-verified on AWS Builder Center with photo and bio |
| P10-FR7 | Submission completed by 22:00 IST |

## Success metrics

- A person outside the team can explain the product after watching the video once.
- Submission confirmed at least 2 hours before the deadline.

## Risks

| Risk | Mitigation |
| --- | --- |
| Live stack breaks during recording | Frozen `demo` stack; record scenes separately; backup takes |
| Video runs long | Script timed at 2:50; cut the roadmap first |
