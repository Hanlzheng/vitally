# Retrospective: keep-reviewer-through-corrections

> Written: 2026-12-28 (after verify passed)
> Commit range: `5389c40..cc98f54`
> Worktree: `D:/dev/vitally-keep-reviewer`

## 0. Evidence

- **Commits**: 18 of this change, plus two merges of `main` (`eaa976a`, `b1cc1a5`)
- **Diff**: 36 files, +1586 / -118 without `openspec/`
- **Tasks**: 15 of 15
- **Active time**: from the plan commit to verify, about 1 h 45 min on 2026-12-27; the merge, the CSS fix and the close-out on 2026-12-28
- **Subagents**: 5 implementers (one resumed once) and 7 reviews
- **New dependencies**: none
- **Bugs after the merge**: not merged yet
- **OpenSpec validate**: 34 passed, 0 failed
- **Tests**: 3416 unit tests with `main` merged. In the CI run on `3a953b7`: 1159 database tests, 61 story tests per leg. No test was removed; tests that expected a second claim were converted.

Main commits:

```
f1e4bd6 Plan
856477c Database tests, failing
840952d The migration
d345559 Deactivate, Start next season and the roster lock race
dbf0c85 The case page is read-only for the reviewer
8fdcd27 Workload and the withdrawal notice
57b1964 The story and the docs
a8e8df0 Final review fixes
ff34e15 Verify
b1cc1a5 Merge main; the migration becomes 076
cc98f54 "Approve this review" no longer covers the note
```

## 1. Wins

- **The database tests were seen failing first**, in CI: 29 of 244 on `856477c`, then 637 of 637 with the migration (`840952d`).
- **One rule covers every edit.** `reads_only` sits in `works_on_case`, so labels and four case actions needed no change of their own. `limit-case-visibility` can extend the same function.
- **The final review found stale approval answers.** Keeping the reviewer meant that answers typed for version 1 could refill the approval of version 2. Fixed in `a8e8df0`.
- **Renumbering was mechanical.** Every changed SQL line carried the migration's number, and a unit test that reads the file by name would have failed on a missed rename.

## 2. Misses

- 🟡 [`a8e8df0`] The plan listed the places that read `reviewer_id`, but not what the browser keeps for a reviewer who stays on the page. The approval drafts were found only in the final review.
- 🟡 [`d345559`] Design D8 says each unchanged guard gets a test. The task brief left out Deactivate and Start next season, so they came in a second round.
- 📌 [`cc98f54`] The reviewer's approval form has no screenshot in the story, so CI never showed the button covering the note. The fault is older than this change.
- 📌 [`b1cc1a5`] The migration's number was in 24 files, most of them comments. A second change held 074 at the same time, and its pull request merged first.

## 3. Plan deviations

| Plan task | What changed | Why |
|---|---|---|
| 1 | Tests for Deactivate, Start next season and the roster lock race | Design D8, and the task review |
| 1 | The spec scenario on a removed role is about a volunteer who already lacks it | `OPEN_WORK` refuses the save it described; Hailey asked |
| 2 | The contact details card shows the read-only sentence too | The spec says the page tells why |
| 4 | Approval drafts are dropped after Ask for corrections | Final review |
| 4 | `frontend.md`, `architecture.md`, `production-roadmap.md` and `docs/developer/README.md` | They described the old hand-off, or give the number of migrations |
| all | Migration 076, planned as 074 | `main` took 074 and 075 |
| after verify | The CSS fix in `cc98f54` | Hailey's request |

## 4. Skill / workflow compliance

| Skill | Used |
|---|---|
| superpowers:brainstorming | ✓ |
| superpowers:writing-plans | ✓ |
| superpowers:using-git-worktrees | ✓ |
| superpowers:subagent-driven-development | ✓ |
| (transitive) superpowers:test-driven-development | ✓ for the database and the page. The story's new checks and the extra tests in `d345559` were not seen failing |
| (transitive) superpowers:requesting-code-review | ✓ |
| superpowers:finishing-a-development-branch | ✓ (push and pull request, after the archive) |

### Summary of the ledger

**Rulings**
- Use 074 and recheck before the pull request. It became 076.
- Subagents push only to this change's branch.
- "A role removed while holding a case" was reworded.
- Deactivate and Start next season get their own tests.
- The board tab test went to Task 2, because no brief named it.
- The contact details card shows the read-only sentence.
- `main` was merged before the final review and the final CI run.
- Approval drafts are dropped after `REQUEST_CORRECTIONS`. A reviewer may have to retype a few fields.
- `design.md` gained what the old site shows between the migration and the deploy.
- The small findings below were left, as none gives wrong behaviour.

**Parked findings**: none.

**Left as they are**
- The Documents tab and the shaded panel give this reviewer the general reason, not the corrections sentence. Accepted by Hailey.
- A second window of the same reviewer, or a lost reply to Ask for corrections, keeps the typed approval answers. Accepted by Hailey.
- The preparer drawer says "reviewing this case" for a reviewer who is waiting.
- A comment in `volunteer-workload.mjs` is not re-wrapped.
- No test shows that a reviewer who also has `receive_documents` can still record a received document during corrections.
- A half-typed contact that is no longer on the page can still count in "Leave without saving?".
- The story doesn't check that the Overview's edit controls are absent. Unit tests do.

**Fixed in `a8e8df0`**: the untested toast, the narrow read-only check in `staff-views.test.mjs`, and three passages in `database.md` and `frontend.md`.

**Also noted**: `tests/read-together.test.mjs` has a 20 ms timer that failed once locally before any code change. It has passed in every run since. Some commits by a Sonnet subagent carry an Opus trailer.

## 5. Surprises

- The fallback to Pending review can't be reached through the app: `OPEN_WORK` refuses to take the role, the clearance or the account from a reviewer who holds a case. It remains a safety net.
- Margins in a flex row stretch the other button: the second button's bottom margin made the first one 12 px taller.

## 6. Promote candidates → long-term learning

- [ ] 🟡 **When someone keeps a case they used to lose, check what the browser still holds for them** → **Promote to memory** (type: feedback)
  > **Why**: leaving the case used to clear the reviewer's drafts. Staying brought version 1's answers back at version 2.
  > **How to apply**: in the design, list form drafts and open panels beside the database readers of the changed column.
- [ ] 📌 **Each "nothing to change here, but it gets a test" line in a design goes into a task brief** → **Promote to memory** (type: feedback)
  > **Why**: D8 promised tests that no brief asked for.
  > **How to apply**: when writing the plan, match every design decision to a task step.
