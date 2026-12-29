## Context

The preparer and reviewer forms are drawn by `preparerForm` and `reviewerForm` in `src/staff-views.mjs`. `src/questionnaires.mjs` holds their options and builds the payloads. `src/form-values.mjs` decides what counts as a draft, and `src/app.mjs` keeps the drafts and handles "Clear this section".

A draft is recorded only when someone types or ticks, and only if the box differs from the value it was drawn with. `exitGroup` is shared: the reviewer's form and the office's Return to signing… dialog both draw it.

The branch starts from PR #340 (`walkthrough-date-order-and-form-version`), which re-lays the same forms and is not merged yet.

## Goals / Non-Goals

**Goals:**
- Short labels on both forms, with the same words wherever staff read the answers.
- Two dates that start filled in, without looking like something the reviewer typed.

**Non-Goals:**
- Any change to what is asked, validated, stored or printed.
- The dates that already start at today (`readyForReviewOn`, `completedOn`). They keep using the browser's date, as specified.
- Prefilled values in the Return to signing… dialog.

## Decisions

### D1: The dates are drawn into the inputs
- **Choice:** `reviewerForm` passes each date as the input's `value`. `wentOverOn` is `prefill.wentOverOn ?? nyToday(now)`. `exitGroup` gets an option `debitOn` (default `""`) that `reviewerForm` sets to `debitDateDefault(now)`.
- **Why:** the drafts compare with the drawn value, so a prefilled date is no draft. It can't trigger "Leave without saving?" (`holdsUnsavedInput`) or reopen a group (`groupsToOpen`), and neither function changes. `leave-exits.mjs` doesn't change either.
- **Alternatives:** filling in with script after each redraw, or filling in when Direct debit is chosen. Both repeat work on every redraw. Filling in only when sending would store a date the reviewer never saw.

### D2: New York's date, by calendar days
- **Choice:** `debitDateDefault(now = Date.now())` in `questionnaires.mjs` returns `addDays(nyToday(now), 7)`. Both helpers come from `volunteer-schedule.mjs`, which imports nothing.
- **Why:** at 10:30 PM in New York it is already tomorrow in UTC. Adding seven calendar days, not 168 hours, is right across a clock change.

### D3: A debit date alone is an empty group
- **Choice:** `group()` checks every field except `debitOn` when it decides whether a group is empty.
- **Why:** otherwise every untouched group would be refused with "choose E-file or Paper". Nothing typed is lost: the debit date shows only after Owe and Direct debit are chosen, so a date someone changed always comes with other answers.
- `GROUP_FIELDS` stays as it is, because Return to signing also reads it.

### D4: "Clear this section" puts a box back to its drawn value
- **Choice:** a new `clearField(field)` in `form-values.mjs` unticks a radio or checkbox and sets any other box to its `defaultValue`. `app.mjs` calls it for each field, then forgets the drafts as today.
- **Why:** the reviewer's debit date goes back to today + 7. Every other box, and every box in the Return to signing… dialog, is drawn empty and becomes empty again. One rule serves both, and it can be tested without a browser.
- **Alternative:** a special case for the debit date in `app.mjs`. It would need to know which form it is in.

### D5: Labels on the forms

| Form | Now | New |
|---|---|---|
| Preparer | Who confirmed the intake information with the preparer? | Intake confirmed by |
| Preparer | Name, if someone else confirmed it | Name |
| Preparer | How did they confirm it? | Way of interviewing |
| Preparer | I have completed the shaded parts of the 13614-C. | Shaded area of the 13614-C completed |
| Preparer | Filing – PA State return: State Forgiveness set to Y. | PA State return: State Forgiveness set to Y |
| Preparer | Date the return was marked ready to review in TaxSlayer (TSO) | Date ready for review in TaxSlayer |
| Reviewer | Date the return was marked completed in TaxSlayer (TSO) | Date completed in TaxSlayer |
| Reviewer | Did you go over the return with the taxpayer/spouse? | Went over the return? |
| Reviewer | Date you went over it | Date |
| Reviewer | How will the client sign Form 8879? | Way to sign Form 8879 |
| Reviewer, option | E-sign in the TaxSlayer Customer Portal | E-sign |

"PA forgiveness (Schedule SP)", "How" and "Remarks (optional)" stay.

### D6: The read-only answers use the same words
The Case details' review and the comparison of two submissions show the same answers under their own shorter names today. They change to match:

| Now | New |
|---|---|
| Confirmed the intake | Intake confirmed by |
| How it was confirmed | Way of interviewing |
| Shaded parts of the 13614-C completed | Shaded area of the 13614-C completed |
| State Forgiveness set to Y | PA State return: State Forgiveness set to Y |
| Ready for review in TaxSlayer on | Date ready for review in TaxSlayer |
| Completed in TaxSlayer on | Date completed in TaxSlayer |
| Went over the return with the client | Went over the return |
| Form 8879 signing | Way to sign Form 8879 |

"PA forgiveness" stays, because its question's label doesn't change. The signing answer reads "E-sign", from the same option list as the form.

### D7: Five refusals follow their question

| Now | New |
|---|---|
| Choose who confirmed the return. | Choose who confirmed the intake. |
| Enter the name of the person who confirmed the return. | Enter the name of the person who confirmed the intake. |
| Choose how the return was confirmed. | Choose the way of interviewing. |
| Tick that the shaded parts of the return are completed. | Tick that the shaded area of the 13614-C is completed. |
| Say whether you went over the return with the client. | Say whether you went over the return. |

The others still match and stay, such as "Enter the date you went over the return." and "Choose how the client will sign Form 8879." Database refusals and client messages that name the TaxSlayer Customer Portal also stay.

### D8: Where the old labels appear
Found by searching the repo, leaving out archived changes and `docs/superpowers/`: `staff-views.mjs`, `questionnaires.mjs` (the signing option), `tests/staff-views.test.mjs`, `tests/fixtures/empty-states.json` and a comment in its test, `docs/demo-script.md` and the `review-and-corrections` spec. The story finds these fields by id, so no label in it changes.

### D9: A go-over contact logged while the form is open
- **Choice:** an untouched starting date takes the contact's date, and yes and how are filled in as they are when the form opens. A date the reviewer changed stays.
- **Why:** logging a contact redraws the form. An untouched date holds no draft, so the redraw draws the contact's date. A changed date is kept as an edit and put back. This follows from D1 and needs no code of its own, only a test.

## Risks / Trade-offs

- [A reviewer went over the return yesterday, didn't log it, and keeps today's date] → The date shows as soon as Yes is chosen, directly under it, and can be changed. A logged contact still wins.
- [A reviewer keeps today + 7 when the client asked for another day] → The date shows as soon as Direct debit is chosen, and for a Local group the Remarks preview repeats it.
- [A go-over contact is logged after the reviewer changed the date] → The reviewer's date now stays (D9); before, the contact's date replaced a typed one. What someone typed should win.
- [The auto-fill demo button used today + 14 for the State debit date] → It never overwrites a filled box, so on the reviewer's form it now keeps today + 7. Return to signing still gets + 14. Classroom tool only.
- [On a computer outside New York time, "Date completed in TaxSlayer" can be a day off the go-over date] → The first uses the browser's date, as specified today. Volunteers work in Philadelphia.
- [The form stays open past midnight and the page redraws] → Untouched starting dates move on a day, as "Date completed in TaxSlayer" already does. They stay visible and can be changed.
- [#340 changes before it merges] → Merge `main` (or its branch) in before the final checks.

## Migration Plan

Nothing to migrate and nothing to deploy to the hosted database. Merge after PR #340. To roll back, revert the pull request: stored answers are the same either way.

## Open Questions

None.
