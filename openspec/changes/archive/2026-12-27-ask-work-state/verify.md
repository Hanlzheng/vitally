# Verification Report

**Change**: `ask-work-state`
**Verified at**: `2026-12-27 17:44` (New York)
**Verifier**: Claude Opus 5.6 (controller), following `openspec instructions verify` by hand (the `openspec-verify-change` skill is not installed)

**Precheck:** 10 commits on the branch since it left `main`, and 13 ticked tasks in `tasks.md` when verify started. Both are above zero, so verify proceeds.

---

## 1. Structural Validation (`openspec validate --all --json`)

- [x] Every item is valid

```text
34 items; invalid: none
```

This change has two "Requirement text is very long" warnings, both in `client-intake`: the work-states requirement and the bank-account requirement.

---

## 2. Task Completion (`tasks.md`)

- [ ] Every `- [ ]` is now `- [x]`: 14 of 15.

| Task | Why it is open | Blocks archive? |
|---|---|---|
| 6.3 Before the PR: merge `main`, regenerate the migration, write the PR body | Hailey asked to stop before the PR | The merge and the regenerated migration come before archive; the PR body comes last |

**Checks on the final code, `7ae9b5e`:**

| Check | Where | Result |
|---|---|---|
| `ci.yml`: checks, database, sign-in (with "Tax year 2026 intake and drafts"), story (chrome-client), story (firefox-client) | [run 52180637716](https://github.com/jin-yu-yang/vitally/actions/runs/52180637716) | every job passed on its first attempt |

The commit that adds this report changes only `verify.md` and `tasks.md`. The local database, sign-in and story suites were not run (no local Docker here): the CI run stands in for them. This change adds a catalogue migration that changes no existing case rows, so CI's empty database covers it.

Two earlier runs: the quick database run [52177343718](https://github.com/jin-yu-yang/vitally/actions/runs/52177343718) passed on `9811c26`. The full run [52178580160](https://github.com/jin-yu-yang/vitally/actions/runs/52178580160) on `f168b8d` passed checks, sign-in and database; its story jobs were cancelled because the final run replaced it.

**Test counts**, against `main`'s run on `af37a77`, where this branch started ([52170899070](https://github.com/jin-yu-yang/vitally/actions/runs/52170899070)):

| Suite | Before | After |
|---|---|---|
| Unit | 3288 | 3304 |
| Database | 1142 | 1144 |
| Sign-in | 34 | 34 |
| Tax year 2026 | 4 | 4 (more steps in the same tests) |
| Story | 61 | 61 |

**The story's main phase** took 754 s (chrome-client) and 668 s (firefox-client). `main` took 701 s and 704 s. The limit is 900 s.

**Screenshots reviewed:** a sample of 8 of the run's 184, from both browser orders: the client's senior page, summary, review page, step list, and Chinese intake and review pages, and the staff's intake answers. The story runs in tax year 2025, so they show that neither new question appears there. No CI screenshot shows the new questions.

**The new questions on a phone:** rendered with this branch's code and stylesheet at 390 px, outside the app, in installed Chrome: standard English, standard 简体 and senior 繁體, for a married client. Wording matches design D8, long options wrap, and nothing scrolls sideways.

---

## 3. Delta Spec Sync State

| Capability | Sync state | Notes |
|---|---|---|
| `client-intake` | ✗ needs sync | 8 added requirements, 1 modified |
| `draft-13614c` | ✗ needs sync | 1 added |
| `season-export` | ✗ needs sync | 1 added |
| `staff-case-work` | ✗ needs sync | 1 added |

Archive does the sync (CLAUDE.md lifecycle step 8). `/opsx:sync` was not run.

---

## 4. Design / Specs Coherence Spot Check

| Sample | design.md | specs | Gap |
|---|---|---|---|
| A remote worker chooses both states | D8, Risks | `client-intake`, "A remote worker is asked for both states" | none |
| When the bank question shows | D3's table | `client-intake`, "The bank-account answer follows the refund and payment choices" | none; the same nine cases are tested in the browser code and the database |
| A preference, not permission to debit | D8 hint | `client-intake`, "The bank-account answer is a preference, not permission to debit" | none; the full English and 简体 text is pinned in both versions |
| Never printed on the 13614-C | D5 | `draft-13614c`, "PCDC's own questions never print on the draft" | none; tested in three languages |
| "Not sure" beside a state is flagged | D6 | `staff-case-work`, "Staff see PCDC's own questions with the other intake answers" | none |

**Drift warnings:** none. The canonical specs' statements about "Not sure" lines, the refund and payment choices and account numbers were searched, and none becomes untrue.

---

## 5. Implementation Signal

- [x] No unstaged files in the worktree, apart from this report and its `tasks.md` tick
- [x] Every commit is pushed

**Commit range**: `af37a77..7ae9b5e`

Every task had its own review, and the whole branch had a final review. It found no defect in the product code. Its findings about tests were fixed in `0db79af` and reviewed again.

---

## 6. Front-Door Routing Leak Detector (warning, non-blocking)

- [x] The eight files in `docs/superpowers/specs/` predate the schema. This change adds and edits nothing under `docs/superpowers/`.

---

## 7. Deferred Manual Dogfood vs Automated Test Equivalence

`plan.md` has no `[~]` rows.

---

## Overall Decision

- [x] ⚠️ PASS WITH WARNINGS:
  - **Migration number.** 074 is also used by `keep-reviewer-through-corrections` and `republish-and-delete-updates`. If either merges first, this branch's migration must be regenerated, and the number changed in `docs/setup.md`, `docs/developer/README.md` and `docs/developer/database.md`.
  - **`main` has moved** by one commit (`8517623`, landing page text). It is not merged here yet.

**Next step**: when Hailey says so, retrospective, merge `main`, archive, then the pull request.

---

## Update, 2026-12-27, after Hailey's review

- **Wording:** the 简体 joint tips, standard and senior, now quote 「没有工作」. The 繁體 text and the catalogue migration were made again (`3ad178d`): `074_intake_catalogue_d585155e.sql` replaces `074_intake_catalogue_3d3fc0ed.sql`. Hailey approved the rest of the Chinese.
- **`main` is merged** (`6b0f8cd`), so that warning is settled. It ends at 073, so 074 is still the next free number. The number warning stays until this merges.
- **Task 6.3 is done:** 15 of 15.
- **Checks on `6b0f8cd`, locally:** `npm test` 3305 pass, 0 fail; `build:hant -- --check` and `build:fonts -- --check` pass; `build:intake` leaves nothing to commit; `openspec validate --all` 34 passed.
- **Full CI:** the run cited above was on the code before this wording fix. The pull request's own run covers the final commit, and the pull request links it.
