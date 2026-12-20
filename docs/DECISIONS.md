# Decision log

These decisions were made by the product owner on 19 Dec 2026. They override anything else in `docs/`. A change to any of them is a new row, never an edit.

| # | Area | Decision |
| --- | --- | --- |
| D-01 | Product name | **Aarohan** |
| D-02 | Team | 2 people, both full time until the deadline (20 Dec 2026, 23:59 IST) |
| D-03 | Demo target | Both, **AWS primary**: the video shows the AWS deployment; the local profile is the backup |
| D-04 | Containers | **Docker Desktop only** (Finch dropped) |
| D-05 | Languages | Hindi (Devanagari), English, and Hinglish (Roman Hindi) |
| D-06 | Coverage | 30 districts, 3 per state/UT, across 10 North Indian states/UTs (amended by D-47 to 29) |
| D-07 | Primary users | Elderly people, parents and children, and above all **district hospitals** |
| D-08 | Citizen accounts | Sign-up and login required (no anonymous mode) |
| D-09 | Citizen login method | Google sign-in, plus email (and password) as the alternative |
| D-10 | Citizen households | A household account holds member profiles; members can also link their own accounts to the household |
| D-11 | Roles | Citizen, Hospital staff, Hospital admin, District officer, Health authority (state), Platform super-admin (our team) |
| D-12 | Hospital admin accounts | Hospital admins create their own accounts; the **platform super-admin** approves them |
| D-13 | Hospital staff accounts | Staff sign up for a hospital; that **hospital's admin** approves them |
| D-14 | District officer accounts | Officers sign up themselves; the **platform super-admin** approves them |
| D-15 | Health authority accounts | Sign up; the **platform super-admin** approves them |
| D-16 | Health authority view | Read-only overview of their state: how capacity, logistics and patients are flowing, with summaries |
| D-17 | Authority time frames | Live/today, next 7 days, past 7 and 30 days, whole winter season (Nov–Feb, with a comparison to last winter) |
| D-18 | Logistics tracked | Beds, ICU, oxygen; patient transfers; ambulances; supplies and medicines; staff on duty; blood bank stock; night shelters and blankets |
| D-19 | Supplies tracked | Oxygen cylinders (and concentrators); nebulisers and inhalers; flu vaccines and antivirals; blankets and warmers |
| D-20 | Hospital capacity data | Seeded demo values (real hospital names and locations), then updated by hospital staff |
| D-21 | Update frequency | Per shift, 3 times a day, with reminders when an update is missed |
| D-22 | Staff permissions | Staff update capacity, handle transfers and see SOS alerts. Only the admin edits the hospital profile and departments and approves staff |
| D-23 | Patient transfers | Request → accept: a hospital sends a request, a receiving hospital accepts or rejects it, and the status is tracked |
| D-24 | Ambulances | Each hospital enters and updates its own ambulances |
| D-25 | Surge alerts | Sent to that hospital's admin and staff, the district officer and the health authority |
| D-26 | Alert channels | In-app, browser push and email. **No SMS, no WhatsApp** |
| D-27 | AI model | Claude on Amazon Bedrock |
| D-28 | Voice | Voice in and out for Saathi (browser speech-to-text; Amazon Polly for replies) |
| D-29 | Citizen MVP | Risk and daily actions; Saathi chat with voice; nearest hospital and SOS; child symptom checker |
| D-30 | SOS behaviour | Shows a 112/108 call button, alerts the household's family contacts, and notifies the nearest hospital |
| D-31 | Extra modules in scope | CO night guard; person-in-cold reports; excess winter deaths; hill road status |
| D-32 | Time Machine | In scope, core of the demo |
| D-33 | Platform | One web app with role-based areas |
| D-34 | Design direction | Warm, friendly, civic: soft winter palette, large type, elderly-friendly |
| D-35 | AWS account | None yet; will be created and funded with hackathon credits |
| D-36 | AWS region | us-east-1 (N. Virginia) |
| D-37 | Budget | Spend within the hackathon credits |
| D-38 | Code repository | https://github.com/kunal-10-cloud/AAROHAN.git (existing) |
| D-39 | Google OAuth | The team has a Google Cloud project and can create an OAuth client |
| D-40 | Product form | A **responsive website** with a mobile-first layout, not an installable app: no PWA install prompt, no app-store build, no offline mode |
| D-41 | Build approach | Build in layers. Today: L0 foundation + L1 basic flows (one complete citizen flow and one complete hospital flow). Tomorrow: further features (see `07-layers-and-dependencies.md`) |
| D-42 | Data honesty | Every number on screen carries a Real / Modelled / Estimated / Demo data badge with its source (see `08-demo-datasets.md`) — proposed, awaiting confirmation |
| D-43 | Core scope | Intelligence (Bedrock advice, Saathi with voice, surge forecast and alerts, notifications, approvals) and network/evidence (transfers, full logistics, district dashboard, Time Machine, child triage) are core and belong to the first build, with the basic flows (`07-layers-and-dependencies.md`, steps C1–C3) |
| D-44 | Hours | Work through the night to finish the core (C1–C3), aiming for about 11:00 IST on 20 Dec |
| D-45 | L4 extras | Built only if time is left after the core, in order; anything unbuilt becomes a roadmap slide |
| D-46 | Folder | Project folder renamed to `~/Desktop/aarohan` (no spaces) |
| D-47 | Coverage (amends D-06) | 29 districts: 3 for each state/UT except Ladakh, which has 2 (Leh, Kargil) |
| D-48 | GitHub | Code is pushed using the ANANYA542 GitHub account (access to kunal-10-cloud/AAROHAN to be confirmed) |
| D-49 | Sign-in on AWS (20 Dec) | One-click demo accounts on AWS too: the API has no Cognito authorizer; Lambdas verify demo tokens signed with a deploy-time secret (`DevJwtSecret`). Cognito and Google sign-in resources are out of the deploy until the web app has a sign-in flow (restore from git history). Accepted risk: anyone with the URL can sign in as any role; all data is demo data, and the writeup says so |
| D-50 | Notifications on AWS (20 Dec) | In-app (bell) only, plus a log line. Web Push needs a VAPID key in Secrets Manager and email needs an SES-verified sender; neither exists, and both adapters are untested on AWS. The template no longer resolves `aarohan/vapid`, which would have failed the deploy |
| D-51 | AWS region (20 Dec), replaces D-36 | ap-south-1 (Mumbai). The demo account is on the AWS free plan, which allows one region; every other region is denied by a service control policy. Clients use the Lambda's own `AWS_REGION`. Bedrock Haiku 4.5 is reached through the `in.` India inference profile; if the free plan's no-cross-region rule blocks it, advice and Saathi fall back to templates |
