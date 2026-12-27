## Context

- Issue #334. The rationale and the rejected alternatives are in `brainstorm.md`.
- A question can be limited to tax years with `**Tax years** from 2026`. The build turns that into a show-if condition that the browser (`holds` in `src/intake-catalogue.mjs`) and the database (`intake_holds`, 070) both evaluate.
- Both evaluators and the loader's check already accept the `any` (OR) condition.
- `draftFields` (`src/draft-form.mjs`) works from `visibleAnswers`. Its Additional Comments list every visible `not_sure` answer.
- The staff panel (`answersPanelV2`) and the season export walk the catalogue, so a new question shows in both without new code.
- Constraints: tax year 2025 equals its fixture text for text; no local Docker; 繁體 is generated; other branches are adding migrations.

## Goals / Non-Goals

**Goals:**
- From tax year 2026, staff know which states a client (and spouse) worked in, and whether one bank account may serve all three taxes.
- Neither answer can reach the 13614-C.

**Non-Goals:**
- Supporting a second state return (#116).
- Permission to debit, or storing account details.
- New document cards, filters or case labels based on these answers.
- Editing answers after submission.

## Decisions

### D1: `work_states`, right after `multi_state`
- **Choice:** Q5.1a `work_states`, Multi-select, Required, tax years from 2026, in `about.situation` after `multi_state`. Options `pa`, `nj`, `de`, `ny`, `other`, `none`, `not_sure`. Q5.1b `work_states_other`, Text, Optional, shown if `work_states = other`, tax years from 2026.
- `none` clears the other choices, and choosing another clears it: the form already treats the value `none` this way in every multi-select. `not_sure` can sit beside a state ("PA, and I'm not sure about the rest").
- The database checks only that each value is one of the options, as for every multi-select. It doesn't refuse `none` beside a state. That needs hand-written SQL, and the form can't produce it.
- **Why:** see brainstorm Q1–Q4.

### D2: One answer covers the spouse
- **Choice:** the wording names the spouse, with a `> Not married:` wording, so the existing "filing with the spouse possible" rule picks. A second tip, shown only by rule `joint_possible`, says to include both people.
- **Why:** staff need the states, and the W-2s show whose they are.

### D3: `same_bank_account`, last in "Refund or payment"
- **Choice:** Q7.3 `same_bank_account`, Single choice, Required, tax years from 2026, in `refund.payment` after `payment_method_other`. Options `yes`, `no`, `not_sure`. It is Single choice, not Yes / No / Not sure, because "No" has its own label.
- **Shown if** `refund_method = direct_deposit` OR `payment_method = bank_account`.

| Refund | Balance due | Asked? |
|---|---|---|
| Direct deposit | any, or not answered yet | Yes |
| Split | Bank account | Yes, with the split tip |
| Split | Other, or not answered yet | No |
| Other | Bank account | Yes |
| Other | Other, or not answered yet | No |

- No text follows "No", so there is nowhere to type an account number.
- **Changing a choice later:** the answer is kept while the question still shows. When it hides, the stored answer is ignored by the summary, staff panel, export and submit check, and returns if the question does. This is how every hidden answer works, so no code is added.

### D4: OR in the draft documents' show-if
- **Choice:** `parseCondition` accepts clauses joined by ` OR ` and returns one condition, `{ op: "any", groups: [[a], [b]] }`. A line that mixes AND and OR is refused.
- **Why:** a named rule would add to the catalogue's `rules` and change the tax-year-2025 fixture. The output shape is one the loader already accepts, so `LOADER_VERSION` stays 4.

### D5: PCDC's own questions never reach the draft
- **Choice:** `draft-form.mjs` exports `NOT_ON_FORM = Object.freeze(["work_states", "work_states_other", "same_bank_account"])`. `draftFields` removes those ids from its visible answers before anything reads them. This covers the draft in all three languages and the editing copy.
- **Alternatives:** a mark in the catalogue (a wider change for three ids); relying on the field map (doesn't stop the "Not sure" line).

### D6: "Not sure" is flagged in a multi-select
- **Choice:** `answerRows` in `staff-views.mjs` treats a list that contains `not_sure` like a single `not_sure`: flagged and counted once. No earlier multi-select offers `not_sure`, so nothing else changes.

### D7: Fictional answers
- **Choice:** `versionTwoAnswers` in `sample-data.mjs` gains `work_states: ["pa"]` and `same_bank_account: "yes"`, so Fill still completes a 2026 draft. On a 2025 draft they are stored but never asked or shown, as `evt_energy` is on a 2026 draft today.

### D8: Wording

繁體 below was made with the project's converter and overrides. `npm run build:hant` writes the final text. The bank question's English and 简体 are Hailey's, word for word. "Not sure" uses the form's own label, "I'm not sure". The 简体 answers use 可以 / 不可以 because the question ends in 可以……吗.

**`work_states`**

| | English | 简体 | 繁體 (generated) |
|---|---|---|---|
| Question, standard | In which states did you or your spouse work in {taxYear}? | {taxYear} 年，您或配偶在哪些州工作过？ | {taxYear} 年，您或配偶在哪些州工作過？ |
| Question, standard, not married | In which states did you work in {taxYear}? | {taxYear} 年，您在哪些州工作过？ | {taxYear} 年，您在哪些州工作過？ |
| Question, senior | In {taxYear}, which states did you or your spouse work in? | {taxYear} 年，您或您爱人在哪些州工作过？ | {taxYear} 年，您或您愛人在哪些州工作過？ |
| Question, senior, not married | In {taxYear}, which states did you work in? | {taxYear} 年，您在哪些州工作过？ | {taxYear} 年，您在哪些州工作過？ |
| `pa`, standard | Pennsylvania (PA) | 宾夕法尼亚州（PA） | 賓夕法尼亞州（PA） |
| `pa`, senior | Pennsylvania (PA) | 宾州（PA） | 賓州（PA） |
| `nj` | New Jersey (NJ) | 新泽西州（NJ） | 新澤西州（NJ） |
| `de` | Delaware (DE) | 特拉华州（DE） | 特拉華州（DE） |
| `ny` | New York (NY) | 纽约州（NY） | 紐約州（NY） |
| `other` | Another state | 其他州 | 其他州 |
| `none`, standard | Did not work (for example, retired or unemployed) | 没有工作（例如已退休或失业） | 沒有工作（例如已退休或失業） |
| `none`, senior | Did not work (for example, retired or out of work) | 没有工作（比如退休或失业了） | 沒有工作（比如退休或失業了） |
| `not_sure`, standard | I'm not sure | 不确定 | 不確定 |
| `not_sure`, senior | I'm not sure | 我不确定 | 我不確定 |
| Tip, standard | Choose every state where you worked, even for a short time. Self-employment and gig work count. If you worked from home for an employer in another state, choose both states: the one you worked from and the one where your employer is. | 请选择所有工作过的州，工作时间很短也要选。自雇和零工也算工作。如果您在家为外州的公司工作，两个州都要选：您在家工作的州，和公司所在的州。 | 請選擇所有工作過的州，工作時間很短也要選。自僱和零工也算工作。如果您在家為外州的公司工作，兩個州都要選：您在家工作的州，和公司所在的州。 |
| Tip, senior | Choose every state where you worked, even for a few days. Working for yourself and gig work count. If you worked from home and your employer is in another state, choose both states: the one you lived in and the one where your employer is. | 在几个州工作过，就选几个，只做了几天也算。自己做生意、打零工也算。如果您在家上班，公司在别的州，请把两个州都选上：您住的州，和公司在的州。 | 在幾個州工作過，就選幾個，只做了幾天也算。自己做生意、打零工也算。如果您在家上班，公司在別的州，請把兩個州都選上：您住的州，和公司在的州。 |
| Joint tip, standard | Include the states where you and your spouse worked. If neither of you worked, choose "Did not work." | 请把您和配偶工作过的州都选上。如果两人都没有工作，请选择“没有工作”。 | 請把您和配偶工作過的州都選上。如果兩人都沒有工作，請選擇“沒有工作”。 |
| Joint tip, senior | Include the states where you and your spouse worked. If neither of you worked, choose "Did not work." | 请把您和您爱人工作过的州都选上。如果两个人都没有工作，请选“没有工作”。 | 請把您和您愛人工作過的州都選上。如果兩個人都沒有工作，請選“沒有工作”。 |
| Follow-up, standard | Please specify which states | 请说明是哪些州 | 請說明是哪些州 |
| Follow-up, senior | Please tell us which states | 请告诉我们是哪些州 | 請告訴我們是哪些州 |

**`same_bank_account`**

| | English | 简体 | 繁體 (generated) |
|---|---|---|---|
| Question, standard | May we use the same bank account for your federal, state and city taxes? | 您的联邦税、州税和市税，可以都用同一个银行账户吗？ | 您的聯邦稅、州稅和市稅，可以都用同一個銀行賬戶嗎？ |
| Question, senior | Can we use the same bank account for all your taxes: federal, state and city? | 联邦、州、市的税，都用您同一个银行账户，可以吗？ | 聯邦、州、市的稅，都用您同一個銀行賬戶，可以嗎？ |
| `yes` | Yes | 可以 | 可以 |
| `no`, standard | No, I want to use a different account or method | 不可以，我想使用其他账户或方式 | 不可以，我想使用其他賬戶或方式 |
| `no`, senior | No, I want to use a different account or method | 不可以，我想用别的账户或别的方法 | 不可以，我想用別的賬戶或別的方法 |
| `not_sure`, standard | I'm not sure | 不确定 | 不確定 |
| `not_sure`, senior | I'm not sure | 我不确定 | 我不確定 |
| Hint, standard | This is only your preference, not permission to take money from your account. Staff will confirm the amount and date with you before any payment. | 这只是您的意愿，并不是授权我们扣款。在任何付款之前，工作人员都会先与您确认金额和日期。 | 這只是您的意願，並不是授權我們扣款。在任何付款之前，工作人員都會先與您確認金額和日期。 |
| Hint, senior | This only tells us what you prefer. It does not let us take money from your account. Before any payment, staff will check the amount and date with you. | 这只是问问您的想法，不是同意我们扣钱。付钱之前，工作人员会先和您确认金额和日期。 | 這只是問問您的想法，不是同意我們扣錢。付錢之前，工作人員會先和您確認金額和日期。 |
| Split tip, standard | Your refund will still be split the way you chose. This question is only about the bank account for paying a balance due. | 您的退税仍会按您的选择分存多个账户。这个问题只问补税时使用的银行账户。 | 您的退稅仍會按您的選擇分存多個賬戶。這個問題只問補稅時使用的銀行賬戶。 |
| Split tip, senior | Your refund will still go into more than one account, as you chose. This question is only about the bank account for paying what you owe. | 您的退税还是会分开存进几个账户。这个问题只问补税时用哪个银行账户。 | 您的退稅還是會分開存進幾個賬戶。這個問題只問補稅時用哪個銀行賬戶。 |

## Risks / Trade-offs

- [Risk] A "Not sure" line prints on the 13614-C. → A test answers both questions "I'm not sure" and checks every text and Additional Comments, in all three languages.
- [Risk] Tax year 2025 changes. → The 2025 fixture test stays as it is.
- [Risk] Some states tax remote work by the employer's state (NY, PA and DE can; NJ does for some residents of other states). → The tip asks a client who worked from home for an employer in another state to choose both states, and the preparer decides which returns are needed (Hailey, 2026-12-27).
- [Risk] A client reads "Yes" as permission to debit. → The hint shows in both versions, and a test pins its text.
- [Trade-off] A client with an unfinished 2026 draft must answer one or two more questions before submitting. → Accepted.
- [Trade-off] Staff can't record an answer on a case that is already submitted. → Accepted; they ask at the interview.

## Migration Plan

- One generated file, `NNN_intake_catalogue_<hash8>.sql`. On 2026-12-27 `main` ends at 073, and two unmerged branches both use 074. When the PR opens, merge `main`, delete the branch's catalogue migration and run `npm run build:intake` again to get the next free number.
- **On hosted, after approval:**
  1. Read-only check: `select id, current_season from public.workspaces`. A workspace in season 2027 or later gets the questions at once.
  2. Apply the migration, then merge straight away. The migration must go first, because an old database refuses answers to questions it doesn't know. Until the new page loads, a 2026 client who submits is told an answer is missing, so keep the gap short and avoid opening hours.
- **Rollback:** a later catalogue migration without the questions, and revert the code. Stored answers stay in their rows.

## Open Questions

1. **The state list** (PA, NJ, DE, NY). Owner: PCDC, through Hailey. Affects options and wording only.
2. **Chinese wording review** of everything except the bank question and the remote-work sentence, which are Hailey's. Owner: Hailey. Affects text only.
