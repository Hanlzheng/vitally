## Why

The Schedule shows one day at a time, so nobody can see a week without pressing Next six times. Each shift spells out its role and hours, which makes the grid too wide for a phone, and the Coverage row compares shifts with numbers that no page shows or sets any more. Hailey approved a simpler Schedule on 2026-12-25: the week on top, one day under it, and one coloured bar per shift.

## What Changes

**Moving about**
- From: one day, with ‹ Prev, Next › and Today
- To: a strip of seven days, each with its number of shifts or Closed, and the chosen day under it. ‹ and › move a week. When today is closed, the next open day opens
- Impact: non-breaking

**Shifts**
- From: a box with the role, the hours and the tags inside
- To: a bar in the role's colour, with one colour key. The role and hours are in the tooltip, the drawer and the screen-reader label, and so are its tags. The grid stretches to shifts outside site hours
- Impact: non-breaking; dragging and both drawers stay, and a check-in is a thin bar with no text

**Coverage**
- From: a Coverage row and "N of M hours have gaps"
- To: neither
- Impact: the stored numbers stay and Season settings still sends them, but no page uses them

**Buttons**
- Add shift and Add check-in move from the page header to the day's header.

**Reading**
- From: the open day is read on every move
- To: the week's seven days are read together, then only the days that change

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `volunteer-schedule`: the week strip, the bars and their colours, where tags and buttons are, what is re-read; no coverage row
- `season-settings`: the Schedule no longer counts against the targets
- `local-seed-data`: the seeded week no longer promises a gap in the coverage row
- `staff-page-layout`: the Schedule's actions are in the day's header

## Impact

Front end only: `src/schedule-views.mjs`, `src/volunteer-schedule.mjs`, `src/controller.mjs`, `src/supabase-store.mjs` (a live change to a shift or check-in now names its date), `src/app.mjs`, `src/styles.css`, tests, the browser suite and docs. No migration, RPC, Edge Function or dependency change.
