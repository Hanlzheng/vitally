# Retrospective: ask-work-state

> Written: 2026-12-27 (after verify passed)
> Commit range: `af37a77..6b0f8cd`; the archive commit follows
> Worktree: D:/dev/vitally-work-state (branch `ask-work-state`)

---

## 0. Evidence

- **Commit range:** `af37a77..6b0f8cd` (13 commits with the merge of `main`, without `main`'s own `8517623`)
- **Diff size:** +1750 / -79 lines across 38 files; +976 / -79 across 27 without the planning files, and about half of that is tests
- **Tasks done:** 15/15 in `tasks.md`
- **Active hours:** about 1 hour 15 minutes from the planning commit to verify, CI included; the wording fix, merge and archive came after Hailey's review
- **Subagent dispatches:** 16: 6 implementers, 6 task reviewers, 1 whole-branch reviewer, 1 fixer, 2 re-reviewers. One implementer was resumed for fixes
- **New external dependencies:** none
- **Bugs encountered post-merge:** none yet; the change is not merged
- **OpenSpec validate state at archive:** pass (34/34 before archive)
- **Test coverage signal:** `npm test` 3305 on the merged branch, 16 of them new. Two new database tests. No test was removed

Commit chain, in order:

```
ea247c4 Plan
7e19a0b Task 1: OR in a show-if line
58e1728 Task 2: the questions
2f7cd3f Task 3: off the 13614-C draft
ab36704 Task 4: staff view and export
9811c26 Task 5: database tests
f168b8d, e77fed7 Task 6: browser test and guide, then its review's fixes
0db79af Final review's fixes (tests only)
7ae9b5e, aefb7af Ticks and verify
3ad178d Hailey's wording fix, and the migration made again
6b0f8cd Merge of main
```

---

## 1. Wins

- [evidence: `brainstorm.md`, `2f7cd3f`] Reading the draft code before proposing showed that "Not sure" answers print in Additional Comments. "It has no box on the form" would not have kept these answers off the 13614-C.
- [evidence: `plan.md`, Tasks 1 and 2] The new catalogue text was built on a trial before the plan was final, so the four existing tests that had to change were known in advance.
- [evidence: run 52180637716] Every CI job passed on the first attempt, including browser steps written without a browser to run them in.
- [evidence: `e77fed7`, `tests/support/flattened-draft.mjs`] The implementer noticed that the planned draft check would have read nothing and passed, and changed it to read the text drawn on the page.
- [evidence: Hailey's review of the planning files] The remote-work tip was corrected before any code: both states, and the preparer decides.

## 2. Misses

- 🟡 [painful | evidence: `plan.md` Task 6, `f168b8d`] The plan checked Additional Comments through a form field. In a flattened draft the comments are drawn on the page, so the check could never have failed.
- 🟡 [painful | evidence: `9811c26`] The plan missed that a new required question breaks an existing season-2027 case in `tests/database-intake.mjs`.
- 📌 [nit | evidence: `3ad178d`] The joint tips quoted a choice with “ ”, while the rest of the site uses 「」. Hailey caught it in review. One pair of quotes meant a new catalogue hash and a new migration.
- 📌 [nit | evidence: `e77fed7`] The migration count appears in three documents, and the first pass left them stale.
- 📌 [nit | evidence: runs 52178580160 and 52180637716] A full CI run was started before the final review, then replaced and cancelled.

### Ledger summary

| Entry | Decision | Cost if wrong |
|---|---|---|
| Ruling: Task 7 step 3 (the pull request) not done during apply | Hailey asked to stop before it | none; done as lifecycle step 9 |
| Ruling: Task 5 also edited `tests/database-intake.mjs` | the new required questions would have broken that case | none; the full database job checks it |
| Ruling: Task 6 changed files beyond its list: the shared PDF text reader, two test files, `docs/setup.md` and `docs/developer/README.md` | the comments are drawn on the page, and the counts were stale | a small test-helper refactor |
| Ruling: the browser test's `inc_self_employed_prior_loss` answer became "not sure" | each draft has a real comment line to compare with | one changed test answer |
| Ruling: the final fix wave was tests only, and took everything except the rule-inside-OR test | no question uses a rule or a tip with OR | one untested parser path |
| Ruling: the final reviewer's set-aside points stay as designed (below) | design D1, D7 and the Migration Plan settle them | a design change later |
| Ruling: `verify.md` committed after the CI run it cites | a report can't be in the commit it reports on | one more CI run |

No finding was parked. Deferred minor findings:

| Finding | Outcome |
|---|---|
| Task 1: no test for a named rule inside OR, or OR in a tip's show-if | **Left for later** |
| Task 2: a comment in `sample-data.test.mjs` and a test title in `intake-build.test.mjs` were unclear | Fixed in `0db79af` |
| Task 4: no staff check of "Yes" for the bank question, no export check of `work_states_other` | Fixed in `0db79af` |
| Task 5: a test helper shared its name with a different one | Fixed in `0db79af` |

Set aside as designed:
- The database accepts "Did not work" beside a state. The form can't send that.
- Fill on a 2025 draft stores the new fictional answers without showing them.
- Between the hosted migration and the merge, a 2026 client who submits is told an answer is missing. The gap must be short.
- The state list is PCDC's to confirm.

## 3. Plan deviations

| Plan task | What changed | Why |
|---|---|---|
| 5 | `tests/database-intake.mjs` edited too | A season-2027 case needed the two answers |
| 6 | The draft check reads drawn text, through a shared helper; three documents' counts | See Misses |
| Final | One test-only fix round | The whole-branch review found the no-debit hint not fully pinned, and small gaps |
| After verify | 「没有工作」 in the joint tips; catalogue migration made again, still 074 | Hailey's review |

Existing tests changed, none removed: the catalogue, fictional-answer and draft tests that list every question, and `tests/draft-pdf.test.mjs`, whose PDF text reader moved to `tests/support/`.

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
  - **What was skipped**: loading the skill. The worktree exists.
  - **Why this cycle**: Hailey's request named the worktree `D:/dev/vitally-work-state` and the branch, so it held the planning files before apply started.
  - **How to prevent recurrence**: one-off. Apply normally makes the worktree. Here the request put that step first.

## 5. Surprises

- An answer to a question with no box on the 13614-C can still print there, through the "Not sure" lines.
- "Not sure" inside a question with several choices was never flagged for staff. No earlier question had that shape.
- The database and the browser already understood OR in a show-if. Only the question documents had no way to write it.
- The story runs in tax year 2025, so its screenshots never show a question that starts in 2026.

## 6. Promote candidates → long-term learning

- [ ] 🟡 **A check that something is absent must first find something that is present** → **Promote to memory** (type: feedback)
  > **Why**: the planned draft check read a field that a flattened PDF doesn't have, so "the answer isn't there" would always have passed.
  > **How to apply**: when a test asserts that text doesn't appear, also assert in the same read that a known line does.

- [ ] 📌 **Chinese text quotes a choice with 「」** → **One-off** for now
  > **Why**: Hailey asked for it in review, as the rest of the site does.
  > **How to apply**: when 简体 text names a button or a choice; search the existing wording before drafting.
