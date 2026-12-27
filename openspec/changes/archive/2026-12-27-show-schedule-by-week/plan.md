# The Schedule by Week Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the Schedule as a week strip with one day under it and one coloured bar per shift, without the Coverage row, keeping every other function.

**Architecture:** The controller holds the week's seven `vitally_schedule_day` answers by date and keeps `state.schedule.day` as the chosen one, so the drag code and both drawers don't change. The view and the stylesheet are reworked on the same grid markup.

**Tech Stack:** Vanilla ES modules returning HTML strings, node:test, Playwright, plain CSS.

**Spec:** `openspec/changes/show-schedule-by-week/`: `specs/` (what), `design.md` (how, D1–D11), `brainstorm.md` (the 25 functions to keep). The look: the Schedule page of `D:/dev/ui-cleanup/ui-cleanup-preview.html`.

## Global Constraints

- Front end only: no file under `supabase/`, no new RPC, no dependency.
- Every function in `brainstorm.md` under "What the preview leaves out" stays, with its `data-action`, permission check, refusal text and state.
- `src/schedule-drag.mjs` and the pointer wiring in `app.mjs` don't change. The view keeps `.schedule-grid`, `.can-drag`, `.schedule-row[data-volunteer-id]`, `.schedule-cell[data-hour]`, `[data-shift-id]` and `[data-edge]`.
- Season settings keeps sending the stored coverage numbers. `src/season-settings-views.mjs` doesn't change.
- Escape every value with `esc`. Staff text is English. No "Your shift" text anywhere.
- Reuse the `--vt-*` tokens, `pageHeader`, `button` and the page actions' button size.
- 360, 390, 720, 1024, 1280 and 1920 px, side menu open and closed: nothing cut off, no sideways page scroll. On a phone every control is at least 44 px tall.
- Every control that is redrawn has a stable id or data attribute, so `describeFocus` finds it again.
- A changed test is renamed or converted. Remove one only when the code it covered is gone, and name that code in the commit body.
- Fictional data only. Never start Docker or Supabase. `tests/browser*.mjs` and `tests/database*.mjs` run in CI only.

## Review Focus

1. Two reads of the same date answer in the wrong order: the newer answer stays (Task 1).
2. The person moves to another week, or signs out, while a save is out: the save's re-read touches nothing on the new week (Task 1).
3. The person presses a day while the page is still looking for the next open day: their choice stays (Task 1).
4. A one-hour shift and a one-hour check-in at 390 px: both can be pressed and read (Task 2).
5. A long day (8 am to 9 pm) and a long name at 390 px: the grid scrolls in its box, the page doesn't, and the name isn't cut off (Task 2).

---

### Task 1: The week's data

**Files:**
- Modify: `src/volunteer-schedule.mjs`, `src/controller.mjs`, `src/supabase-store.mjs` (`announce`), `src/schedule-views.mjs` (only the failed/loading line in `scheduleScreen`)
- Test: `tests/volunteer-schedule.test.mjs`, `tests/controller.test.mjs`, `tests/store.test.mjs`

**Interfaces (produces):**
- `weekDates(date) → string[7]`, Monday first. `weekLabel(date) → string`: "December 21 – 27", "December 28 – January 3".
- `nextOpenDate(days, date) → string | null`: the first open date after `date`, at most six days on; `days` is one week's `{date: answer}`, and a weekday's hours are its answer's `hours`. A weekday with no answer is skipped.
- `state.schedule = {date, day, days, failed, seeking, drawer, checkInDrawer}` (design D1). `lists.schedule` is gone. `scheduleScreen` says the day failed when `failed` holds the date.
- Controller: `scheduleSelect(date)`; `scheduleGo("prev" | "next" | "today")`, where prev and next move seven days; `readScheduleWeek({draw})` and `loadScheduleWeek()` take the place of `readScheduleDay` and `loadScheduleDay`.
- A `shifts` or `check_ins` change carries `date` (`row.shift_date`, `row.check_in_date`, or null).

- [ ] **Step 1: Write the failing tests**

```js
test("weekDates and weekLabel", () => {
  assert.deepEqual(weekDates("2026-12-27"), ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"]);
  assert.equal(weekLabel("2026-12-24"), "December 21 – 27");
  assert.equal(weekLabel("2027-01-02"), "December 28 – January 3");
});
test("nextOpenDate looks past the end of the week, never at the day itself", () => {
  const open = (...on) => Object.fromEntries(weekDates("2026-12-24").map((d) => [d, { hours: on.includes(isoWeekday(d)) ? { open: 10, close: 16 } : null }]));
  assert.equal(nextOpenDate(open(2, 6), "2026-12-25"), "2026-12-26");
  assert.equal(nextOpenDate(open(2, 6), "2026-12-27"), "2026-12-29");
  assert.equal(nextOpenDate(open(6), "2026-12-26"), null);
  assert.equal(nextOpenDate(open(), "2026-12-21"), null);
});
```

  Controller, in the style of the `schedule:` tests there (`scheduleStore`, `SCHEDULE_NOW` is Saturday 2027-02-06). Extend `scheduleStore` so that a test can set open weekdays, hold one date's answer, and fail one date:
  - opening starts seven reads before any answers, Monday 2027-02-01 to Sunday 2027-02-07, and Saturday is chosen;
  - with six answers held, the seventh day shows at once (`days` has it and a draw happened);
  - one date fails: the other six are in `days`, `failed` is that date, the banner has Try again, and it reads only that date;
  - the chosen day fails: the screen says "This day couldn't load.";
  - today closed: Saturday closed and Sunday open chooses Sunday; only Tuesday open moves to the week of 2027-02-08 with Tuesday 2027-02-09 chosen (fourteen reads); no weekday open stays on today; today's read failing stays on today;
  - a press while seeking is kept, also when the reads then settle;
  - `scheduleSelect` on a loaded day reads nothing; on a failed day it reads that date only; on a day still being read it starts nothing;
  - `scheduleGo("next")` reads the seven days of the next week and keeps the weekday; answers of the week left behind, successes and failures, change neither `days` nor the banner; `scheduleGo("today")` within the week reads nothing;
  - two reads of one date that answer in the wrong order keep the newer answer;
  - a save, a drag, a removal, a CONFLICT and a check-in save each read only their date; when the week moved while the save was out, nothing of the new week is read again or replaced;
  - `onChange({table: "shifts", id, date})` reads that date only; a shift whose `date` changed reads the old day too, found by its id in `days`; a date outside the week reads nothing; no `date`, or `schedule_settings`, reads the seven days; a `check_ins` change reads only for an admin;
  - focus reads the seven days and keeps the chosen date;
  - signing out while the reads are out leaves nothing in `state.schedule`;
  - a restored window whose Wednesday fails still reads the check-in control.

  Convert the existing `schedule:` tests that count one read per open, move or change.
  Store: a `shifts` UPDATE is announced with `date: row.shift_date`, a `check_ins` INSERT with `row.check_in_date`, and other tables have no `date` key.
- [ ] **Step 2: Run** `node --test tests/volunteer-schedule.test.mjs tests/controller.test.mjs tests/store.test.mjs`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement** design D1 to D6. One function reads a list of dates and holds both guards (the week's token and a turn number per date); everything else calls it. The write path keeps the date it was sent for and re-reads that. A failure of a week no longer on screen is dropped.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `The Schedule holds a week: seven reads together, then only what changed`

### Task 2: The screen

**Files:**
- Modify: `src/schedule-views.mjs`, `src/volunteer-schedule.mjs` (remove `coverageRows`, `missingText`, `gapHeader`), `src/app.mjs` (the Schedule's cases), `src/styles.css` (the Schedule block and the tokens)
- Test: `tests/schedule-views.test.mjs`, `tests/volunteer-schedule.test.mjs`, `tests/shell.test.mjs`, `tests/setup-views.test.mjs` where they draw it

**Interfaces:**
- Consumes: Task 1's helpers and state.
- Produces, for Task 3: `#schedule-week` (the week's h2), `#schedule-day` (the chosen day's h3), `button.schedule-strip-day#schedule-date-<YYYY-MM-DD>[data-action="schedule-select"][data-date]`, `[data-action="schedule-next-open"][data-date]` ("Go to Saturday, December 26"), `schedule-prev`, `schedule-next`, `schedule-today`, `.schedule-key`, `.schedule-shift.role-<role>` with `title`, `.schedule-tags` in `.schedule-name`.

- [ ] **Step 1: Write the failing tests**
  - The strip: seven buttons in date order; "Saturday, February 6, today, 6 shifts" and "Monday, February 1, closed, 2 shifts, 1 check-in" as labels; visible "6 shifts", "1 shift", "0 shifts", "Closed", "Not loaded", and nothing but the date while a day loads; `aria-pressed` on the chosen day only; `aria-current="date"` on today only. (`scheduleScreen` compares with `nyToday(Date.now())`; build those fixtures from it.)
  - ‹ and › are labelled "Previous week" and "Next week"; the heading is `weekLabel`.
  - The day's header: "Saturday, February 6", "Open 10 am – 4 pm", then + Add shift (`primary`) and + Add check-in (`secondary`); neither is in the page header; both are off while busy; the rules for when each shows are as before.
  - An admin's shift: `aria-label` and `title` are `shiftLabel(shift, tags)`, and the button's text has no role and no hours. A viewer's: a `span` with that `title` and the label in `.sr-only`.
  - Tags are in the name cell, once per volunteer in `FLAG_TAGS` order, and only the flagged shift has class `flagged`.
  - A shift wholly outside the open hours, and each shift on a closed day, still says its role and hours.
  - The key names the five roles in `ROLE_LABELS` order when the day has a shift, and is absent when it has none.
  - A closed day: the message, the next open day's button, + Add check-in on today or a past day, then the shifts and the check-ins. No button when no weekday is open.
  - While `seeking` and today is closed: the loading line, not the closed message.
  - A day with no shifts and no check-ins: "No shifts on this day." and no grid.
  - No `Coverage`, no `gap` in the HTML of any of these.
  - Colours: read `--vt-role-*` from `styles.css`, simulate protan, deutan and tritan (Machado 2009, severity 1, on linear RGB), and assert every pair is at least 15 apart in OKLab x 100, normal vision too, and every colour at least 3:1 on `#fff`.
- [ ] **Step 2: Run** `node --test tests/schedule-views.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement the view** (design D5, D7, D9) and `app.mjs`: `schedule-select` and `schedule-next-open` call `controller.scheduleSelect(target.dataset.date)`; after `schedule-next-open` the keyboard goes to `#schedule-date-<date>` (D10).
- [ ] **Step 4: Style.** The panel is at most 980 px wide. The strip is a seven-column grid of buttons at least 76 px tall, the chosen one filled with `--vt-primary`, today's number underlined, closed days muted. Names take 130 px (92 px at 600 px or less); hour columns are `minmax(2.25rem, 1fr)`, and 5.5rem when the day shows check-ins (a class on the grid). The bar is 26 px high inside a button that fills the row (at least 44 px). Role colours are the tokens of design D8. A flagged bar has a dashed `--vt-office` outline with a gap, so it shows on every colour. Buttons in the day's header have the page actions' size. Remove every rule nothing uses.
- [ ] **Step 5: Look at it.** Run the harness named in your dispatch at 360, 390, 720, 1024, 1280 and 1920 px for the admin and the viewer, with the side menu open and closed, on: a normal week, a closed day with shifts and check-ins, a day with two shifts of one person, flagged shifts, a one-hour shift and check-in, a long day with a long name. Drag to add and to resize with the mouse and check the request that is sent. Compare with the preview.
- [ ] **Step 6: Run** `npm test`. Expected: PASS.
- [ ] **Step 7: Commit** `The Schedule as a week strip with one coloured bar per shift`

### Task 3: Suites and docs

**Files:**
- Modify: `tests/browser.mjs` (the walk "A site coordinator schedules a volunteer, and the volunteer sees it"), `tests/database-seed.mjs`, `tools/admin/seed-cases.mjs` (one comment), `docs/developer/frontend.md`, `docs/developer/database.md`, `docs/roadmap.md`

- [ ] **Step 1: The browser walk.** `openSaturday` presses the day on the strip by its date. The shift is found by `title` or `aria-label`, not by text. The coverage checks become: no `.schedule-coverage` or `.schedule-gaps`, the shift's bar is one hour wider after the drag, and the strip's count for the day is "1 shift" in both windows. Step 8 presses Today first, because today may be closed.
- [ ] **Step 2: The seed suite.** `coverageRows` is gone from `src/`; the check that a Saturday hour has a gap keeps its meaning with a few lines in the test over `day.shifts[].counts` and `day.targets`.
- [ ] **Step 3: Docs.** `frontend.md`: the modules diagram, the live changes list, and the Schedule's section (the week, the reads and guards, colours, no coverage). `database.md`: the numbers are stored and returned, and no page uses them; the section on changing them by hand goes, since they have no effect. `roadmap.md` line 35: no coverage targets. Leave `docs/superpowers/` alone.
- [ ] **Step 4: Run** `npm test` and `node --check tests/browser.mjs tests/database-seed.mjs`. Expected: PASS.
- [ ] **Step 5: Commit** `Suites and docs follow the Schedule by week`
