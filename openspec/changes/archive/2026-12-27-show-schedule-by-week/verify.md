# Verification Report

**Change**: `show-schedule-by-week`
**Verified at**: `2026-12-27 23:50`
**Verifier**: Claude Opus 5.6 (controller), following `openspec instructions verify` by hand (the `openspec-verify-change` skill is not installed)

**Precheck:** 8 commits on the branch since `origin/main`, and 12 ticked tasks in `tasks.md`.

---

## 1. Structural Validation (`openspec validate --all`)

- [x] Every item is valid

```text
Totals: 34 passed, 0 failed (34 items)
```

The only messages are "Requirement text is very long" warnings.

---

## 2. Task Completion (`tasks.md`)

- [x] Every `- [ ]` is now `- [x]`.

**Checks on the final code, `50fb586`:**

| Check | Where | Result |
|---|---|---|
| `ci.yml`: checks, database, sign-in (with "Tax year 2026 intake and drafts"), story (chrome-client), story (firefox-client) | [run 52187696991](https://github.com/jin-yu-yang/vitally/actions/runs/52187696991) | every job passed on its first attempt |
| `npm test` | locally | 3348 passed |

An earlier run, [52186447857](https://github.com/jin-yu-yang/vitally/actions/runs/52186447857) on `0d744cb`, also passed on its first attempt.

The local database, sign-in and story suites were not run (no local Docker here): the CI run on this commit stands in for them. No file under `supabase/` changed, and no client text changed.

**Test counts**, against `main`'s run on `8517623` ([52177389106](https://github.com/jin-yu-yang/vitally/actions/runs/52177389106)):

| Suite | Before | After |
|---|---|---|
| Unit | 3289 | 3348 |
| Database | 1142 | 1142 |
| Sign-in | 34 | 34 |
| Tax year 2026 | 4 | 4 |
| Story | 61 | 61 |

Three unit tests were removed: the two for `coverageRows` and the one for `gapHeader`, whose code is gone.

**The story's main phase** took 705 s (chrome-client) and 682 s (firefox-client). `main` took 678 s and 723 s. The limit is 900 s.

**Story screenshots reviewed:** `schedule-day-admin` and `schedule-day-preparer` at 390 and 720 px. They are the same files in both runs.

**On an in-memory store with fictional data:** 15 cases at 320 to 1920 px, side menu open and closed, as admin and volunteer. No sideways page scroll, nothing cut off, and every control in the Schedule's panel at least 44 px tall at 800 px or less. Also checked: weeks that span two months, text at 200 percent, forced colours in light and dark, and dragging to add and to resize with a mouse at 390 and 1280 px in Chromium. Not tried: a real phone, and dragging by touch.

---

## 3. Delta Spec Sync State

| Capability | Sync state | Notes |
|---|---|---|
| `volunteer-schedule` | ✗ needs sync | 2 renamed, 1 removed, 7 modified, 3 added |
| `season-settings`, `local-seed-data`, `staff-page-layout` | ✗ needs sync | 1 modified each |

Archive does the sync (CLAUDE.md lifecycle step 8). The Purpose of `volunteer-schedule` names the coverage row; a delta can't change it, so it is corrected by hand in the archive commit.

---

## 4. Design / Specs Coherence Spot Check

| Sample | design.md | specs | Gap |
|---|---|---|---|
| Late answers | D3 | "The week's days are read together" | none |
| A nearer day that can't be read | D5 | "A nearer day can't be read" | both corrected in `50fb586` |
| Role colours | D8 | "Role colours can be told apart" | none |
| Stored coverage numbers | D11 | "The day read says what each shift counts toward", `season-settings` | none |

**Drift warnings:** none.

---

## 5. Implementation Signal

- [x] No unstaged files in the worktree, apart from this report and the ticked tasks
- [x] Every commit is pushed

**Commit range**: `8517623..50fb586`

---

## 6. Front-Door Routing Leak Detector (warning, non-blocking)

- [x] The files in `docs/superpowers/specs/` predate the schema. This change adds and edits nothing under `docs/superpowers/`.

---

## 7. Deferred Manual Dogfood vs Automated Test Equivalence

`plan.md` has no `[~]` rows.

---

## Overall Decision

- [x] ✅ PASS

**Next step**: retrospective, archive, then the pull request.

## Amended after review: the cleaner grid (design D12, 2026-12-27)

Verified again on `7e05d8c`, the last commit that changes code or tests. The change was already archived, so its artifacts and the canonical specs were edited together, by hand.

| Check | Where | Result |
|---|---|---|
| `ci.yml`: checks, database, sign-in (with "Tax year 2026 intake and drafts"), story (both legs) | [run 52203146008](https://github.com/jin-yu-yang/vitally/actions/runs/52203146008) | every job passed on its first attempt |
| `npm test` | locally, on `04501b1`, before a wait in the browser story changed | 3353 passed |
| `openspec validate --all` | locally | 33 passed, 0 failed |

An earlier run, [52200823467](https://github.com/jin-yu-yang/vitally/actions/runs/52200823467) on `04501b1`, failed in both story legs: a new test step pressed the sidebar's toggle while the sidebar was reopening by itself, and closed it. The step now waits. No page code changed for it.

Counts are 3353 unit, 1142 database, 34 sign-in, 4 for tax year 2026 and 61 story. No test was removed; the ones for the tags, the box by the name, the wide hours and the growing check-in bar were rewritten, because that code is gone. The story's main phase took 668 s and 680 s.

On an in-memory store with fictional data: 11 widths from 320 to 1920 px with no sideways page scroll. A 10 am to 4 pm day with check-ins from 9:52 am to 4:08 pm (eight hours shown) fits at 390 px without scrolling; at 360 px its box scrolls 30 px. The sample day has a shift at 7 am and one until 5 pm (ten hours), and its box scrolls 60 px at 390 px. Drags into closed hours sent nothing and said why. Forced colours checked. Not tried: a real phone, and dragging by touch.

An independent review of the range found six minor points. Five are fixed. The sixth, a fallback that would write a check-in's times on the grid, can't be reached, because the hours always hold every check-in.
