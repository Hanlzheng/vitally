# Retrospective: streamline-office-pages-and-lists

> Written: 2026-12-27 (after verify passed)
> Commit range: `805ec6c..80fbc3d`
> Worktree: D:/dev/vitally-ui-cleanup-2

---

## 0. Evidence

- **Commit range**: `805ec6c..80fbc3d` (21 commits)
- **Diff size**: +4192 / -1395 lines across 72 files; `src/` and `landing/` are +1654 / -1078 across 22 files
- **Tasks done**: 18/18
- **Active hours**: not measured
- **Subagent dispatches**: 9 implementers, 9 task reviews, 1 whole-branch review, 1 fix wave, 3 re-reviews; tasks 4, 5, 6 and 7 each had one fix round
- **New external dependencies**: none
- **Bugs encountered post-merge**: none yet (not merged)
- **OpenSpec validate state at archive**: 33 of 33 pass
- **Test coverage signal**: unit 3015 → 3086, sign-in 32 → 34, story 61 → 61

---

## 1. Wins

- [evidence: brainstorm.md] The list of 34 functions the preview leaves out was written before any edit. The whole-branch review found none lost.
- [evidence: runs 52019656368 and 52041696049] Both CI runs passed on their first attempt. Each task's report listed what the browser suites would need, and Task 9 tried most changed steps against the in-memory app first.
- [evidence: `ff5b199`] Task 4's review found that a save could overwrite a colleague's coverage numbers while a redraw was held. The numbers had just become invisible, so nobody would have noticed.
- [evidence: `34992a6`] Following where a searched name goes found an older leak: another account signing in to the same window inherited the last one's search.

## 2. Misses

- 🟡 [painful | evidence: `2e291d3`] The design said a whole Application ID always holds a digit. About 1 in 10 doesn't, and those searches would have been forgotten on a reload.
- 🟡 [painful | evidence: `5b7c424`] The compact Follow-ups row first hid the case's stage from sighted people, because the brief's list of what stays didn't name it.
- 🟡 [painful | evidence: `411cc9b`, `4193e27`] Two canonical scenarios this change made untrue had no delta (`client-intake`, `sign-in-accounts`). They were found by reviews, not by a search of the specs for the changed words.
- 📌 [nit | evidence: `5763bdc`] The My profile delta missed one heading.

## 3. Plan deviations

| Plan task | What changed | Why |
|---|---|---|
| 2 | The Posted updates list becomes short lines when its table doesn't fit | It was already cut off at 1280 px and below |
| 4 | The site hours form carries the revision it was drawn from | The hidden numbers and the revision must come from the same draw |
| 7 | Two older work board faults were fixed | The request's own checks: nothing cut off, no sideways scroll |
| 8 | Added after the plan was written | Hailey's eighth addition |
| 9 | Pressing a Volunteers tab moves the keyboard before the list is read | A late answer took it out of an open menu |

## 4. Skill / workflow compliance

| Skill | Used |
|---|---|
| superpowers:brainstorming | ✓ |
| superpowers:writing-plans | ✓ |
| superpowers:using-git-worktrees | ✓ (the worktree was named in the request) |
| superpowers:subagent-driven-development | ✓ (one sub-step skipped, below) |
| (transitive) superpowers:test-driven-development | ✓ |
| (transitive) superpowers:requesting-code-review | ✓ |
| superpowers:finishing-a-development-branch | ✓ (at the pull request) |

### Deliberately Skipped Skills

- **`superpowers:subagent-driven-development`, the scoped re-review of a fix round**
  - **What was skipped**: a separate re-review of Task 5's and Task 6's fix rounds. The controller read both diffs instead.
  - **Why this cycle**: both reviews had already approved the task, and the rounds held only Minor findings (`b8ca783`, 19 lines of source; `2e291d3`, 15 lines). The skill's loop starts at Important.
  - **How to prevent recurrence**: `scope-judgment rule`: minors fixed by choice are read by the controller and covered by the whole-branch review, as here.

The planning artifacts were not held for a second approval: the brief and the preview were already approved, and the request was to carry on to the pull request.

### Ledger summary

**Rulings:**

1. No second approval of the plan.
2. No 简体/繁體 folding in the name search: a name typed in one isn't found by the other.
3. A task's review ran while the next implementer worked; its fixes waited for that commit.
4. At the very bottom of a staff page the footer pushes the side menu up under the training strip. Kept, and the spec says so.
5. The Posted updates list keeps the full page width.
6. Enter in an update's Title saves a draft and never posts, through a first Save draft button nobody sees.
7. Links inside a sentence aren't held to 44 px.
8. On a phone, My profile's labels go above their controls.
9. The Roster's Cleared line has no field name in a stacked row.
10. The Volunteers tabs are 44 px tall on a phone, on Workload too.
11. A whole Application ID in the work board's search is kept over a reload, digit or not. A name never is.
12. The compact Follow-ups row shows the stage in words, left out when it repeats the tag.
13. The two older work board faults were fixed here.

**Deferred minor findings, not fixed:**

- The landing page's strip repeats the app's height and colours; no test keeps them in step.
- In an update, two addresses joined by a comma without a space make one dead link, `https://name@host` is a link, and an address with a malformed host still links. Only admins write updates, and the address is shown in full.
- Older than this change: the links card on Season settings saves at the revision in memory, not the one it was drawn from. Its values are visible.
- Older than this change, read in the code and not reproduced: site hours typed and left unsaved may come back on a newer form.
- Older than this change: the Workload table scrolls sideways in its box on a phone and has small targets; the reviewer's corrections notice on the case page has pale text.
- If someone enlarges only the text on a narrow phone, the end of the strip is cut with an ellipsis.

**Parked findings:** none.

## 5. Surprises

- A number that is hidden but still sent needs more care than one on screen: nobody can notice it change.
- Playwright's WebKit pressed the hidden first button on Enter, though the whole-branch review expected it to skip it. The button is now rendered and clipped anyway, because real Safari wasn't tried.

## 6. Promote candidates → long-term learning

- [ ] 🟡 **Search every canonical spec for the words and controls a change replaces** → **Promote to memory** (type: feedback)
  > **Why**: two scenarios in untouched capabilities went stale and only reviews caught them.
  > **How to apply**: when writing delta specs, and again before archive.
- [ ] 🟡 **When a compact view hides something the full view shows, treat it as removed** → **Promote to memory** (type: feedback)
  > **Why**: the stage vanished from Follow-ups on a phone because the brief's keep list didn't name it.
  > **How to apply**: any layout that shows less on a narrow screen.
