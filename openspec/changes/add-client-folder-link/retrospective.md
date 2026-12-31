# Retrospective: add-client-folder-link

> Written: 2026-12-31 (after verify passed)
> Commit range: `dfada702..f17f69f6`, then verify
> Worktree: `D:/dev/vitally-client-folder-link`

## 0. Evidence

- **Commits**: 22 up to `f17f69f6`
- **Diff**: 37 files, +2964 / -200 without `openspec/`
- **Tasks**: 16 of 16
- **Time**: planned on 2026-12-30; built that evening from about 21:00 to 23:50, verified after midnight
- **Subagents** (from the ledger): 4 task implementers and one for the final fixes; 4 task reviews, 1 fix round with its re-review, one final review and one re-review
- **New dependencies**: none
- **Bugs after the merge**: not merged yet
- **OpenSpec validate**: 35 passed, 0 failed
- **Tests** (final CI [52903717567](https://github.com/Hanlzheng/vitally/actions/runs/52903717567), against `main`): unit 3717 to 3768, database 1220 to 1254, sign-in 34 + 4 unchanged, browser 62 to 63 per leg. The 9 screens-by-role checks ran twice as CI steps of their own and are now 9 of the 1254.

Main commits:

```
514b32d1 Plan
2f8455f1 The database tests, failing
91d1a13e Migration 079
a4497b14 Store, controller, CI
03976942 The case pages
1d08aff7 Fix round: the typed link and its revision are one thing
30eb1593 The browser test
146ec646 The guide
446c1620 The browser test also clears the link
3b0d9ac5 Final review: a cleared link that is still shown; Save link with nothing to save
70609c3b Final review: the setup guide
f17f69f6 One more number in the setup guide
```

## 1. Wins

- **The address has one way out.** Table, grants and Realtime are pinned by the catalog test (`91d1a13e`), and the final review found no other path.
- **Database tests were seen failing first**: run 52883956216, 34 of 130.
- **No check constraint on `url`**, because a failed one writes the whole row to the log. Settled in the plan (design D1).
- **The Task 3 review found a dropped link before anyone met it**: Show or Stop threw away an unsent address (`1d08aff7`).
- **The final review looked at states in combination**: shown again, then cleared, left sharing on with nothing on the page (`3b0d9ac5`).

## 2. Misses

- 🟡 [`1d08aff7`] Both Important findings in Task 3 came from the plan: it said to drop typed text after any write, and gave a note that is false on a finished case.
- 🟡 [`70609c3b`] The site came to need 079 on every case, but the hosted steps in `docs/setup.md` still said to deploy the site between 077 and 078. The plan didn't list that page.
- 🟡 [`446c1620`] The controller's brief for Task 4 left out Clear link, which `tasks.md` 4.1 names. It cost a CI run.
- 📌 [`e73e398c`, `ffe91ad2`] The browser test's first two full runs failed on mistakes in the test itself.
- 📌 [`70609c3b`, `f17f69f6`] The migration count in the docs was already three behind, and the search for others missed one.

## 3. Plan deviations

| Plan task | What changed | Why |
|---|---|---|
| 3 | The note under the field is left out on a finished case | It was false there |
| 3 | Show and Stop keep an unsent link | Typed text is unsaved input |
| 3 | Two controller fixes from Task 2's review were made here | A late answer could have led to overwriting another Admin's link |
| 4 | More tests and the old CI text in the guide | Left over from the reviews of Tasks 1 and 2 |
| after 4 | A cleared link that is still shown says so; Save link with nothing to save shows a message | The final review |
| after 4 | `docs/setup.md`: the database goes first | The final review |

## 4. Skill / workflow compliance

| Skill | Used |
|---|---|
| superpowers:brainstorming | ✓ |
| superpowers:writing-plans | ✓ |
| superpowers:using-git-worktrees | ✓ |
| superpowers:subagent-driven-development | ✓ |
| (transitive) superpowers:test-driven-development | ✓ for the database and the site. The browser test was written after the screens |
| (transitive) superpowers:requesting-code-review | ✓ |
| superpowers:finishing-a-development-branch | ✓ (push and pull request, after the archive) |

### Summary of the ledger

**Rulings.**
1. `review-and-corrections` keeps its list of seven changes: a reviewer without Admin can't write the link at any stage.
2. The controller ran Task 5, which was only checks.
3. Implementers pushed the branch, because the database tests run only in CI.
4. Task 4 also corrected the old CI text in the guide.
5. The test-stack action keeps its unused `migrate-through` input: a later two-step migration needs it.
6. Two gaps from Task 2 were fixed in Task 3: a late answer clearing the next visit's revision, and a save that stopped being busy before the page was read again.
7. An older read that lands after a newer one is left. Labels do the same, and the database refuses a save made from it.
8. Show and Stop keep an unsent link.
9. The note about who can open the link is left out on a finished case.
10. Four minor findings joined that fix round, because they were one rule: the revision lives as long as the typed text.
11. The browser test also presses Clear link.
12. The final review's five findings were all fixed, with the sentence "The preparer and reviewer will see a link you save here."
13. "Someone else changed this link. The newest one is shown now." stays until the next press, as in Season settings. If it changes, both change together.
14. The other small findings below are left.

**Parked findings**: none.

**Left as they are.**
- A save that lands after moving to another case says so without naming the client.
- Retyping the old link while a save is out loses the text when the save lands. Nothing is overwritten.
- After a clear whose reply was lost, the old offline message can stay, or Save link on the now empty field says "Paste a…".
- After a lost reply, a changed text can be refused once as someone else's change.
- The field and Save link are 9 px apart on a finished case.
- Not from this change: on the preparer's Documents tab, "Request this document" covers the top of the note under it. The last change saw it too.

## 5. Surprises

- An exception that outlives the thing it is about needs a line on the page even when that thing is gone.
- Reading one more thing with every case made the new site depend on the newest migration for everything, not only for the new panel.

## 6. Promote candidates → long-term learning

- [ ] 🟡 **When the site starts to need a new migration on a page everyone uses, reread the hosted steps in `docs/setup.md`** → **Promote to memory** (type: feedback)
  > **Why**: the steps for 077 and 078 would have left staff unable to open a case (`70609c3b`).
  > **How to apply**: in the plan, whenever a read function is added to `getCase` or another common read.
- [ ] 🟡 **Check a task's brief against `tasks.md`, line by line, before sending it** → **Promote to memory** (type: feedback)
  > **Why**: Clear link was in `tasks.md` 4.1 and not in the brief (`446c1620`).
  > **How to apply**: each time a brief is written for a subagent.
- [ ] 📌 **For a panel with a setting and a value, write the table of every combination in the design** → **One-off** until a second change needs it
  > **Why**: "shown again" with no link was the combination nobody drew (`3b0d9ac5`).
