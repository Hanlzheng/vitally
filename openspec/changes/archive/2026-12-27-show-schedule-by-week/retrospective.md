# Retrospective: show-schedule-by-week

> Written: 2026-12-27 (after verify passed)
> Commit range: `8517623..50fb586`
> Worktree: D:/dev/vitally-schedule-week

---

## 0. Evidence

- **Commit range**: `8517623..50fb586` (8 commits)
- **Diff size**: +2801 / -567 lines across 29 files; `src/` is +770 / -313 across 7 files
- **Tasks done**: 12/12
- **Active hours**: not measured
- **Subagent dispatches**: 3 implementers, 2 task reviews, 1 whole-branch review, 4 scoped re-reviews; Task 1 had two fix rounds, Task 2 one, and there was one final fix wave
- **New external dependencies**: none
- **Bugs encountered post-merge**: none yet (not merged)
- **OpenSpec validate state at archive**: 34 of 34 pass
- **Test coverage signal**: unit 3289 → 3348, story 61 → 61

---

## 1. Wins

- [evidence: brainstorm.md] The 25 functions that the preview leaves out were listed from the code before any edit. The whole-branch review found none lost.
- [evidence: runs 52186447857 and 52187696991] Both CI runs passed on their first attempt. Task 3 had run the changed browser steps on the in-memory store, for every weekday, before they reached CI.
- [evidence: design.md D8] Measuring the preview's colours showed that Reviewer and Intaker look the same with red-green colour blindness. A unit test now guards the new ones.
- [evidence: `50fb586`] The whole-branch review found that a failed read of the next open day opened the wrong week in silence.

## 2. Misses

- 🟡 [painful | evidence: `50fb586`] The plan itself said that a weekday with no answer is skipped. That rule and "one failed day" were each designed, but never together.
- 🟡 [painful | evidence: `af6c021`, `c0bf794`] Seven reads can fail while a drawer is open, which one read couldn't. The design didn't say where such a failure shows, and it took two rounds.
- 🟡 [painful | evidence: `0dbcca5`] The first width sweep used only "February 1 – 7". A week that spans two months scrolled the page on a phone.
- 🟡 [painful | evidence: `0dbcca5`] Bars drawn only with a background vanished in high-contrast mode. The old shifts had borders and text.
- 📌 [nit | evidence: plan.md] The plan's constraints barred any change to `season-settings-views.mjs`, where one comment had become untrue.

## 3. Plan deviations

| Plan task | What changed | Why |
|---|---|---|
| 1 | `nextOpenDate` returns null when a nearer weekday has no answer | The whole-branch review's finding |
| 1 | `scheduleSelect` also opens another week | The next open day can be in the next week |
| 1 | A failed day never speaks in an open drawer; its banner waits | Task 1's review |
| 2 | Up to 480 px the week's dates have their own line | They don't fit beside the arrows when the week spans two months, and the arrows stay in place |
| 2 | A high-contrast block and larger-text sizes | Task 2's review |

## 4. Skill / workflow compliance

| Skill | Used |
|---|---|
| superpowers:brainstorming | ✗ (below) |
| superpowers:writing-plans | ✓ |
| superpowers:using-git-worktrees | ✓ (the worktree was named in the request) |
| superpowers:subagent-driven-development | ✓ (one sub-step merged, below) |
| (transitive) superpowers:test-driven-development | ✓ |
| (transitive) superpowers:requesting-code-review | ✓ |
| superpowers:finishing-a-development-branch | ✓ (at the pull request) |

### Deliberately Skipped Skills

- **`superpowers:brainstorming`**
  - **What was skipped**: invoking the skill. `brainstorm.md` was written straight from the approved brief and preview.
  - **Why this cycle**: the skill asks questions and waits for approval of a design. The request said both files were approved and to ask only if something would be lost. Nothing was.
  - **How to prevent recurrence**: `CLAUDE.md trigger`: say that an approved brief with a preview may stand in for the brainstorm, with `brainstorm.md` recording the decisions.
- **`superpowers:subagent-driven-development`, Task 3's own review**
  - **What was skipped**: a separate review of Task 3. The whole-branch review was told to review it with extra care.
  - **Why this cycle**: the task (`0d744cb`) changed tests, docs and one comment, and the whole-branch review followed at once.
  - **How to prevent recurrence**: `scope-judgment rule`: a last task of only tests and docs may be reviewed with the whole branch.

The planning artifacts were not held for a second approval, for the same reason as the brainstorm.

### Ledger summary

**Rulings:**

1. No second approval of the plan.
2. The seven reads are outside the shared six-at-a-time limit, because the request says they start together.
3. Task 2 started while Task 1's re-review ran; its findings were fixed after.
4. Three small error-banner points were fixed although they were Minor.
5. `scheduleSelect` opens another week itself.
6. After a conflict whose re-read fails, the toast keeps the spec's sentence ("The schedule has been refreshed."). The banner beside it says the day couldn't be read.
7. Up to 480 px the week's dates have their own line, which the preview doesn't show.
8. Task 3 was reviewed with the whole branch.
9. The grid's sideways scroll still jumps back on a redraw, as on `main`.

**Deferred minor findings, not fixed:**

- Older than this change: a redraw moves the grid's sideways scroll back to the start. While a week loads, that can happen up to seven times.
- Older than this change: with text at 200 percent on a phone, a staff page's title runs under Check in.
- Below 308 px, Sunday drops to a second line of the strip. Strip days are 43 px wide at 360 px, and 89 px tall.

**Parked findings:**

- If the window regains focus while Try again is still reading, and the case list and that day both fail, the Schedule's banner doesn't come back after the list's error is dismissed. The day still says "Not loaded" and can be pressed.

## 5. Surprises

- Two reads of one date can end in four orders, and an older failure after a newer answer must be as silent as an older answer.
- A grid that depends on colour needs a high-contrast check of its own. Contrast ratios don't show it.

## 6. Promote candidates → long-term learning

- [ ] 🟡 **Sweep widths with the longest text a heading can hold** → **Promote to memory** (type: feedback)
  > **Why**: the sweep passed on "February 1 – 7" and the page scrolled on "November 30 – December 6".
  > **How to apply**: any width check of a screen with dates, names or counts.
- [ ] 🟡 **When something is drawn only with a background, check forced colours** → **Promote to memory** (type: feedback)
  > **Why**: the shifts vanished in Windows high contrast.
  > **How to apply**: bars, swatches, dots and selected states.
- [ ] 🟡 **When one read becomes several, write down what each partial failure looks like** → **Promote to memory** (type: feedback)
  > **Why**: a failure in an open drawer and a failed next open day were both missing from the design.
  > **How to apply**: in design.md, one line per surface that can be open while a read fails.

## Amended after review: the cleaner grid (2026-12-27)

- The first build kept every tag and time in view because the request said to keep every function. The approver found the grid too busy and wanted them one step away, in the tooltip and the drawer. "Keep it" did not mean "keep it in view", and asking which was meant would have saved a round.
- Stretching the hours to fit check-ins meets the wish for a phone fit: arriving eight minutes early adds a whole column. The narrowest hour had to be set for eight hours, not six.
- Tests of the drawn check-in bar ran only on weekends, when the story's site is open. The story now also looks at an open day of the week before.
