# Verification Report

**Change**: `keep-reviewer-through-corrections`
**Verified at**: `2026-12-27 17:30` (New York)
**Verifier**: Claude Opus 5.6 (controller), following `openspec instructions verify` by hand (the `openspec-verify-change` skill is not installed)

**Precheck:** 17 commits on the branch since `origin/main` (8517623), and 13 ticked tasks in `tasks.md` before this step. Both are above zero, so verify proceeds.

---

## 1. Structural Validation (`openspec validate --all --json`)

- [x] Every item returns `"valid": true`

```text
totals: items 34, passed 34, failed 0  (change 1/1, spec 33/33)
```

The only messages are "Requirement text is very long" warnings, on this change and on older specs.

---

## 2. Task Completion (`tasks.md`)

- [x] Every `- [ ]` is now `- [x]` (15 of 15). 5.2 and 5.3 were ticked with this report.

**The full CI run on the final code, `3a953b7`:** [run 52179237081](https://github.com/jin-yu-yang/vitally/actions/runs/52179237081). Every job passed on its first attempt. `main` (8517623) is merged into that commit.

| Job | Tests |
|---|---|
| `checks` | unit 3308/3308; `build:hant`, `build:fonts`, `build:intake` and `openspec validate --all` passed |
| `database` | 1159/1159 |
| `sign-in` | 34/34, and tax year 2026 4/4 |
| `story` (chrome-client) | 61/61 |
| `story` (firefox-client) | 61/61 |

- The 20 ms timer test in `tests/read-together.test.mjs` passed in both full CI runs. It failed once in a local run before any code change.
- An earlier full run also passed on its first attempt: [52175356232](https://github.com/jin-yu-yang/vitally/actions/runs/52175356232) on `57b1964`.
- **Failing first (database):** with the tests but no migration, 29 of 244 failed on the new behaviour ([52171060258](https://github.com/jin-yu-yang/vitally/actions/runs/52171060258)). With the migration, 637 of 637 passed ([52171420586](https://github.com/jin-yu-yang/vitally/actions/runs/52171420586)).
- **Not run locally:** the database, sign-in and story suites. This CI run stands in for them. The migration changes no existing rows, so CLAUDE.md's extra run on an existing stack does not apply. Nobody has rehearsed 074 on a database that already holds cases.
- **Story time:** the whole test file took 929 s and 1001 s. On `main` it took 970 s and 991 s. No test was removed or shortened (61 per leg on both).

**Screenshots from this run,** looked at: the reviewer's Overview (720 px) and Contacts (390 px) during corrections, and the case after approval (720 px). During corrections they show "Reviewer You", the findings and the read-only sentence, with no Log contact form, Edit or label button. After approval, both versions name the same reviewer, and the label button is back. No screenshot shows the case between the resubmission and the approval; the story's assertions cover that.

---

## 3. Delta Spec Sync State

| Capability | Sync state |
|---|---|
| `review-and-corrections` | ✗ needs sync |
| `case-lifecycle` | ✗ needs sync |
| `staff-case-work` | ✗ needs sync |
| `volunteer-workload` | ✗ needs sync |
| `volunteer-clearance` | ✗ needs sync |
| `case-labels` | ✗ needs sync |
| `local-seed-data` | ✗ needs sync |

Archive does the sync (CLAUDE.md lifecycle step 8). `/opsx:sync` was not run.

---

## 4. Design / Specs Coherence Spot Check

| Sample | Design | Spec and evidence | Gap |
|---|---|---|---|
| D1 | `reviewer_id` is kept | "The reviewer stays on the case through corrections"; `database-review.mjs` | none |
| D2 | back to the same reviewer; Pending review is a safety net | "A resubmitted case goes back to its reviewer" and "… waits for anyone when its reviewer can't take it"; four fallback states set up with `f.sql`; a two-connection test of the roster lock | none |
| D2, D8 | a save that takes the role or clearance is refused | scenario "The kept reviewer's role can't be taken away"; `database-volunteer-roster.mjs` expects `OPEN_WORK`; also Deactivate, removal and Start next season | none |
| D3 | one read-only rule in the RPCs | "The reviewer can read but not change a case in corrections"; the seven changes are refused, and a retry returns the stored result | none |
| D4 | reassigning changes only the case | `database-workload.mjs` | none |
| D5 | the Workload lists the case, uncounted | "The Workload counts what each volunteer is holding"; `volunteer-workload.test.mjs` | none |
| D6 | the withdrawal notice names the preparer | `case-lifecycle`; `database-hold.mjs`, `office-views.test.mjs` | none |
| D7 | the page follows the same rule | "The case page tells the reviewer why …"; `staff-views.test.mjs` and the story | see below |

**Drift warnings (not blocking):**
- D7 says one reason. The Documents tab and the shaded panel still give this reviewer the general "Only this case's current preparer can do this work." No control is offered there.
- Added without a line in the specs: asking for corrections clears what the reviewer had already typed in the approval form, so answers about version 1 don't reappear at version 2. It works in the window that asked. A second open window of the same reviewer, or a lost reply, keeps the typed answers.

---

## 5. Implementation Signal

- [x] No uncommitted code in the worktree
- [x] Every code commit is pushed

**Commit range:** `8517623..3a953b7`. Commits after `3a953b7` change only OpenSpec files.

**Migration number:** 074 was still free on `main`, and in the one open pull request, at 17:30.

---

## 6. Front-Door Routing Leak Detector (warning, not blocking)

- [x] This branch adds nothing under `docs/superpowers/`. The files already there are historical (CLAUDE.md).

---

## 7. Deferred Manual Dogfood vs Automated Test Equivalence

`plan.md` has no `[~]` rows.

---

## Overall Decision

- [ ] ✅ PASS
- [x] ⚠️ PASS WITH WARNINGS: the two notes in section 4. Neither blocks.
- [ ] ❌ FAIL

**Update 2026-12-28:** Hailey accepted both warnings. After this report, on the branch:
- `main` (5ad8cf4, with #336, #337 and #338) was merged in `b1cc1a5`. Its migrations end at 075, so this change's migration is now **076**. Where this report says 074, read 076. Only the number and the comments that carry it changed, and 074 and 075 on `main` re-create none of its seven functions.
- `cc98f54` fixes the reviewer's page: "Approve this review" covered the note below it by 7 px where the two buttons sit side by side. Measured in Chromium with the page's own renderer and stylesheet: the gap was -7 px at 720 and 1280 px, and is now 10 px at 390, 720 and 1280 px.
- `npm test`: 3416 of 3416. `build:hant -- --check` passed, and `build:intake` left nothing to commit.
- The CI run above is on the code before this merge. The full run on the final commit is linked in the pull request.

**Next, as written on 2026-12-27:** wait for Hailey. Then the retrospective, the archive and the pull request. 074 goes to the hosted database before the site is deployed.
