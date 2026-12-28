## Context

`vitally_schedule_day(date)` answers one date: its hours, shifts and, for an admin, candidates, check-ins and flags. The controller holds that answer as `state.schedule.day`; the drag code, both drawers and the write path read it from there. The views are pure functions that return HTML. #329 and #332 added the page header, the button sizes and the filter menus.

## Goals / Non-Goals

**Goals:** the approved week strip and bars; every function of today's Schedule; seven reads that don't wait for each other; no needless re-reads.

**Non-Goals:** any database change; removing the stored coverage numbers; changing the drawers beyond the sentences of D12, what a drag means, or who may do what.

## Decisions

**D1. The week is held beside the chosen day.** `state.schedule` is `{date, day, days, failed, seeking, drawer, checkInDrawer}`. `days` maps a date to its last answer and `failed` lists the dates that never loaded. `day` is always `days[date] ?? null`, so the drag code and drawers don't change. `lists.schedule` goes: each day has its own state.
Alternative: compute the day at every use. More correct on paper, but it touches some twenty places that already work.

**D2. All seven reads start at once, outside the shared six-at-a-time limit.** The request asks for that, and it is one press by one person. Each answer is stored when it arrives. On opening, a press or Try again the page is drawn at each arrival, so one slow day doesn't hold up the rest. On focus and live changes it is drawn once, at the end.

**D3. Two guards against late answers.** Opening or leaving a week makes a new token, and an answer that carries an old one is dropped, errors included. This also covers a sign-out. Within a week each read has a turn number, and an answer older than the one already stored for its date is dropped.

**D4. Which days are re-read.** A save re-reads the date it was sent for, if that week is still on screen. For live changes the store passes on the row's `shift_date` or `check_in_date`; like `personId` it tells the window what to read and is never shown. The controller reads that date and any loaded day that still holds the same shift or check-in. A change with no date, `schedule_settings`, `workspaces`, focus and `online` re-read the week. A date outside the week reads nothing.

**D5. The next open day is found from the week's own answers.** Site hours repeat weekly, so seven answers show which weekdays are open. `seeking` is true only while the page is opening and today has not turned out to be open. It ends at the first press, or when today's answer has hours. If today is closed when all seven have settled, the next open day is chosen; if that is next week, that week is opened and read. If today itself failed, or a day between today and the next open day did, the page stays on today: the failed day may be the open one, and its "Not loaded" and Try again are in this week. The button to the next open day on a closed day follows the same rule. While seeking on a closed today, the day's place shows the loading line, so a closed message never flashes.

**D6. A failed day doesn't fail the page.** The read rejects with the first error after all seven settle, so today's banner and Try again work; Try again reads only the missing days. The first load of a window goes on to its other reads before it reports the error.

**D7. The grid keeps its markup.** Rows, hour cells, edge handles and grid columns stay, so `schedule-drag.mjs` and the pointer wiring don't change. The shift button fills the row's height (a 44 px target), and the coloured bar inside it is lower. Hour columns shrink to 2.25rem, and to 1.875rem on a phone (D12).

**D8. Role colours are tokens** (`--vt-role-*`): greeter #d08400, intaker #a8174f, preparer #5b4bc4, reviewer #1f9ed1, admin #111827. A unit test reads them from the stylesheet, simulates protan, deutan and tritan vision, and fails when a pair is closer than 15 (OKLab x 100) or a colour is under 3:1 on white. The role is also in the tooltip and the label, so colour is never the only way to learn it.

**D9. Labels.** An admin's shift is a button with `aria-label` and `title` "Rowan Diaz, Preparer, 10 am to 1 pm", then its tags. A viewer's is a `span` with the same `title` and the text in `.sr-only`. A day on the strip is a button with `aria-pressed`, `aria-current="date"` on today, and a label such as "Saturday, December 26, 4 shifts".

**D10. Focus.** Strip buttons have ids by date. "Go to Saturday, December 26" is gone once pressed, so the keyboard moves to that day on the strip.

**D11. The coverage code goes, the numbers stay.** `coverageRows`, `gapHeader` and their styles are removed. The database suite's check that the seeded Saturday has a gap keeps its strength with its own few lines over the answer's `counts` and `targets`.

**D12. A cleaner grid (amended 2026-12-27).** Hailey reviewed the built page and asked for no tags on it, no box beside a name and check-ins as thin bars. This replaces the parts of the brainstorm's Q6 and Q7 about tags, times and off-hours shifts.
- What is wrong with a shift or a check-in is in its tooltip, its label and its drawer, which now says each one in a sentence. The dashed outline is only for Not cleared, No sign-in and Role removed.
- `shownHours` stretches the grid to the day's shifts and, for an admin, its check-ins. A viewer's grid stretches to their shifts too: without the box, a shift outside the open hours would have no other place. Closed hours are shaded, and striped in forced colours.
- Someone who checks in at 9:52 adds a 9 am column to a day that opens at 10, so on a phone the narrowest hour is 1.875rem: eight hours fit at 390 px.
- The drag rules don't change; `dragResult` still gets the open hours. A drag into a closed hour now has a cell to land on, so it says why nothing happened. An edge handle is drawn only where moving that edge alone can give hours the site is open.
- A check-in is an 8 px bar inside a button of 24 px, or 44 px up to 800 px. Container units place both, so near the grid's end the button moves in and the bar stays at its time. Check-ins less than about 90 minutes apart that would share a press area take a line each.
- An open check-in is hollow and has no end; a finished one is solid. A missed one is solid up to the time it is counted to.

## Risks / Trade-offs

- [Seven reads where there was one] → only on opening, a new week, focus and new site hours; days and saves read less than before.
- [A change that has no realtime, such as a new clearance, shows only after focus or reopening] → true for an open day today as well; moving between days used to refresh it by chance.
- [Six 38 px hours on a phone leave a small resize handle] → the drawer does the same; the handles stay 10 px, as now.
- [A viewer on a phone has no tooltip] → the hours are whole hours on a labelled axis and the role is in the key.
- [The stored coverage numbers now have no use] → said in the pull request; removing them needs a migration.

## Migration Plan

Front end only, served from `main`. To undo, revert the merge.

## Open Questions

None.
