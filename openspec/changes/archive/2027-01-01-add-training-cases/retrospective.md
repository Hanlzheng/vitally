# Retrospective: add-training-cases

> Written: 2027-01-01 (after verify passed)
> Commit range: `19a14ebe..ba957254`, before the commit that holds this file
> Worktree: D:/dev/vitally-training-cases

## 0. Evidence

- **Commits:** 21
- **Diff size:** +4224 / -31 lines in 25 files
- **Tasks done:** 15/15
- **Active time:** under two hours from the first planning commit to the last CI result, about 45 minutes of it waiting for CI
- **Subagent dispatches:** 5 implementers (resumed 5 times for fixes) and 9 reviewers
- **New external dependencies:** none
- **Bugs after merge:** not merged yet
- **OpenSpec validate:** pass, 36 of 36
- **Tests:** 3801 unit; 34 in `tests/database-training-cases.mjs`, 25 to 39 s in CI

```
8ac9870d plan → 7e2466c0 target → bd744350 scenarios → d97fe265 practice staff
→ 2b55e497 command → 3b8d4e75 set-aside copies → e8d128fc guide
→ ff420caa clearer messages → ba957254 last guide lines
```

## 1. Wins

- **Reviews found two content and behaviour faults before any real run.** Scenario 2 answered "yes" to "qualifying child of any other person" (fixed in cd660cc8). A re-run could have undone a volunteer's document checks on a half-built case (fixed in 3b8d4e75).
- **Receipts as the only record of progress** made re-runs, stopped runs and lost answers one mechanism, with no migration (`training-cases.mjs`; tests stop a run at three points).
- **The step order planned from the SQL held.** No RPC refused it on the first implementation (run 53096202341 failed only on a test's own mistake).
- **The full database suite passed first time with the new file in it** (run 53097767567).

## 2. Misses

- 🟡 **I misread a form column in the plan.** The app's label, "Qualifying child or dependent" (`src/shaded-fields.mjs:31`), drops "of any other person". I trusted it and did not open the form.
- 🟡 **Two implementers worked in one checkout for a few minutes.** One commit picked up the other's uncommitted tests and had to be amended (7f9652f7 became ae472fb4).
- 🟡 **The plan did not ask what happens when a person acts on an unfinished copy.** It covered finished copies and stopped runs, but not both at once.
- 📌 One list of employers for every job gave odd pairs, such as a home health aide at a market.
- 📌 The last fix wave's failing tests were weak evidence: the unit file failed on a missing export, not test by test.

## 3. Plan deviations

| Plan task | What changed | Why |
|---|---|---|
| 1 | Private helpers in `act-as.mjs` instead of a plain move | One copy of the code that acts as another user |
| 2 | Employers listed by kind of work | The papers must look right |
| 2 | Signatures dated 2027-01-01; "No" for qualifying child | Found in review |
| 3 | Refuses a name or address that belongs to someone else, and any account that isn't active | The command must never change a real person |
| 4 | Unfinished copies that someone moved on are set aside | Found in review; spec and design updated |
| 5 | The guide explains closing leftover cases in more detail | Some cases can't simply be closed |

## 4. Skill / workflow compliance

| Skill | Used |
|---|---|
| superpowers:brainstorming | ✓ |
| superpowers:writing-plans | ✓ |
| superpowers:using-git-worktrees | ✓ worktree made during propose; the skill itself was not invoked |
| superpowers:subagent-driven-development | ✓ |
| (transitive) superpowers:test-driven-development | ✓ |
| (transitive) superpowers:requesting-code-review | ✓ |
| superpowers:finishing-a-development-branch | ✓ next, after archive (CLAUDE.md, step 9) |

### Summary of the ledger

**Rulings**
1. The Mandarin and Cantonese name lists share no last name.
2. Implementers and reviewers also get the plan's constraints and scenario facts.
3. "Moved unchanged" means behaviour, not text.
4. Small findings are fixed in the same round as larger ones (Tasks 1, 2, 3 and 4).
5. `us_citizen` names the client and any spouse.
6. Employers match the job.
7. Scenario 2's children: qualifying child of any other person is "no", with an answer-key note.
8. Clients sign on 2027-01-01.
9. An unfinished copy that someone has moved on is set aside.
10. Office work on an unfinished copy still at Screening isn't protected further. At worst one document on a fictional case goes back to Received, or the seed is refused.
11. A structural mistake in a scenario file may print a general error without the file's name. Nothing is written.
12. The CSV has the agreed columns, without payer names or the box 20 locality.
13. Two guide lines were completed without another review round.

**Parked findings:** none.

**Deferred minor findings**
- No test shows that saving a practice person keeps a stored phone number, languages or extra roles.
- No test covers a Roster volunteer without sign-in who holds a practice address. The query refuses it.
- A practice person who is made a site coordinator would read as ready without the SC certificate.
- Test cleanup can leave practice users on the throwaway stack if closing the fixture fails.
- The dry run's "will be repaired" wording has no test.
- If the Auth service can't be reached, the advice names the key and not the network.

## 5. Surprises

- All history rows written in one transaction share one time, so a case can't be built in one transaction.
- The database refuses a hand-off date before January 1 of the season.
- After an intake is submitted its answers can't change, so comparing stored answers with the files is a safe test.
- The repository now lives at `Hanlzheng/vitally`. The old address redirects.

## 6. Promote candidates → long-term learning

- [ ] 🟡 **Check form facts on the form, not on the app's label** → **Promote to memory** (type: feedback)
  > **Why**: a shortened label turned a column's meaning around and put a wrong answer in the plan.
  > **How to apply**: when a plan or fixture fills in 13614-C fields, read the column heading in `docs/intake-questions/` or the PDF.

- [ ] 🟡 **One implementer at a time in a checkout, fixes included** → **Promote to memory** (type: feedback)
  > **Why**: an overlap put one agent's work into another's commit.
  > **How to apply**: send a fix round only when no other implementer is running.

- [ ] 📌 **For a command that can resume, plan what happens when a person changed the half-done item** → **One-off**
  > **Why**: it is the overlap of two cases that were each planned.
  > **How to apply**: in the plan's Review Focus for any resumable admin command.
