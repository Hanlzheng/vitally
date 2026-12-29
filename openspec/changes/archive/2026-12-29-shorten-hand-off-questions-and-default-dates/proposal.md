## Why

In a walkthrough on Dec 28, volunteers found the preparer and reviewer forms slow to read: the questions are long, and two dates that are nearly always the same are typed each time. PR #340 tidied the layout of both forms and left the wording and the dates to this change, because the `review-and-corrections` spec covers them. Shorter labels and two starting dates make each hand-off quicker, with the same answers recorded.

## What Changes

**Go-over date**
- From: empty, unless the contact log has a reached "go over tax return" contact.
- To: today in New York when there is no such contact. Yes/no and How stay unanswered. With such a contact, nothing changes, also when it is logged while the form is open and the date is untouched.
- Reason: most reviewers go over the return on the day they approve it.
- Impact: non-breaking. The date is still sent only with a "Yes".

**Debit date in the reviewer's Exit Form groups**
- From: empty.
- To: today + 7 days in New York. "Clear this section" puts it back to that date.
- Reason: a direct debit is usually set about a week ahead.
- Impact: non-breaking. The date is still sent only for a direct debit. An untouched group is still left out, and a prefilled date is not unsaved input.

**Labels**
- From: full questions, such as "Did you go over the return with the taxpayer/spouse?".
- To: short labels, such as "Went over the return?". The read-only answers and the submission comparison use the same words. The full list is in design D5 and D6.
- Reason: volunteers fill in these forms many times a day.
- Impact: non-breaking. Stored values and keys stay the same. Five refusal messages that no longer match their question change with it (design D7).

**Out of scope:** the old Airtable fields ViTally doesn't have (Interview Date, Confirm Part I-V, Date completed preparing return, TP verified); the Exit Form PDF; database validation; the office's Return to signing… dialog, whose groups still start empty.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `review-and-corrections`: the labels of both questionnaires, the starting go-over date, the starting debit date and what "Clear this section" does to it, and the words of the read-only answers.
- `case-lifecycle`: the Return to signing… dialog asks the Exit Form groups "under the same rules" as the reviewer's form. It now says that its debit date starts empty, unlike the reviewer's.

## Impact

- **Code:** `src/questionnaires.mjs`, `src/form-values.mjs`, `src/staff-views.mjs`, `src/app.mjs`.
- **Tests:** `questionnaires`, `form-values`, `staff-views`, `shell` and `empty-states` (with its fixture), and the story in `tests/browser.mjs`.
- **Docs:** `docs/demo-script.md`, `docs/developer/frontend.md`.
- **Database, RPCs, hosted site:** nothing to migrate or deploy.
- **Depends on:** PR #340, which changes the same two forms. This branch starts from it.
