# Retrospective: republish-and-delete-updates

> Written: 2026-12-27 (after verify passed)
> Commit range: `5389c40..04edad2`
> Worktree: `D:/dev/vitally-updates-republish`

## 0. Evidence

- **Commits**: 16 of this change, plus a merge of `main`
- **Diff**: 25 files, +1672 / -95 without `openspec/`
- **Tasks**: 13 of 14 at this point; 6.3 is part of the archive commit
- **Subagents**: 6 implementers (one resumed twice) and 8 reviews
- **New dependencies**: none
- **OpenSpec validate**: 34 passed, 0 failed
- **Tests**: 3316 unit tests; 10 new database tests and 3 on the pause; 2 new steps in the browser test. No test was removed; three assertions that an update can't be deleted or posted again were turned round.

## 1. Wins

- **The question "who tells the open windows?" was asked in the design.** Realtime doesn't announce deletes here, so the short record in `update_deletions` does two jobs. It worked in the first browser run (step 8d, `4b8fd80`).
- **The migration passed its first database run**, 182 of 182, race test included (`2006a4a`).
- **The reviews found what the tests didn't.** Both serious findings came from reading the code (section 2).

## 2. Misses

- 🟡 [`2fb5efd`] The design checked the revision when a dialog is drawn, not when its button is pressed. State is updated well before the screen, so "Delete draft" could have deleted an update another admin had just posted.
- 🟡 [`c965f3d`] Widening what `POST` may do made the old Post button riskier: it could have republished an update that had been posted and unpublished meanwhile. The database refused that before, and the plan didn't look at the callers that relied on the refusal.
- 📌 [`725407a`] The planned width was measured with small numbers. With three-digit audiences the table scrolled sideways by a few pixels.
- 📌 [`c580db5`] The plan missed that `volunteer-clearance` lists the ungated tables and the dialogs, so its delta came late.

## 3. Plan deviations

| Plan task | What changed | Why |
|---|---|---|
| 1 | Pause tests added before the start | Hailey's review of the plan |
| 2, 3 | Reads of the table and of the feed are ordered | A late answer could show a deleted update again |
| 3 | The revision is checked at confirm, for Unpublish too | Task review |
| 3 | Post refuses a row that has changed | Final review |
| 3 | `src/role-gates.mjs` | An existing test wants every dialog classified |
| 4 | Pictures at 1280 px, and a check of the column layout at 1440 px | Hailey's request; Task 4's review |
| 5 | `docs/setup.md`, `docs/developer/README.md` | They give the number of migrations |

## 4. Skill / workflow compliance

| Skill | Used |
|---|---|
| superpowers:brainstorming | ✓ |
| superpowers:writing-plans | ✓ |
| superpowers:using-git-worktrees | ✓ (the worktree Hailey asked for) |
| superpowers:subagent-driven-development | ✓ |
| (transitive) superpowers:test-driven-development | ✓ for the unit tests. The database tests were not seen failing, as no local stack runs here |
| (transitive) superpowers:requesting-code-review | ✓ |
| superpowers:finishing-a-development-branch | ✓ (push and pull request, after the archive) |

### Summary of the ledger

**Rulings**
- The 1280 px pictures use a helper of this test, not a wider list of sizes for the whole story.
- Commit trailers name the model that wrote the commit.
- The table's and the feed's reads are ordered in the controller.
- The wide table must fit three-digit audiences.
- Deleting an update that is open in the admin's own form drops the typed text, as Unpublish and deleting a draft already did.
- The addition to `role-gates.mjs` was accepted.
- Post must not republish an update.
- The Delete dialog says "anyone who has left the roster", which is also true when nobody has. It names only the roster, though people whose role changed are counted too.
- `docs/setup.md` was corrected in the fix round.
- The `volunteer-clearance` delta was added.

**Parked findings**: none.

**Left as they are**
- During this window's own Delete, a redraw can briefly say "This update is no longer in the table."
- At 1440 px with the side menu open, a browser with a wide scrollbar shows the short lines instead of columns.
- If the answer to an admin's own Post is lost, pressing Post again can say "Someone changed this update". Nothing is sent twice.

All other small findings were fixed in `c965f3d` and `04edad2`.

## 5. Surprises

- A refresh stores new rows long before it redraws. A check made only while drawing is not a guard.
- The story's Chrome-client leg failed once in CI because the runner's port was taken, before any test ran.

## 6. Promote candidates → long-term learning

- [ ] 🟡 **When a database action starts to allow more, check every button that relied on its refusal** → **Promote to memory** (type: feedback)
  > **Why**: Post on a draft became able to republish an unpublished update.
  > **How to apply**: in the design, list the callers of the action from a code search, and say what each does with the newly allowed state.
- [ ] 🟡 **A confirmation carries the revision it showed, and it is checked when the button is pressed** → **Promote to memory** (type: feedback)
  > **Why**: state changes before the screen does.
  > **How to apply**: for every dialog or row button that can't be undone.
