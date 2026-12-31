# Verification Report

**Change**: `add-client-folder-link`
**Verified at**: `2026-12-31 00:20` (New York)
**Verifier**: Claude Opus 5.6 (controller), following `openspec instructions verify` by hand (the `openspec-verify-change` skill is not installed)

**Precheck:** 22 commits on the branch since `origin/main` (dfada702), and 12 ticked tasks in `tasks.md` before this step. Both are above zero, so verify proceeds.

---

## 1. Structural Validation (`openspec validate --all --json`)

- [x] Every item is `"valid": true`: 35 items, 35 passed, 0 failed

---

## 2. Task Completion (`tasks.md`)

- [x] Every `- [ ]` is now `- [x]` (16 of 16). 5.1 to 5.4 were ticked with this report.

**The full CI run on the final code, `70609c3b`:** [run 52903717567](https://github.com/Hanlzheng/vitally/actions/runs/52903717567). Every job passed on its first attempt. The one commit after it, `f17f69f6`, corrects a number in `docs/setup.md`.

| Job | This branch | `main` (dfada702, [run 52795206645](https://github.com/Hanlzheng/vitally/actions/runs/52795206645)) |
|---|---|---|
| `checks`: unit | 3768/3768 | 3717 |
| `database`: suite | 1254/1254 | 1220 |
| `database`: the screens by role | in the suite | 9, run twice as steps of their own (at 077, then at 078) |
| `sign-in` | 34/34, and tax year 2026 4/4 | 34 and 4 |
| `story` (chrome-client) | 63/63 | 62 |
| `story` (firefox-client) | 63/63 | 62 |

- `checks` also passed `build:hant`, `build:fonts`, `build:intake` and `openspec validate --all`.
- **Tests that moved:** the 9 checks of `tests/rollout-case-visibility.mjs` are now `tests/database-screens-by-role.mjs`, in the normal suite. Only the run against 077 without 078 is gone. The hosted database is past it, and this site needs 079.
- **Failing first (database):** [52883956216](https://github.com/Hanlzheng/vitally/actions/runs/52883956216) (34 of 130 fail, no migration yet), then 239/239 in [52884350040](https://github.com/Hanlzheng/vitally/actions/runs/52884350040).
- **Earlier full runs:** [52891070195](https://github.com/Hanlzheng/vitally/actions/runs/52891070195) and [52893953726](https://github.com/Hanlzheng/vitally/actions/runs/52893953726) failed in both story legs, in the new browser test only: first its check expected undefined where the helper gives null, then its setup had staff answer a document request that only the client may answer. [52896620194](https://github.com/Hanlzheng/vitally/actions/runs/52896620194) and [52899584882](https://github.com/Hanlzheng/vitally/actions/runs/52899584882) passed.
- **Not run locally:** the database, sign-in and story suites. This CI run stands in for them. 079 changes no existing rows, so CLAUDE.md's extra run on an existing stack does not apply.
- **Story time** (limit 900 s): 763 s and 750 s, against 799 s and 690 s on `main`. The new test is outside the story and takes 50 s. No test was removed or shortened.

**Screenshots looked at.** From this run: the office's form with a link (Firefox, 1280) and the cleared link that is still shown (Chrome 390, Firefox 1280). From runs 52896620194 and 52899584882, with the same layout: the office's form empty (720), refused (1280), with a link (390), finished and hidden (720), finished and shown (390); the preparer's panel with a link (1280) and finished (390). The implementer opened nine more. Not every picture was opened. Nothing is cut off, and the panel is first in Documents.

---

## 3. Delta Spec Sync State

| Capability | Sync state |
|---|---|
| `client-folder-link` (new) | ✗ needs sync |
| `case-visibility` | ✗ needs sync |
| `client-document-onedrive-upload` | ✗ needs sync |
| `volunteer-clearance` | ✗ needs sync |

Archive does the sync (CLAUDE.md lifecycle step 8). `/opsx:sync` was not run.

---

## 4. Design / Specs Coherence Spot Check

| Sample | Design | Spec and evidence | Gap |
|---|---|---|---|
| D1 | one access table, no policy, no grant, no check on `url` | "The history says who changed the link, and never the address"; `database-catalog.mjs` and the search for the address in `database-client-folder.mjs` | none |
| D4 | one list of hosts, in the database | "Only OneDrive and SharePoint links are accepted" | none |
| D7 | the panel and its form | "The case page shows the client folder first in Documents"; unit tests and the browser test | none |
| D9 | the two-state CI steps go | the checks run in the normal suite | none |

**Drift warnings (not blocking):**
- During apply, the page changed in three places, and design D7 and the spec follow: the note "The case's preparer and reviewer can open this link." is left out on a finished case, where it was false; a cleared link that is still shown says "The preparer and reviewer will see a link you save here."; Save link with nothing to save shows the "Paste a…" sentence.

---

## 5. Implementation Signal

- [x] No uncommitted code in the worktree
- [x] Every code commit is pushed

**Commit range:** `dfada702..f17f69f6`. Commits after it change only OpenSpec files.

**Migration number:** 079 is free on `main` (which ends at 078) and in the open pull requests.

---

## 6. Front-Door Routing Leak Detector (warning, not blocking)

- [x] This branch adds nothing under `docs/superpowers/`. The files already there are historical (CLAUDE.md).

---

## 7. Deferred Manual Dogfood vs Automated Test Equivalence

`plan.md` has no `[~]` rows.

---

## Overall Decision

- [ ] ✅ PASS
- [x] ⚠️ PASS WITH WARNINGS: the notes in section 4. None blocks.
- [ ] ❌ FAIL

**Next:** the retrospective, the archive and the pull request.
