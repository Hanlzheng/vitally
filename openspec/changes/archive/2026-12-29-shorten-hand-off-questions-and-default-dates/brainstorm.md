# Brainstorm: shorter hand-off questions and default dates

Hailey approved this design on 2026-12-28 (project document `volunteer-walkthrough-feedback-decisions.md`, kept outside the repo), after a volunteer walkthrough on the training site. This log records what was decided there. Items marked **(decided here)** were left to the proposal and are for Hailey's review.

## Background

- Volunteers found the questions on the preparer and reviewer forms long to read, and typed the same dates again and again.
- PR #340 re-lays the same two forms (choices side by side, the Exit Form in its own area). It left the wording and the dates to this change, because `review-and-corrections` specifies them.

## Decided on Dec 28

- **Q1. What changes?** The two hand-off forms get shorter labels and two prefilled dates. What is asked, validated, stored and printed stays the same. No migration and no RPC change.
- **Q2. Go-over date?** With no reached "go over tax return" contact in the log, "Date" starts at today in New York. Yes/no and How stay unanswered. With such a contact, the prefill is as today.
- **Q3. Debit date?** Each Exit Form group's "Debit date" starts at today + 7 days in New York. It is still sent only for a direct debit, and the reviewer can change it.
- **Q4. What must a prefilled date not do?** Count as unsaved input for "Leave without saving?", reopen an Exit Form group, or put a group into the payload by itself.
- **Q5. Which labels?** The table in design D5.
- **Q6. What stays out?** The old Airtable fields ViTally doesn't have (Interview Date, Confirm Part I-V, Date completed preparing return, TP verified), stored values and their keys, the Exit Form PDF, and database validation.

## What the code does today

- `textDraft` (`form-values.mjs`) compares a box with the value it was drawn with, and a draft is recorded only on an input event. **So a date drawn into the box is already no draft:** the first two points of Q4 hold if the date is the input's drawn value. They need tests, not new code.
- `group()` (`questionnaires.mjs`) treats a group as empty only when all six fields are blank. **A prefilled debit date would make every untouched group fail with "choose E-file or Paper".** This needs a code change.
- "Clear this section" sets every box to blank, so it would remove the prefilled date.
- `exitGroup` also draws the groups in the office's **Return to signing…** dialog. `case-lifecycle` says those groups start empty.
- `todayIso` is the browser's date. `nyToday` and `addDays` (`volunteer-schedule.mjs`) are New York's date and calendar arithmetic.

## Settled in the proposal

- **Q7. What does "Clear this section" do to the debit date? (decided here)** It goes back to today + 7, as Hailey suggested. Blank would leave the reviewer to type a date the form had already offered.
- **Q8. Does the Return to signing… dialog get the debit date too? (decided here)** No. The scope is the two hand-off forms, and that dialog's rule is that nothing is filled in.
- **Q9. What do the read-only answers say? (decided here)** The same words as the form, so one answer has one name. The list is in design D6.
- **Q10. Do the validation messages change?** Only the five that no longer match their question (Hailey, at the plan review). The rest stay.

## Settled at the plan review (Hailey, 2026-12-28)

- **Q11. The reviewer's question** is "Went over the return?", without "with TP/spouse". The read-only answer reads "Went over the return".
- **Q12. A go-over contact logged while the form is open** replaces the starting date if the reviewer hasn't changed it. A date they changed stays.

## Alternatives set aside

- **Fill the dates in with script after the form is drawn.** Rejected: each redraw would need it again, and the drafts would see a changed box.
- **Fill in the debit date only when Direct debit is chosen.** Rejected: it needs script for something CSS already shows and hides, and a redraw would have to repeat it.
- **Leave the box empty and use today + 7 when sending.** Rejected: the reviewer would approve a date they never saw.
