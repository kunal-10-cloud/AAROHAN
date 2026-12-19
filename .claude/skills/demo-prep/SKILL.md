---
name: demo-prep
description: Prepare the Aarohan freeze, demo data and submission (Phase 10, D-01..D-08). Use near the 17:00 IST freeze on 20 Dec or when asked about the demo, video or submission.
---

# Demo prep

Read `docs/phases/phase-10-demo-submission/TASKS.md` and `docs/08-demo-datasets.md` first.

1. **Freeze at 17:00 IST.** Merge only green PRs. Then `git tag demo-freeze && git push origin demo-freeze`, then `deploy-aws` with `ENV=demo`.
2. Turn off unfinished features with their flags. Do not delete code.
3. Load the demo scenario with `make seed` (or the demo-env script in phase 10). Check that every number has its D-42 badge.
4. Walk the script on the demo URL and keep the local profile as a fallback recording.
5. Keep the video under 3:00. Submit by 22:00 IST. Owners are listed in `docs/engineering/ownership.md` (L5 row).
