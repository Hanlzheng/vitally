# Verification Report

**Change**: `add-training-cases`
**Verified at**: `2027-01-01 01:50` (New York)
**Verifier**: Claude Code (Opus 5.6), with the numbered checks done directly; `openspec-verify-change` is not installed

## 1. Structural Validation (`openspec validate --all --json`)

- [x] Every item is `"valid": true`

36 items, 36 passed, 0 failed (35 specs, 1 change). There are length warnings on a few long requirements, in this change and in older specs.

## 2. Task Completion (`tasks.md`)

- [x] Every task is checked: 15 of 15

## 3. Delta Spec Sync State

| Capability | State | Note |
|---|---|---|
| `training-cases` | ✗ Needs sync | New capability, 8 added requirements. Archive creates it. |

## 4. Design / Specs Coherence Spot Check

| Design | Spec | Gap |
|---|---|---|
| D1, target fixed in code | "The command runs only on the training project in season 2027" | none |
| D3, how a copy is chosen | "Copies differ and are repeatable" | none |
| D4, receipts, changed answers, set-aside copies | "Running again never duplicates or deletes" | none; both were updated together in 2f612b2d |
| D5, labels and documents before screening | "A copy is ready to claim" | none |
| D6, banned accounts | "Practice staff cannot sign in" | none |
| D7, CSV | "The command writes a CSV for the papers" | none |
| D8, read-only dry run | "A dry run unless asked to write" | none |

Drift: none. The final review found a real test for every scenario. Three details have no test of their own: that no connection is opened after a refused target (shown by the order of the code), season 2028 (same comparison as 2026), and the CSV's printed path and git-ignore rule (checked by hand with `git check-ignore`).

## 5. Implementation Signal

- [x] Nothing uncommitted except this file and the retrospective
- [x] Every commit is pushed

**Commits**: `8ac9870d..ba957254`. 25 files before this report, and none under `src/`, `supabase/` or `package.json`.

**Checks**

| Check | Result |
|---|---|
| `npm test`, locally on ba957254 | 3801 passed, 0 failed |
| [Full CI run on ba957254](https://github.com/Hanlzheng/vitally/actions/runs/53099133211) | `checks`, `database`, `sign-in` and both `story` legs passed, with no re-run. It stands in for the local database suite: 1288 tests, 1286 passed, 0 failed, 2 skipped. The two are existing check-in tests (`tests/database-check-in.mjs`) that skip themselves early in the New York day. |
| [Full CI run on 3b8d4e75](https://github.com/Hanlzheng/vitally/actions/runs/53097767567), before the last wording fixes | all jobs passed |

- **Not needed:** the browser story and the sign-in suite, because nothing a browser shows or does has changed. They ran as part of CI and passed. The story's screenshots were not reviewed.
- **No local database run:** there is no migration, so the empty database in CI is enough.
- **Not run:** the command against the hosted project. Only Hailey runs it. The command line past the target check has therefore only been read, and her dry run will be its first execution.

## 6. Front-Door Routing Leak Detector

- [x] `docs/superpowers/specs/` holds only documents from before the schema. This change adds nothing there.

## 7. Deferred Manual Dogfood vs Automated Test Equivalence

`plan.md` has no `[~]` rows.

## Overall Decision

- [x] ✅ PASS

**Next step**: retrospective, then archive.
