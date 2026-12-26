# Verification Report

**Change**: `open-cases-at-once`
**Verified at**: `2026-12-26 17:40` (New York)
**Verifier**: Claude Opus 5.6 (controller), following `openspec instructions verify` by hand (the `openspec-verify-change` skill is not installed)

**Precheck:** 20 commits on the branch since `origin/main` (805ec6c), and 10 ticked tasks in `tasks.md`. Both are above zero, so verify proceeds.

---

## 1. Structural Validation (`openspec validate --all --json`)

- [x] Every item returns `"valid": true`

```text
totals: items 33, passed 33, failed 0  (change 1/1, spec 32/32)
```

The only messages are "Requirement text is very long" warnings.

---

## 2. Task Completion (`tasks.md`)

- [x] Every `- [ ]` is now `- [x]` (10 of 10).

**Checks on the final code, `2504fa6`:**

| Check | Where | Result |
|---|---|---|
| `ci.yml`: checks, database, sign-in, story (chrome-client), story (firefox-client) | [run 52017121812](https://github.com/jin-yu-yang/vitally/actions/runs/52017121812) | every job passed on its first attempt |
| `npm test` | local, on `86f9462` | 3217/3217 (3015 before) |

An earlier full run also passed on its first attempt: [52014080450](https://github.com/jin-yu-yang/vitally/actions/runs/52014080450) on `dad91ac`, before the final review's fixes. Commits after `2504fa6` change only OpenSpec files.

The local database, sign-in and browser suites were not run: the CI run stands in for them. There is no migration.

**The story** took 719 s (Chrome client) and 662 s (Firefox client); the limit is 900 s. It still has 61 tests. The new steps are in "a case page asks before dropping a half-typed note", outside the story's limit; that test takes 31 to 32 s of its 300 s.

**Screenshots** from run 52017121812: the opening page at 390 and 1280 px, and a sample of the story's (a case being prepared and an office case at 720 px, the Work board at 390 px). The hint text under "Request this document" and "Resolve this task" touches the button; #329 recorded that as already on `main`.

**Time, measured** with the real store and a fake client that takes 100 ms per read (not the hosted database):

| | `main` (805ec6c) | this change |
|---|---|---|
| Opening a case, 24 reads | 2.69 s | 0.76 s |
| The case list, 12 reads | 1.30 s | 0.55 s |
| Opening a case just after ten live changes to the case held before | 2.6 s | 1.1 s |

**The points Hailey added at approval:**

| Point | Evidence |
|---|---|
| A row's action goes to the pressed row, for every row action | `runRowAction` (Claim, Claim review, Send a reminder) and `readInPlace` (every dialog a Follow-ups row opens); controller tests in both answer orders; step 10 of the browser test, on the real database |
| Does `main` have the bug? | Yes. `main`'s controller was driven with held reads, not in a browser. A dialog opened from row A, followed by opening B, sends its action for B. Claim, Claim review and Send a reminder went to B only when both answers arrived in the same tick |
| "The list" is the one the person came from, or home when there is none | `leaveGoneCase` and its tests; a reload still goes home |
| The limit of six is one named constant, with the reason | `READS_AT_ONCE` in `src/read-together.mjs` |
| One failed or slow read never blocks the others | "a failed read frees its place and the others finish", "a read that never answers holds one place only" and "a read that never answers gives its place up" in `tests/read-together.test.mjs` |

---

## 3. Delta Spec Sync State

| Capability | Sync state | Notes |
|---|---|---|
| `staff-case-work` | ✗ needs sync | added and modified requirements |

Archive does the sync (CLAUDE.md lifecycle step 8). `/opsx:sync` was not run.

---

## 4. Design / Specs Coherence Spot Check

| Sample | Design | Spec | Gap |
|---|---|---|---|
| D2, D3 | each open is a run; a late refresh can't cross cases | "The last choice wins" | none |
| D6, D7, D8a | six at once, today's first error, shared re-reads | "A case and the case list are read a few reads at a time" | none |
| D9 | a row's action carries its own case | "A row's action goes to the row's case" | none |

**Drift warnings:** none. The spec gained three points during apply: a row action's failure stays until the person acts, nothing shows after sign-out, and a burst of changes shares its re-reads.

---

## 5. Implementation Signal

- [x] No uncommitted code in the worktree
- [x] Every code commit is pushed

**Commit range:** `805ec6c..2504fa6`

---

## 6. Front-Door Routing Leak Detector (warning, not blocking)

- [x] This branch adds nothing under `docs/superpowers/`. The files already there are historical (CLAUDE.md).

---

## 7. Deferred Manual Dogfood vs Automated Test Equivalence

`plan.md` has no `[~]` rows. What a real screen reader says was not checked; the browser test checks the text and place of the status element.

---

## Overall Decision

- [x] ✅ PASS
- [ ] ⚠️ PASS WITH WARNINGS
- [ ] ❌ FAIL

**Next:** retrospective, archive, then the pull request.
