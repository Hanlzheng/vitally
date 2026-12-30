# Retrospective: limit-case-visibility

> Written: 2026-12-30 (after verify passed)
> Commit range: `02eeaa5..ee51c2a`
> Worktree: `D:/dev/vitally-case-visibility`

## 0. Evidence

- **Commits**: 60 on the branch, two of them merges of `main` (`738d774`, `b2c03bb`)
- **Diff**: 81 files, +10988 / -852 without `openspec/`
- **Tasks**: 26 of 26
- **Time**: planned on 2026-12-27; built from 2026-12-28 22:50 to 2026-12-29 23:50, with breaks
- **Subagents** (from the ledger): 6 task implementers, a fresh one for Task 3's round 4, one for the final fixes; 6 task reviews, 11 fix rounds with a re-review each, one final review and its re-review
- **New dependencies**: none
- **Bugs after the merge**: not merged yet
- **OpenSpec validate**: 34 passed, 0 failed
- **Tests** (final CI [52678981636](https://github.com/Hanlzheng/vitally/actions/runs/52678981636), against `main`): unit 3426 to 3717, database 1174 to 1220 plus 9 run at both migration states, sign-in 34 + 4 unchanged, browser 61 to 62 per leg. No test was removed.

Main commits:

```
54608c0 Plan: 077 and 078, today's main, the tab names
44e2e9f 077: read functions and signals
561df7a 078: volunteers read only the cases they work on
59ccb24 The site reads only what a volunteer may see
f0c1d4a CI tests the site at both migrations
c59f6cb Lost replies settled, after four rounds
b2c03bb Merge main (#340, #349)
2eaa43d Work board and case page
77c3e5c Follow-ups for Intakers
9497850 The browser test
ae793ff Final review fixes
533da78 The tests lock their case first
ee51c2a Verify
```

## 1. Wins

- **Two migrations, tested apart.** CI runs the same nine checks after 077 and again after 078, so the site is known to work in both states of the hosted database (`f0c1d4a`).
- **Database tests were seen failing first**: 077 in run 52446214348, 078 in run 52500137255.
- **The browser test found real layout faults**: tabs 19 px too wide on a 360 px phone (`ece70e2`) and a surname broken mid-word (`3100cf6`).
- **A CI failure was read, not re-run.** The deadlock in run 52672368777 was in the tests' own insert. A test that forces it failed first (`b40c633`), then passed (`533da78`).
- **The final review found the Application ID in an Intaker's receipt** before 078 was hosted, so it was fixed in 078 itself (`2845cd2`).

## 2. Misses

- 🟡 [`1f42751`, `f9b7787`, `758de24`, `c59f6cb`] Lost replies took four rounds in Task 3 and came back in Task 5 (`c232eb6`, `33b3e0c`, `bc3b503`). The plan said "Try again still works" without a table of which message wins. Each fix opened the next gap, and the code is now hard to follow.
- 🟡 [`8c27057`] Three delta specs disagreed with the approved plan about site coordinators, Holds and helpers. Only the final review saw it.
- 🟡 [`533da78`] The new test helper copied an insert whose lock order was already wrong on `main`. More tests used it, and the race then showed.
- 📌 [`6fd3fca`] Converting older tests dropped three checks that staff are refused as FORBIDDEN. The task review caught it.
- 📌 [`a0d1377`] Rewriting the story lost its press of Claim preparation on a case page. The task review caught it.

## 3. Plan deviations

| Plan task | What changed | Why |
|---|---|---|
| all | Migrations 077 and 078 | `main` had reached 076 |
| 4 | Desktop tabs "Preparation" and "Review" | Hailey asked during apply; also what #344 asks for |
| 3 | `main` was merged between Tasks 3 and 4 | Hailey asked: #340 and #349 change the same forms |
| 1 | The signal table joined the staff table list here, not in Task 3 | A known failure could have hidden a new one |
| 5 | Log contact pressed again after a lost reply logs once | An older gap in the same form |
| 6 | "case visibility" is its own browser test, not a story phase | The 900 s limit |
| after 6 | The board's search is cleared when an open case is lost | The client's name must not stay on the page |
| after 6 | The tests lock their case first, in `main`'s shared fixture too | The deadlock |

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

**Rulings.** Hailey agreed to 5 and 15 on 2026-12-30, and asked about 7 (below).
1. The office's All cases menu keeps "Waiting for preparation/review".
2. Database tests run only in CI.
3. The signal table joined the staff table list in Task 1.
4. Someone holding a help request on an office draft can't open the draft, because a draft has no season.
5. Losing Admin closes an open case page unless the case is the person's own.
6. A refused help request claim also says "this case".
7. A message that a change may not have been saved stays ahead of "you can't open this case". Checked on 2026-12-30 for a help request, a contact, a case action and a contact logged from the documents list: once the window learns that the case is gone, no answers, phone, name or open drawer are left, only the message. While the window is offline it can't learn that, so the page stays until the next read that works. Left as it is.
8. A volunteer's waiting rows say "Waiting N days".
9. A site coordinator with no roles keeps the board. A case someone only helps with is on no tab; search and Follow-ups find it.
10. A volunteer's empty tabs say "None of your cases are in preparation." and "… in review."
11. The drawer stays open after the last document is recorded.
12. Small texts that the specs don't give stay as written.
13. The older double-logged contact was fixed here.
14. The kept contact time lasts only while the lost reply is said.
15. Losing an open case also clears the Work board's search.
16. "case visibility" is its own browser test.
17. On-screen notes about names follow the spec, not the task text.
18. The specs follow the code in three places the approved plan already covered.
19. 078 takes the Application ID out of an Intaker's receipt.
20. The same deadlock risk was fixed in `main`'s shared fixture.

**Parked findings**: none.

**Left as they are.** The ones marked * have an issue each.
- * Tabs 13 px too wide at 360 px with three 3-digit counts, 15 px at 320 px with 2-digit counts.
- * One failing side list holds back the person's own cases (`Promise.all` in `loadList`).
- * Try again beside a lost reply may open a case that is gone and replace the message.
- * "until the season ends" is also said to a site coordinator who prepared the case.
- * The controller's error and retry code is hard to follow.
- * A lost label change that someone else then reverses is answered by the old receipt (also on `main`).
- * A help request that succeeds clears another page's failed-open message (also on `main`).
- An admin's lost office-draft save, then a failed clearance read: Try again reads clearance and sends nothing. The draft and its Unsaved mark stay.
- A lost case action beside another case's failed page: Try again sends the action first.
- A shaded-section upload whose reply is lost after another page failed to open leaves no message.
- A list row's action keeps its own Try again on a failed page, and pressing Try again there clears the lost-reply message.
- Signal ids are sequential, so a subscriber could estimate other workspaces' activity. They carry no case data.
- "The next season" is not tested through the real Start next season function, and "Documents asked for…" only in part.
- On the Documents and Follow-up tabs a grey note sits partly under the button above it. Not compared with `main`.

**Fixed after being deferred**: what was sent from one case could empty the same picks on another (`defc33d`); the wording in `docs/setup.md` (`ae793ff`).

## 5. Surprises

- "Waiting for preparation" was not a wrong list. By design it also holds claimed cases; the name was wrong.
- Direct inserts lock the child table first and the case second. Start next season does the opposite, and the test files run in parallel.
- Comments and docs were the only change between a green run and a red one, which pointed to a race at once.

## 6. Promote candidates → long-term learning

- [ ] 🟡 **When a change touches lost replies or Try again, write the table of which message wins before coding** → **Promote to memory** (type: feedback)
  > **Why**: without it, Task 3 took four rounds and Task 5 three.
  > **How to apply**: in the design, list each failure, what may already be on screen, which stays, and what Try again does.
- [ ] 🟡 **A test that writes a case's child row directly locks the case first** → **Promote to memory** (type: feedback)
  > **Why**: run 52672368777 deadlocked with Start next season in another file.
  > **How to apply**: use `insertHelp`, or `lockCaseFirst` and `lockedCaseId`, in `tests/support/case-visibility.mjs`.
- [ ] 📌 **Two-step migrations get the same checks at both steps in CI** → **One-off** until a second change needs it
  > **Why**: it showed that the site works between 077 and 078.
