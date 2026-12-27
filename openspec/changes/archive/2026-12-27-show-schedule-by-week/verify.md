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
