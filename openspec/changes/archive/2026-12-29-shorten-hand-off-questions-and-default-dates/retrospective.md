# Retrospective: shorten-hand-off-questions-and-default-dates

> Written: 2026-12-29 (after verify passed)
> Commit range: `80ef2ce..a40c61e`
> Worktree: `D:/dev/vitally-hand-off-labels`

## 0. Evidence

- **Commits**: 10 of this change up to a40c61e, plus #340's own commit (this branch started from its branch) and a merge of `main`
- **Diff**: 13 files, +230 / -72 without `openspec/`
- **Tasks**: 12 of 12
- **Subagents**: 4 implementers (the last for the fix wave) and 5 reviews
- **New dependencies**: none
- **OpenSpec validate**: 34 passed, 0 failed
- **Tests**: 3426 unit tests (3416 on `main`), and new checks in one phase of the story. No test was removed.
- **CI**: [run 52586982416](https://github.com/Hanlzheng/vitally/actions/runs/52586982416), every job passed the first time

## 1. Wins

- **Drawing the dates as the inputs' values (D1) needed no change to the draft code.** The unsaved-input check, the groups that reopen and the leave dialog worked as they were (`e54444e`).
- **The plan's tests were tried in a scratch copy before the approval.** No task review found an Important issue, and the new story steps passed in their first CI run.
- **Hailey's review of the plan added a case I had not described**: a go-over contact logged while the form is open. It is now in the specs, with a test (D9).
- **The plan caught a check that would have passed for nothing.** A source check in `tests/shell.test.mjs` looked for a line this change removes (`e54444e`).

## 2. Misses

- 📌 [`be18e56`] The refusals table in `plan.md` had stray marks where code marks belonged. Found while reading the plan for apply, before anyone worked from it.
- 📌 [`f7e053a`] The plan's tests left three read-only labels and the "Date" label unchecked. The task review noticed.
- 📌 [`f7e053a`] The first text in `frontend.md` left out that a go-over contact comes before today's date.
- 📌 The story takes no picture of the preparer form or of the two starting dates, so the CI pictures alone could not show them (`verify.md`, section 5).

## 3. Plan deviations

| Plan task | What changed | Why |
|---|---|---|
| 4, step 2 | The merge of `main` was done before apply | #340 was merged first, and Hailey asked for it |
| 4, step 4 | Four extra pictures from a scratch page | The story's pictures don't show those states |
| After 4 | A small fix wave: four assertions, two wordings, one risk in the design | Final review |

## 4. Skill / workflow compliance

| Skill | Used |
|---|---|
| superpowers:brainstorming | ✓ |
| superpowers:writing-plans | ✓ |
| superpowers:using-git-worktrees | ✓ (the worktree made for the plan) |
| superpowers:subagent-driven-development | ✓ |
| (transitive) superpowers:test-driven-development | ✓ for the unit tests. The story's new steps were not seen failing: it runs only in CI |
| (transitive) superpowers:requesting-code-review | ✓ |
| superpowers:finishing-a-development-branch | ✓ (push and pull request, after the archive) |

### Summary of the ledger

**Rulings**
- The merge of `main` done before apply counts as the plan's step.
- Small findings 1 to 3 below stay as they are.
- An untouched starting date moves on a day if the page redraws after midnight. It is in the design's risks, with no code change.
- The points the final reviewer set aside stay set aside: the short labels on their own, "Date completed in TaxSlayer" using the browser's date, keeping a starting date that isn't right, debit dates on weekends or holidays, the refusal about state forgiveness, and other sentences that say "with the client".

**Parked findings**: none.

**Small findings left as they are**
1. `returnToSigning` in `case-actions.mjs` still counts a debit date alone as a filled group, while `group()` does not. The screen can't produce that.
2. The demo's auto-fill leaves the State debit date at a week from today on the reviewer form.
3. In the test about unsaved input, two of the assertions follow from the date being the drawn value.

**Small findings fixed** in `f7e053a`: the three read-only labels, the "Date" label, the go-over contact in `frontend.md`, and a comment in `form-values.mjs`.

## 5. Surprises

- A starting debit date would have made every untouched Exit Form group fail with "choose E-file or Paper". Found while planning (D3).
- GitHub now calls the repository `Hanlzheng/vitally`. The old address still works.

## 6. Promote candidates → long-term learning

- [ ] 📌 **A change to a form's look needs a picture that shows it** → **One-off** (recorded here)
  > **Why**: the story's pictures did not show the preparer form or the starting dates.
  > **How to apply**: when a plan says "review the screenshots", check first which picture shows the changed state, and plan one if none does.
