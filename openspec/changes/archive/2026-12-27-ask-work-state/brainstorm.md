# Ask which states a client works in, and about one bank account: brainstorm

Issue #334. Date: 2026-12-27. Hailey asked for a proposal with a recommendation for each open point. **Hailey approved every recommendation on 2026-12-27, with one change:** a client who worked from home for an employer in another state chooses both states, and the preparer decides.

## What we found

- Rev. 10-2025 asked "live or work in two or more states". Rev. 10-2026 asks only "live in". `add-13614c-rev-10-2026` followed the form (ruling 3) and left "a later change may add work back" on the PCDC question list. This is that change.
- The catalogue can already limit a question to tax years (`**Tax years** from 2026`), in the browser and the database (070).
- **"Not sure" prints today.** `notSureLabels` in `src/draft-form.mjs` copies the wording of every visible `not_sure` answer into the draft's Additional Comments. A new question answered "I'm not sure" would print on the 13614-C unless it is excluded.
- **"Not sure" in a multi-select isn't flagged.** The staff answers panel compares the whole value with `not_sure`, so an answer list that contains it gets no flag and no count.
- **A show-if can't say OR.** The database and the browser support it (op `any`), but the draft documents' syntax doesn't. Adding a named rule would change the catalogue's `rules`, and so the tax-year-2025 fixture.
- Answers can be saved only while a case is a draft (`act_save_answers`). Nobody, client or staff, can add an answer after submission.
- `intake_missing` is checked at submission only, so a new required question never blocks a submitted case.

## Decided by Hailey

1. Both questions are PCDC-only, for tax year 2026 and later. Tax year 2025 stays exactly as it is.
2. Staff see the answers with the other intake answers. They are never printed on the 13614-C draft.
3. The bank question's wording in English and 简体, both versions, and its three answers.
4. The bank question is asked for direct deposit of a refund, or a bank account for a balance due.
5. It is a preference, not permission to debit, and a short hint says so. No routing or account number is stored. No and Not sure don't block submitting.
6. One change, one issue (#334), closed by the PR.

## Recommended, and approved 2026-12-27

**Q1. Where does the state question go?** Right after Q5.1 (two or more states) in "Your {taxYear} situation". The client is already thinking about states and the tax year. Rejected: beside Occupation in "About you" (not about a tax year); in Income (a client without wages would skip past it).

**Q2. Required? Is "Not sure" allowed?** Required, with "I'm not sure" allowed. Staff need an answer from everyone, and nobody gets stuck. Rejected: optional (an empty answer looks the same as "did not work").

**Q3. One state or several?** Several. A client who works in two states is the case we need to find. Choices: PA, NJ, DE, NY, another state (with an optional text), did not work, not sure. Rejected: all 50 states (a long list on a phone); free text (hard to read across cases).

**Q4. Retired or unemployed clients?** They choose "Did not work (for example, retired or unemployed)", which clears the other choices. Someone unemployed for part of the year chooses the states where they did work.

**Q5. The spouse?** One question covers both when a joint return is possible, by the rule the form already uses. Other clients see wording with no spouse. Rejected: a second question for the spouse (more to answer; the W-2s show who worked where).

**Q6. 2026 cases already submitted?** Leave them. Nothing is filled in and nothing is blocked. Staff see "Not answered" and ask at the interview. Rejected: filling in PA (invents an answer); reopening the case.

**Q7. The season export?** Include both. They are ordinary intake answers and hold no account number.

**Q8. A client who splits the refund?** Split alone doesn't ask the bank question: they have already said they want more than one account. Split together with a bank account for a balance due does ask it, with an extra tip that the refund is still split and the question is about paying.

**Q9. The client later changes the refund or payment choice?** The question stays while either choice still uses a bank account, and the answer is kept. When neither does, the question disappears and its answer stops counting: staff, the summary and the export don't show it. It stays stored, as every hidden answer does, and comes back, still editable, if the client chooses a bank account again. Rejected: deleting it (every other hidden answer is kept).

**Q10. Is the bank question required when it is shown?** Yes. "No" and "I'm not sure" are complete answers. There is no text box after "No", so nobody types an account number there.

## Approaches for keeping answers off the draft

- **A. A short list in the draft code** of question ids that never print. Recommended: one place, one test.
- **B. A "not on the form" mark in the catalogue.** More general, but it changes the build, the catalogue's shape and the loader for three ids.
- **C. Rely on having no box in the field map.** Doesn't work: "Not sure" still prints in Additional Comments.
