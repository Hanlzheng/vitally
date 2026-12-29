## 1. Builder

- [x] 1.1 Accept OR in a show-if line (design D4), with tests; refuse a line that mixes AND and OR

## 2. The questions

- [x] 2.1 Add `work_states`, `work_states_other` and `same_bank_account` to both question documents with the wording in design D8, and to Appendix B as "not on the paper form"
- [x] 2.2 Add their ids to the `about.situation` and `refund.payment` sub-steps
- [x] 2.3 Run `build:intake` and `build:hant`; commit the catalogue, its migration and `src/zh-hant.mjs`
- [x] 2.4 Unit tests: wording, options, order, when each shows, required, tax year 2025 unchanged
- [x] 2.5 Add both answers to the fictional answers

## 3. Where the answers show

- [x] 3.1 Keep PCDC's own questions off the draft and the editing copy (design D5), with tests in three languages
- [x] 3.2 Flag "Not sure" inside a multi-select in the staff answers (design D6), with tests
- [x] 3.3 Season export tests: both rows present, a hidden bank-account answer left out

## 4. Database

- [x] 4.1 Database tests: missing in tax year 2026, not in 2025; every answer submits; the bank question follows the refund and payment choices; a case submitted earlier moves on

## 5. Browser and documentation

- [x] 5.1 Extend the tax-year-2026 browser test: a client answers both, staff see them, the drafts don't
- [x] 5.2 Update `docs/developer/` (OR in a show-if, questions that never print, the new migration)

## 6. Verification

- [x] 6.1 `npm test`, `npm run build:hant -- --check`, and `npm run build:intake` leaves nothing to commit
- [x] 6.2 Full CI on the pushed branch; review the story's screenshots
- [x] 6.3 Before the PR: merge `main`, regenerate the migration under the next free number, and write the hosted steps and "Closes #334" in the PR body
