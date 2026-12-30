# Verification Report

**Change**: `limit-case-visibility`
**Verified at**: `2026-12-29 23:50` (New York)
**Verifier**: Claude Opus 5.6 (controller), following `openspec instructions verify` by hand (the `openspec-verify-change` skill is not installed)

**Precheck:** 59 commits on the branch since `origin/main` (02eeaa5), and 22 ticked tasks in `tasks.md` before this step. Both are above zero, so verify proceeds.

---

## 1. Structural Validation (`openspec validate --all --json`)

- [x] Every item passes

```text
totals: items 34, passed 34, failed 0  (change 1/1, spec 33/33)
```

---

## 2. Task Completion (`tasks.md`)

- [x] Every `- [ ]` is now `- [x]` (26 of 26). 7.1 to 7.4 were ticked with this report.

**The full CI run on the final code, `533da784`:** [run 52678981636](https://github.com/Hanlzheng/vitally/actions/runs/52678981636). Every job passed on its first attempt. `main` (02eeaa5) is merged into that commit.

| Job | This branch | `main` (02eeaa5, [run 52637095278](https://github.com/Hanlzheng/vitally/actions/runs/52637095278)) |
|---|---|---|
| `checks`: unit | 3717/3717 | 3426 |
| `database`: site against 077 only, then 077 and 078 | 9/9 and 9/9 | not there |
| `database`: suite | 1220/1220 | 1174 |
| `sign-in` | 34/34, and tax year 2026 4/4 | 34 and 4 |
| `story` (chrome-client) | 62/62 | 61 |
| `story` (firefox-client) | 62/62 | 61 |

- `checks` also passed `build:hant`, `build:fonts`, `build:intake` and `openspec validate --all`.
- **A full run failed on the commit before the last fix:** [52672368777](https://github.com/Hanlzheng/vitally/actions/runs/52672368777) on `221e3967`, in `database` only (1217 of 1219). It was a real deadlock (40P01) between two test files running in parallel. Start next season locks cases, then help requests; the tests' own raw insert of a help request took them in the other order. It was not re-run. A test that forces the collision failed first ([52677558644](https://github.com/Hanlzheng/vitally/actions/runs/52677558644)) and passes with the fix ([52678206284](https://github.com/Hanlzheng/vitally/actions/runs/52678206284)). Only test code changed. 077, 078 and the functions they call were read again for the same order: none has it.
- **Failing first (database):** 077 [52446214348](https://github.com/Hanlzheng/vitally/actions/runs/52446214348), then 108/108 [52450305755](https://github.com/Hanlzheng/vitally/actions/runs/52450305755). 078 [52500137255](https://github.com/Hanlzheng/vitally/actions/runs/52500137255), then 1216/1216 [52534599248](https://github.com/Hanlzheng/vitally/actions/runs/52534599248). The final review's fixes [52669810384](https://github.com/Hanlzheng/vitally/actions/runs/52669810384), then 203/203 [52670666462](https://github.com/Hanlzheng/vitally/actions/runs/52670666462).
- **Not run locally:** the database, sign-in and story suites. This CI run stands in for them. 077 and 078 change no existing rows, so CLAUDE.md's extra run on an existing stack does not apply. Nobody has rehearsed them on a database that already holds cases.
- **Story time** (limit 900 s): 795 s and 686 s, against 745 s and 694 s on `main`. The whole file: 1181 s and 1025 s, against 1058 s and 989 s. No test was removed or shortened. "case visibility" is a test of its own, outside the story.

**Screenshots looked at.** From this run: the Unclaimed tab after a colleague's claim (1280), the case lost while open (390), a client who left the documents list (390), the Log contact drawer (720), Find a client (390), the last document recorded (390), the helped case (1280) and Follow-ups after resolving (390). From run [52671405849](https://github.com/Hanlzheng/vitally/actions/runs/52671405849), with the same site code apart from comments: the Unclaimed tab before (390, 1280), the case lost (1280), the corrected row (1280), two clients waiting (390), the recorded document and the helped case (720), and the greeter's empty board (1280). They show what the specs ask for. On the full-page pictures of a scrolled page, the menu button sits over the text; it is a fixed button, not part of this change.

---

## 3. Delta Spec Sync State

| Capability | Sync state |
|---|---|
| `case-visibility` (new) | ✗ needs sync |
| `case-labels` | ✗ needs sync |
| `case-lifecycle` | ✗ needs sync |
| `review-and-corrections` | ✗ needs sync |
| `season-rollover` | ✗ needs sync |
| `staff-case-work` | ✗ needs sync |
| `staff-page-layout` | ✗ needs sync |
| `staff-workspaces` | ✗ needs sync |
| `volunteer-clearance` | ✗ needs sync |
| `volunteer-workload` | ✗ needs sync |

Archive does the sync (CLAUDE.md lifecycle step 8). `/opsx:sync` was not run. Every MODIFIED requirement exists by that name in today's canonical specs.

---

## 4. Design / Specs Coherence Spot Check

| Sample | Design | Spec and evidence | Gap |
|---|---|---|---|
| D1 | one helper pair for policies and RPCs | "Every case-data policy and callable function uses the shared rule"; the catalog test classifies each one | none |
| D2 | decided after the lock and the receipt | "Access follows the current holder at once", "A repeated action still returns its result after access ended"; two-connection tests in `database-case-visibility.mjs` | none |
| D3 | five read functions, allowed fields only | "Volunteers see a short list of waiting cases" and the three Intaker requirements; tests compare the exact keys | none |
| D4 | a signal without case data | "Screens learn that access changed without learning about the case"; `database-realtime.mjs` | see below |
| D5, D9 | the new site works before and after 078 | 9/9 in both states in CI | none |
| D6 | losing a case closes its page | "Losing or gaining effective Admin …"; unit tests and the browser test | none |
| D7 | finished cases are read-only | "Finished cases are read-only for their volunteers" | none |
| D8 | the help request's holder reads and logs | "Whoever claims a help request reads its case until it is resolved"; the browser test | none |
| D10 | tabs "Preparation" and "Review" | "The work board shows a volunteer's own cases and the waiting ones" | none |

**Drift warnings (not blocking):**
- During apply, the delta specs were corrected to match the approved plan in three places: the hold's origin in the documents answer, and Follow-ups and the no-side note going by "sees every case". Two older `staff-case-work` scenarios were reworded, because a volunteer can't open an unclaimed case any more. "Losing Admin" and "Waiting N days" were reworded too.
- Two scenarios have no full end-to-end test: "The next season" is not run through the real Start next season function, and "Documents asked for…" is covered in part.
- Signal ids are sequential, so a subscriber could estimate how many signals other workspaces send. They carry no case data.

---

## 5. Implementation Signal

- [x] No uncommitted code in the worktree
- [x] Every code commit is pushed

**Commit range:** `02eeaa5..533da784`. Commits after `533da784` change only OpenSpec files.

**Migration numbers:** 077 and 078 were still free on `main` at 23:50, and no pull request was open.

---

## 6. Front-Door Routing Leak Detector (warning, not blocking)

- [x] This branch adds nothing under `docs/superpowers/`. The files already there are historical (CLAUDE.md).

---

## 7. Deferred Manual Dogfood vs Automated Test Equivalence

`plan.md` has no `[~]` rows.

---

## Follow-ups (task 7.4)

- "My cases" is already described in #110. Nothing was posted there.
- After 078 is on the hosted database, remove the two-state step from CI.
- Before the hosted deploy, check that 076 is there. The order is 077, then the site, then 078. A page left open across 078 shows an empty Unclaimed tab until it is reloaded.
- Smaller known limits:
  - The tabs are 13 px too wide at 360 px with three 3-digit counts, and 15 px at 320 px with 2-digit counts.
  - One failing side list can hold back a volunteer's own cases.
  - The controller's error and retry code is hard to follow and would gain from a refactor of its own.

---

## Overall Decision

- [ ] ✅ PASS
- [x] ⚠️ PASS WITH WARNINGS: the notes in section 4. None blocks.
- [ ] ❌ FAIL

**Next:** wait for Hailey. Then the retrospective, the archive and the pull request.
