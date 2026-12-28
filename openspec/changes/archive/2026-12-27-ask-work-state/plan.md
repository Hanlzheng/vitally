# Work states and one bank account: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** From tax year 2026 the intake asks which states the client worked in, and whether one bank account may serve federal, state and city taxes. Staff see both answers; the 13614-C never does.

**Architecture:** Both questions are catalogue items limited to tax years, so the browser, database, staff panel and export pick them up from the generated catalogue. The new code is small: OR in the draft documents' show-if, a list of ids the draft ignores, and the "Not sure" flag for a multi-select.

**Tech Stack:** Node ESM (`node --test`), the catalogue builder, opencc-js, Supabase Postgres (generated migration only), Playwright.

**Spec:** `openspec/changes/ask-work-state/`: `design.md` (D1–D8) and `specs/`.

## Global Constraints

- Work only in `D:/dev/vitally-work-state` on branch `ask-work-state`. Don't touch other worktrees. Never push to `main`, merge or deploy.
- Never start Docker or the local Supabase stack. Database and browser tests run on CI. Give every command a timeout, and never run a server in the foreground. If an approval is needed, report BLOCKED.
- Tax year 2025 is unchanged: `tests/fixtures/intake-catalogue-ty2025.json` is not edited, and its test passes.
- `LOADER_VERSION` stays 4. No hand-written migration. The catalogue migration is written only by `npm run build:intake`; the branch holds exactly one.
- 繁體 only through `npm run build:hant`. Fictional data only.
- Question wording is copied exactly from Task 2.
- Commit messages end with the attribution line the session gives, and name `(#334)`.

## Review Focus

1. **"I'm not sure" leaking onto the 13614-C.** Confirmed on a trial build: without Task 3 the bank question prints in Additional Comments in all three languages. Pinned in Task 3.
2. **A client who switches away from the bank and back** sees the earlier answer, and it never counts while hidden. Pinned in Task 2 (browser rules) and Task 5 (database).
3. **A state together with "I'm not sure"** must be flagged for staff. Pinned in Task 4.
4. **A 2026 case submitted before the change** must still move on. Pinned in Task 5.
5. **An unfinished 2026 draft** must name the new questions as missing at 9.1, not fail at Submit. Pinned in Task 2 through `missingToSubmit`, which 9.1 reads.

---

### Task 1: OR in a show-if line

**Files:**
- Modify: `tools/build-intake-catalogue.mjs` (`parseCondition`)
- Test: `tests/intake-build.test.mjs`

**Interfaces:**
- Produces: a show-if line with the clauses `a = x` and `b = y` joined by ` OR ` builds to `[{ op: "any", groups: [[{ field: "a", op: "eq", value: "x" }], [{ field: "b", op: "eq", value: "y" }]] }]`.

- [ ] **Step 1: Failing tests**, with the file's fixture drafts:
  - `"a show-if joins conditions with OR"`: the shape above.
  - `"a show-if that mixes AND and OR is refused"`: throws `/unreadable condition/`.
  - `"an OR that names an unknown field or option is refused"`: throws `/unknown field/` and `/is not an option of/`.
- [ ] **Step 2:** `node --test tests/intake-build.test.mjs` (timeout 3 min). Expected: the first test fails with "unreadable condition".
- [ ] **Step 3:** In `parseCondition`, handle ` OR ` before the AND split. Return `[null]` when the text also holds ` AND ` or when any clause is unreadable. `checkCondition` already checks `any` groups.
- [ ] **Step 4:** Run the file again. Expected: PASS. `npm run build:intake` changes nothing.
- [ ] **Step 5: Commit** `Catalogue builder: OR in a show-if line (#334)`.

### Task 2: The questions

**Files:**
- Modify: `docs/intake-questions/intake-questions.md`, `docs/intake-questions/intake-questions-senior-v2.md`, `tools/build-intake-catalogue.mjs` (`STEPS`), `src/sample-data.mjs`
- Generated: `src/intake-catalogue-data.mjs`, `src/zh-hant.mjs`, `supabase/migrations/NNN_intake_catalogue_<hash8>.sql`
- Test: `tests/intake-build.test.mjs`, `tests/intake-catalogue.test.mjs`, `tests/sample-data.test.mjs`

**Interfaces:**
- Consumes: Task 1's OR.
- Produces: question ids `work_states` (multi: `pa nj de ny other none not_sure`), `work_states_other` (text), `same_bank_account` (choice: `yes no not_sure`).

- [ ] **Step 1: Failing tests** in `intake-catalogue.test.mjs`, inside `withTaxYear`:
  - `"tax year 2026 asks the work states"`: `findSubstep("about.situation").questions.slice(0, 4)` deep-equals `["multi_state", "work_states", "work_states_other", "claimed_by_other"]`; the option values are the seven above; the English wording is "In which states did you or your spouse work in 2026?" for `{ marital_status: "married" }` and "In which states did you work in 2026?" for `{}`; `missingToSubmit(2, {})` includes `work_states` and not `work_states_other`; `work_states_other` is visible for `{ work_states: ["pa", "other"] }` and hidden for `{ work_states: ["pa"] }`.
  - `"the bank question follows the refund and payment choices"`: for each row below, whether `visibleAnswers(2, { refund_method, payment_method, same_bank_account: "yes" })` keeps `same_bank_account`, and the same truth for `missingToSubmit` without the answer:

    | refund_method | payment_method | shown |
    |---|---|---|
    | direct_deposit | bank_account, other, unset | true |
    | split | bank_account | true |
    | split | other, unset | false |
    | other | bank_account | true |
    | other | other, unset | false |

  - `"the split tip shows only for a split refund"`: for both variants, the second tip's `showIf` is `[{ field: "refund_method", op: "eq", value: "split" }]` and the first tip has none. The first tips contain "not permission to take money" (standard) and "does not let us take money" (senior).
  - `"tax year 2025 asks neither"`: `findQuestion(2, id)` is null for the three ids.
  - `"the work-states tip asks a remote worker for both states"`: the first tip of each variant, in English and 简体, ends with the remote-work sentence of design D8.
- [ ] **Step 2:** `node --test tests/intake-catalogue.test.mjs`. Expected: the new tests fail.
- [ ] **Step 3:** Insert these blocks. In both files Q5.1a and Q5.1b go between Q5.1 and Q5.2, and Q7.3 goes after Q7.2a, before the section's `---`.

Standard version, Section 5:

```markdown
**Q5.1a** In which states did you or your spouse work in {taxYear}? / {taxYear} 年，您或配偶在哪些州工作过？
`work_states` · Multi-select · Required
**Tax years** from 2026
> Not married: In which states did you work in {taxYear}? / {taxYear} 年，您在哪些州工作过？
- `pa` Pennsylvania (PA) / 宾夕法尼亚州（PA）
- `nj` New Jersey (NJ) / 新泽西州（NJ）
- `de` Delaware (DE) / 特拉华州（DE）
- `ny` New York (NY) / 纽约州（NY）
- `other` Another state / 其他州
- `none` Did not work (for example, retired or unemployed) / 没有工作（例如已退休或失业）
- `not_sure` I'm not sure / 不确定
> Tip: Choose every state where you worked, even for a short time. Self-employment and gig work count. If you worked from home for an employer in another state, choose both states: the one you worked from and the one where your employer is. / 请选择所有工作过的州，工作时间很短也要选。自雇和零工也算工作。如果您在家为外州的公司工作，两个州都要选：您在家工作的州，和公司所在的州。
> Tip (show if rule `joint_possible`): Include the states where you and your spouse worked. If neither of you worked, choose "Did not work." / 请把您和配偶工作过的州都选上。如果两人都没有工作，请选择「没有工作」。
> Note for developers: Q5.1a–Q5.1b are PCDC's own questions (#334), not on the paper form. They never print on the 13614-C.

**Q5.1b** Please specify which states / 请说明是哪些州
`work_states_other` · Text · Optional
**Tax years** from 2026
**Show if** `work_states = other`
```

Standard version, Section 7:

```markdown
**Q7.3** May we use the same bank account for your federal, state and city taxes? / 您的联邦税、州税和市税，可以都用同一个银行账户吗？
`same_bank_account` · Single choice · Required
- `yes` Yes / 可以
- `no` No, I want to use a different account or method / 不可以，我想使用其他账户或方式
- `not_sure` I'm not sure / 不确定
**Tax years** from 2026
**Show if** `refund_method = direct_deposit` OR `payment_method = bank_account`
> Tip: This is only your preference, not permission to take money from your account. Staff will confirm the amount and date with you before any payment. / 这只是您的意愿，并不是授权我们扣款。在任何付款之前，工作人员都会先与您确认金额和日期。
> Tip (show if `refund_method = split`): Your refund will still be split the way you chose. This question is only about the bank account for paying a balance due. / 您的退税仍会按您的选择分存多个账户。这个问题只问补税时使用的银行账户。
> Note for developers: PCDC's own question (#334), not on the paper form. It never prints on the 13614-C. Never add a text box or ask for an account number here.
```

Senior version, Section 5:

```markdown
**Q5.1a** In {taxYear}, which states did you or your spouse work in? / {taxYear} 年，您或您爱人在哪些州工作过？
`work_states` · Multi-select · Required
**Tax years** from 2026
> Not married: In {taxYear}, which states did you work in? / {taxYear} 年，您在哪些州工作过？
- `pa` Pennsylvania (PA) / 宾州（PA）
- `nj` New Jersey (NJ) / 新泽西州（NJ）
- `de` Delaware (DE) / 特拉华州（DE）
- `ny` New York (NY) / 纽约州（NY）
- `other` Another state / 其他州
- `none` Did not work (for example, retired or out of work) / 没有工作（比如退休或失业了）
- `not_sure` I'm not sure / 我不确定
> Tip: Choose every state where you worked, even for a few days. Working for yourself and gig work count. If you worked from home and your employer is in another state, choose both states: the one you lived in and the one where your employer is. / 在几个州工作过，就选几个，只做了几天也算。自己做生意、打零工也算。如果您在家上班，公司在别的州，请把两个州都选上：您住的州，和公司在的州。
> Tip (show if rule `joint_possible`): Include the states where you and your spouse worked. If neither of you worked, choose "Did not work." / 请把您和您爱人工作过的州都选上。如果两个人都没有工作，请选「没有工作」。
> Note for developers: Q5.1a–Q5.1b are PCDC's own questions (#334), not on the paper form. They never print on the 13614-C.

**Q5.1b** Please tell us which states / 请告诉我们是哪些州
`work_states_other` · Text · Optional
**Tax years** from 2026
**Show if** `work_states = other`
```

Senior version, Section 7:

```markdown
**Q7.3** Can we use the same bank account for all your taxes: federal, state and city? / 联邦、州、市的税，都用您同一个银行账户，可以吗？
`same_bank_account` · Single choice · Required
- `yes` Yes / 可以
- `no` No, I want to use a different account or method / 不可以，我想用别的账户或别的方法
- `not_sure` I'm not sure / 我不确定
**Tax years** from 2026
**Show if** `refund_method = direct_deposit` OR `payment_method = bank_account`
> Tip: This only tells us what you prefer. It does not let us take money from your account. Before any payment, staff will check the amount and date with you. / 这只是问问您的想法，不是同意我们扣钱。付钱之前，工作人员会先和您确认金额和日期。
> Tip (show if `refund_method = split`): Your refund will still go into more than one account, as you chose. This question is only about the bank account for paying what you owe. / 您的退税还是会分开存进几个账户。这个问题只问补税时用哪个银行账户。
> Note for developers: PCDC's own question (#334), not on the paper form. It never prints on the 13614-C. Never add a text box or ask for an account number here.
```

  In both files' Appendix B, end rows `5` and `7–8` with "PCDC's own questions are not on the paper form: `work_states`, `work_states_other`" and "PCDC's own question is not on the paper form: `same_bank_account`".
- [ ] **Step 4:** In `STEPS`, `about.situation` becomes `multi_state work_states work_states_other claimed_by_other …`, and `refund.payment` ends with `… payment_method_other same_bank_account`.
- [ ] **Step 5:** In `versionTwoAnswers` (`sample-data.mjs`) add `work_states: ["pa"]` and `same_bank_account: "yes"`.
- [ ] **Step 6:** `npm run build:intake` (one new migration) and `npm run build:hant`.
- [ ] **Step 7:** Update the four existing tests that a trial build showed failing. Change only what is listed:
  - `intake-build`, the agreed optional list: add `work_states_other`.
  - `intake-build`, `catalogueFor(2026) names 2026 …`: these are not Rev. 10-2026 changes, so add `const PCDC_2026_IDS = new Set(["work_states", "work_states_other", "same_bank_account"])` beside `REV_2026_IDS`. Filter both sets out, and assert that each PCDC id is in the 2026 catalogue and not in the fixture.
  - `intake-catalogue`, `every step has a sub-step …`: `refund.payment`'s list ends with `same_bank_account`.
  - `sample-data`, `a version-2 sample passes every value check …`: for 2025, `notAsked` is `["work_states", "same_bank_account"]`. Read the rest of the test for other `notAsked` lists that depend on the year.
- [ ] **Step 8:** `npm test` (timeout 10 min) and `npm run build:hant -- --check`. Expected: PASS. The 2025 fixture test passes with no edit to the fixture.
- [ ] **Step 9: Commit** `Ask which states a client works in, and about one bank account (#334)`.

### Task 3: Never on the 13614-C

**Files:**
- Modify: `src/draft-form.mjs`
- Test: `tests/draft-form.test.mjs`

**Interfaces:**
- Consumes: Task 2's ids.
- Produces: `export const NOT_ON_FORM = Object.freeze(["work_states", "work_states_other", "same_bank_account"])`.

- [ ] **Step 1: Failing test** `"PCDC's own questions never print"`, for `en`, `zh-s` and `zh-t` at tax year 2026:
  - answers `{ work_states: ["not_sure"], refund_method: "direct_deposit", same_bank_account: "not_sure" }` give `comments === ""`;
  - answers `{ work_states: ["pa", "other"], work_states_other: "Maryland" }` give no text or comment containing "Maryland";
  - answers `{ multi_state: "not_sure", refund_method: "direct_deposit", same_bank_account: "not_sure" }` give comments equal to those of `{ multi_state: "not_sure", refund_method: "direct_deposit" }`, and not empty;
  - no id of `NOT_ON_FORM` is a key of the form's `text`, `yesNo`, `who`, `choice`, `yesBox` or `multi` map.
- [ ] **Step 2:** `node --test tests/draft-form.test.mjs`. Expected: FAIL; the English comments read "Not sure: May we use the same bank account for your federal, state and city taxes?".
- [ ] **Step 3:** In `draftFields`, drop the `NOT_ON_FORM` keys from `visible` as it is made.
- [ ] **Step 4:** Run again. Expected: PASS, with the 2025 tests unchanged.
- [ ] **Step 5: Commit** `Keep PCDC's own questions off the 13614-C draft (#334)`.

### Task 4: What staff and the export show

**Files:**
- Modify: `src/staff-views.mjs` (`answerRows`)
- Test: `tests/staff-views.test.mjs`, `tests/season-export.test.mjs`

**Interfaces:**
- Consumes: Task 2's ids.

- [ ] **Step 1: Failing staff test** `"PCDC's own questions in the staff answers"`, in tax year 2026 with `v2Panel`:
  - `work_states: ["pa", "nj"]` shows both English labels in one row, not flagged;
  - `work_states: ["pa", "not_sure"]` gives one `is-not-sure` row and "1 answer is "Not sure""; with `inc_tips: "not_sure"` too, the count is 2;
  - with `refund_method: "direct_deposit"` and neither answer, both rows read "Not answered".
- [ ] **Step 2: Export tests** `"PCDC's own questions are exported"`, with an answer whose `season` is 2027: a `work_states` row reads "Pennsylvania (PA); New Jersey (NJ)" and a `same_bank_account` row reads "Yes"; with both choices `other` and a stored `same_bank_account`, there is no such row.
- [ ] **Step 3:** `node --test tests/staff-views.test.mjs tests/season-export.test.mjs`. Expected: only the `["pa", "not_sure"]` assertions fail. The export needs no code.
- [ ] **Step 4:** In `answerRows`, treat an array that includes `NOT_SURE` as a not-sure answer, counted once.
- [ ] **Step 5:** Run again. Expected: PASS.
- [ ] **Step 6: Commit** `Flag "Not sure" in a multi-select, and test the export (#334)`.

### Task 5: The database agrees

**Files:**
- Test: `tests/database-tax-year.mjs`

**Interfaces:**
- Consumes: Task 2's migration; the file's `setSeason`, `emptyDraft`, `save`, `missingOf` and `completeAnswers(base, { taxYear: 2026 })`.

- [ ] **Step 1:** Add `"PCDC's own questions from tax year 2026"`, in season 2027 and restoring the season in `finally`, as its neighbours do:
  - complete answers without `work_states`: SUBMIT is refused with `VALIDATION`, and `missingOf` lists it;
  - `intake_missing` at tax year 2025 lists none of the three ids;
  - `same_bank_account` is missing or not for each row of Task 2's table;
  - `work_states: ["not_sure"]` with `same_bank_account: "no"` submits;
  - a stored `same_bank_account` stays in the row after both choices change to `other`, and SUBMIT is accepted;
  - `work_states: ["ca"]` is refused by SAVE_ANSWERS.
- [ ] **Step 2:** Add `"a case submitted before PCDC's questions moves on"`: submit a complete 2026 case, remove both keys from its answers with `f.sql` (its own workspace only), then take the next staff step that a neighbouring test takes after SUBMIT. It is accepted, and the answers are unchanged.
- [ ] **Step 3: Commit** `Database tests for PCDC's own questions (#334)`, push the branch, and run `gh workflow run database-quick.yml --ref ask-work-state -f files="tests/database-tax-year.mjs tests/database-intake.mjs"`. Watch it with a 20-minute limit. Expected: PASS. If a test fails, read its recorded error before running again.

### Task 6: Browser test and documentation

**Files:**
- Modify: `tests/browser-tax-year-2026.mjs`, `docs/developer/database.md`, `docs/developer/frontend.md`

- [ ] **Step 1:** In the client part, after `multi_state`: tick `work_states` Pennsylvania, then "Did not work" and check that Pennsylvania clears, then tick Pennsylvania and New Jersey.
- [ ] **Step 2:** In `refund.payment`, choose Direct deposit and payment Other: the bank question shows with "not permission to take money". Change the refund to Other: it disappears. Choose Direct deposit again and answer "I'm not sure".
- [ ] **Step 3:** Add both ids to the stored-answers check: `work_states: ["pa", "nj"]`, `same_bank_account: "not_sure"`.
- [ ] **Step 4:** In the staff part, the intake answers show both rows. For each language, the draft's Additional Comments don't contain the bank question's wording in that language.
- [ ] **Step 5:** `docs/developer/database.md`: conditions also join with ` OR `, never mixed with AND, and a draft still never writes `any` itself; add the new migration's row to the table. `docs/developer/frontend.md`: `NOT_ON_FORM`, and that a new question the form doesn't have must be added to it.
- [ ] **Step 6:** `node --check tests/browser-tax-year-2026.mjs` and `npm test`. **Commit** `Browser test and developer guide for PCDC's own questions (#334)`.

### Task 7: Full checks

- [ ] **Step 1:** `npm test`; `npm run build:hant -- --check`; `npm run build:intake` leaves `git status --short` empty; `npx openspec validate ask-work-state`.
- [ ] **Step 2:** Push, then `gh workflow run ci.yml --ref ask-work-state`. Every job must pass on the pushed commit. Review the story's screenshots.
- [ ] **Step 3:** When the PR opens (CLAUDE.md lifecycle steps 8 and 9): merge `main`, delete the branch's catalogue migration, run `npm run build:intake` for the next free number, update its row in `database.md`, and run CI again. The PR body has "Closes #334", the hosted steps from design's Migration Plan, the wording table and the test count before and after. Never merge.
