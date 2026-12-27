# Retrospective: open-cases-at-once

> Written: 2026-12-26 (after verify passed)
> Commit range: `805ec6c..2504fa6` for the code; OpenSpec commits follow
> Worktree: D:/dev/vitally-open-case-fast (branch `open-case-fast`)

---

## 0. Evidence

- **Commit range:** `805ec6c..2504fa6` (19 commits)
- **Diff size:** about +4270 / -313 lines across 22 files, planning files included; more than half is tests
- **Tasks done:** 10/10 in `tasks.md`
- **Active hours:** about 2 hours 45 minutes from the planning commit to verify, CI included
- **Subagent dispatches:** 12: 6 implementers (one for the final fixes), 5 task reviewers, 1 whole-branch reviewer. Several were resumed for fixes and re-reviews
- **New external dependencies:** none
- **Bugs encountered post-merge:** none yet; the change is not merged
- **OpenSpec validate state at archive:** pass (33/33 at verify)
- **Test coverage signal:** `npm test` went from 3015 to 3217. No test was removed; the ones changed are listed under Plan deviations

Commit chain, in order (planning commits left out):

```
6a5e5df Plan
8dd5be4, 9773fe7 Task 1: reads together
fd7676a, f0d79f2, 17701b8 Task 2: the controller opens the page first
5250360, c30da6b, 9c381eb, d43eb67 Task 3: a row's own case
ccb9ef5 Task 4: the opening page
6164e63 Task 5: browser test and guide
86f9462 Final review's fixes
```

---

## 1. Wins

- [evidence: `verify.md` section 2] Opening a case takes 0.76 s instead of 2.69 s at 100 ms per read, and the page shows before any read.
- [evidence: `tests/controller.test.mjs`, step 10 of the browser test] Hailey's point at approval changed the design from "stop the action" to "send it for the pressed row". Checking it showed that `main` really sends some row actions to the wrong case.
- [evidence: runs 52014080450 and 52017121812] The browser steps were written without a browser to run them in, and passed in CI the first time.
- [evidence: `86f9462`] The whole-branch review measured opening a case during a burst of live changes, which no task's tests did, and found it slower than `main`.

## 2. Misses

- 🟡 [painful | evidence: design D6, `86f9462`] The shared limit of six was judged for many windows, not for one window's own re-reads. Ten live changes made the next open take 4.9 s, against 2.6 s on `main`, until the final fix.
- 🟡 [painful | evidence: `c30da6b`, `9c381eb`] The fix for a lost failure message first spread to pages this change doesn't touch (308 lines in `controller.mjs`), and had to be cut back to 124.
- 🟡 [painful | evidence: `5250360`, `d43eb67`] Naming the case in a row action's error put a client's name on the sign-in screen when the action failed after sign-out. Review caught it before any push.
- 📌 [nit | evidence: `6164e63`] The plan said `capture()` shoots at 1280 px. It shoots at 720 and 390, so the test takes the 1280 one itself.

### Ledger summary

| Entry | Decision | Cost if wrong |
|---|---|---|
| Ruling: use the worktree made at Hailey's request | already isolated | none |
| Ruling: planning files edited after approval, before their commit | for Hailey's three points | compare `6a5e5df` |
| Ruling: the access checks also take a place among the six | the limit stays a hard bound | none at rest |
| Ruling: a read gives its place up after 10 s (not in the plan) | hung requests can't stall every later read | on a very slow link more than six may run |
| Ruling: A refused while B failed to open: A's named error shows, Try again reopens B. With an unknown outcome, Try again resends A | one error is shown at a time | a confusing button in a rare case |
| Ruling: a read for a dialog that ends after the person moved on is silent | the spec over design D2, since corrected | a failed read for a dialog goes unsaid |
| Ruling: a row action's failure stays until the person acts, and a claimed case doesn't open over one | nothing pressed is lost silently | one extra click |
| Ruling: a second pressed action's failure replaces the first | as on `main`; a retry queue was too much code | two failures at once lose the first's Try again |
| Ruling: a shared re-read waits at most 10 s for a hung one | later re-reads of that case can't be blocked for good | two re-reads at once in that case |
| Ruling: three of the final review's minor points left for later (the first three below) | keep `controller.mjs` small for UI cleanup Change 2 | about 0.8 s with no spinner after Claim, as on `main` |

Left for later, all small:
- A row's button shows no spinner while its case is first read; a second press is ignored meanwhile.
- A claim reads the claimed case twice, once for its revision and once to open it.
- `selectCase` and `readInPlace` could share their "still there" check, and the bookkeeping for a refresh that fails while a case opens could be simpler.
- No spinner when the row's case is already held and an earlier error was showing.
- A contact write from before a sign-out can free the next session's buttons early.
- The lists' own Try again goes when a case arrives and the lists never loaded; the next focus reads them.
- If the list arrives while a case opens, a screen reader can hear the sentence twice.
- The progress pointer also covers disabled buttons.
- Parked: an unknown outcome of an action on the case page itself can be replaced by a refresh's error; typing in Add a case or a failed shaded-section save clears a row action's failure.

## 3. Plan deviations

| Plan task | What changed | Why |
|---|---|---|
| 1 | A 10-second limit on holding a place; the checks count towards six | Review: hung requests would stall the store |
| 2 | More callers check which case they hold; Try again also covers lists that never loaded | Review: a late answer could wipe or replace another case's error |
| 3 | A row action's failure is protected; nothing shows after sign-out | Review |
| 5 | Two unclaimed cases instead of one | A claim sent to the wrong case can then be seen |
| Final | Re-reads of the open case and of the list share one further read | The whole-branch review's measurement |

Existing tests changed, none removed: "switching cases switches the tax year", the `reconcileAnswers` tests' return value, one on which draw takes the keyboard when a case is gone, and source-text checks in `tests/shell.test.mjs`.

## 4. Skill / workflow compliance

| Skill | Used |
|---|---|
| superpowers:brainstorming | ✓ |
| superpowers:writing-plans | ✓ |
| superpowers:using-git-worktrees | ✗ |
| superpowers:subagent-driven-development | ✓ |
| (transitive) superpowers:test-driven-development | ✓ |
| (transitive) superpowers:requesting-code-review | ✓ |
| superpowers:finishing-a-development-branch | ✓ (next step; the choice, a pull request, is already made) |

### Deliberately Skipped Skills

- **`superpowers:using-git-worktrees`**
  - **What was skipped**: loading the skill. The worktree itself was made with `git worktree add`.
  - **Why this cycle**: Hailey's first message asked for the worktree `D:/dev/vitally-open-case-fast`, so it held the plan before apply started.
  - **How to prevent recurrence**: one-off. Apply normally makes the worktree. Here the request put that step first.

## 5. Surprises

- One action writes several watched rows, and each row's event re-read the whole open case. On `main` nobody noticed, because those reads never shared a limit with anything.
- On `main`, the wrong-case risk was mostly in the dialogs opened from Follow-ups rows, not in Claim.
- The database client retries a failed read three times over about 7 seconds before the page can say that a case couldn't open.

## 6. Promote candidates → long-term learning

- [ ] 🟡 **A shared limit needs a test with the app's own background work running** → **Promote to memory** (type: feedback)
  > **Why**: the six-read limit was faster at rest and slower than `main` in a burst of live changes; only the last review measured it.
  > **How to apply**: when a change adds a queue or a limit, measure with live updates arriving, not only at rest.

- [ ] 📌 **A fix round's brief should name the files and pages it may touch** → **One-off** for now
  > **Why**: "one rule, in one place" became edits on eight unrelated pages.
  > **How to apply**: when sending review findings to an implementer in a shared file, give the boundary with the rule.
