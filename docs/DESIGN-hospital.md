# Hospital console design (staff + admin)

Rebuilt 20 Dec 2026 on branch `feat/hospital-revamp`, replacing the Wayfind ward board.
Code: `web/src/hospital/` (`Shell`, `Today`, `Queues`, `ShiftUpdate`, `index`, `ui`, `hx.css`).

## Direction
- Product: an operations console for district-hospital staff during winter surges; ward phone first, admin desktop second.
- Character: calm, exact, quiet until something needs a person.
- Material: `ink` theme restraint (dev-design theme library) on the app's own tokens (`theme/tokens.css`): white panels on a cool near-white ground,
  hairline rules, near-black text, one teal for focus and "in motion". No paper tint, no texture, no thick borders.
- Type: Inter + Noto Sans Devanagari (one look in English and Hindi), 16 px base, tabular figures for every number.

## Rules
1. Home ("Today") opens on the work queue: open SOS and incoming transfer requests, most severe first, then longest waiting. Capacity strip next, forecast after.
2. Colour is spent on status only, at four levels, always with an icon and a word (`Chip`): crit (act now), warn (watch), active (in motion), ok. Neutral = done.
   Red is reserved for SOS waiting and capacity past 100%.
3. Waiting timers turn amber at 5 min and red at 15 min.
4. Forecast bars: grey below 85%, amber 85-100%, red only for the part past full; both lines drawn on top.
5. Every number carries its freshness ("updated 3 h ago") or a data badge (D-42).
6. Lists open a detail panel; the selected item and filters live in the URL (`?id=`, `?view=`, `?dir=`).
7. Shift update is a task list: six sections, each prefilled from last shift with "Last shift: n" on changed rows, "Mark the rest unchanged",
   then a review page that flags changes over 50% and needs a tick instead of `window.confirm`. A draft survives reloads until a newer snapshot exists.
8. Destructive actions (decline, cancel transfer) go through a dialog (Arc `Dialog`). Acknowledge and fleet status update at once and roll back on error.
9. Phone: top bar + 5 bottom tabs (Today, SOS, Transfers, Shift update, More). Desktop (≥1024 px): left sidebar with counts.
10. Motion only for state changes (140 ms); nothing animates under reduced motion.

## Sources
Research notes (20 Dec): Vercel Web Interface Guidelines, GitHub Primer data table + empty states, Stripe empty/filter patterns, NHS tag component,
GOV.UK "complete multiple tasks" pattern, Humber River command-centre tiles, RapidSOS portal queue, alarm-fatigue literature (PMC6962089).
Before/after screenshots: `docs/design/shots/hospital-before`, `hospital-after` (mocks), `hospital-real` (local stack).
