## ADDED Requirements

### Requirement: The export includes PCDC's own questions
`intake-answers.csv` SHALL include the answers to PCDC's own questions (`work_states`, `work_states_other` and `same_bank_account`) under the same rule as every other question: one row for each answered question the case's form shows.

#### Scenario: Both answered
- **WHEN** a season-2027 case whose client worked in Pennsylvania and New Jersey, chose Direct deposit and answered Yes to the bank-account question is exported
- **THEN** `intake-answers.csv` has a `work_states` row with both states joined with "; " and a `same_bank_account` row reading "Yes"

#### Scenario: A hidden bank-account answer
- **WHEN** the client of an exported case answered the bank-account question, then chose Other for both the refund and the balance due
- **THEN** `intake-answers.csv` has no `same_bank_account` row for that case
