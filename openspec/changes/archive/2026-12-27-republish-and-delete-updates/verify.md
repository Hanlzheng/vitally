# Verification Report

**Change**: `republish-and-delete-updates`
**Verified at**: 2026-12-27
**Verifier**: Claude Code, with the numbered checks done directly (`openspec-verify-change` is not installed here)

## 1. Structural validation

- [x] `npx openspec validate --all`: 34 passed, 0 failed. The warnings are about long requirement texts, most of them older than this change.

## 2. Task completion

- [x] Every task up to 6.2 is done. 6.3, the Purpose line of the canonical spec, can only be done while archiving, and is part of that commit. It doesn't block the archive.

## 3. Delta spec sync state

| Capability | State | Note |
|---|---|---|
| `posted-updates` | Needs sync | Archive merges it |
| `volunteer-roster` | Needs sync | Archive merges it |
| `volunteer-clearance` | Needs sync | Added after the final review; archive merges it |

## 4. Design and specs

| Decision | Specs | Covered by | Gap |
|---|---|---|---|
| D1, D2: who may do what, Publish again counts as new | "Updates move between draft, posted and unpublished, and can be deleted" | `tests/database-posted-updates.mjs` | None |
| D3, D4: a record without text, readable for 10 minutes | "A deleted update leaves a record without its text" | the same file, `tests/database-catalog.mjs` | None |
| D4: nothing readable, and both actions refused, while paused | the scenarios "While the service is paused" and "Delete and Publish again while the service is paused" | `tests/database-pause-service.mjs` | None |
| D5: a read that meets a delete | "Opening the panel marks its updates read…" | the race test, tied to its blocker with `pg_blocking_pids` | None |
| D6, D7: the confirmations | "Unpublish, Publish again and Delete need a confirmation" | `tests/update-views.test.mjs`, `tests/controller.test.mjs`, the browser test | None |
| D8: usable at 390 px, no sideways scroll | "The Posted updates table…" | the browser test at 390 and 1440 px | None |
| D9: the season export holds no updates | "A deleted update leaves a record without its text" | read in the code: the export has no reference to updates | No test of its own |

**Beyond the first plan**, now in the specs: the revision is checked again when a confirmation is pressed, for Unpublish too, and the table's Post refuses a row that changed since it was drawn.

## 5. Implementation signal

- [x] The code is committed and pushed: `8517623..04edad2` (with `main` merged in 66202a6).

Checks on 04edad2:

| Check | Result |
|---|---|
| `npm test` | 3316 pass, 0 fail (3289 on `main`) |
| Full CI, [run 52182872556](https://github.com/jin-yu-yang/vitally/actions/runs/52182872556) | checks, database, sign-in (with tax year 2026) and both story legs: all pass. The Chrome-client leg passed on a second try |
| `database-quick`, [run 52182596004](https://github.com/jin-yu-yang/vitally/actions/runs/52182596004) | 36 of 36 |
| Story length | 676 s in the Firefox-client leg; the limit is 900 s |
| Screenshots | The table and both dialogs, looked at in 390 and 1280 px in run [52178227870](https://github.com/jin-yu-yang/vitally/actions/runs/52178227870); only one word of the Delete dialog changed since |

The story's Chrome-client leg first failed before any test: a port the database needs was already in use on the runner (`0.0.0.0:57322: address already in use`).

This CI run stands in for the local database, sign-in and browser suites. No Docker or local stack was used. The archive changes only files under `openspec/`; full CI runs again on the final commit and is linked in the pull request.

**The migration and the site as it is now:** 074 changes no existing row, signature or answer key, so `main`'s site keeps working on it. The final review checked this by reading; no suite runs the old site on the new database.

## 6. Front-door routing

- [x] The files in `docs/superpowers/specs/` are the historical ones. This change added none.

## 7. Deferred manual checks

None in `plan.md`.

## Overall decision

- [x] ✅ PASS
- [ ] ⚠️ PASS WITH WARNINGS
- [ ] ❌ FAIL

**Next**: retrospective, archive, full CI on the final commit, pull request.
