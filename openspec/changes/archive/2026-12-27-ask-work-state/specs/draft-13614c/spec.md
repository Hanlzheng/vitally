## ADDED Requirements

### Requirement: PCDC's own questions never print on the draft
The answers to PCDC's own questions, which Form 13614-C doesn't ask (`work_states`, `work_states_other` and `same_bank_account`), SHALL NOT appear anywhere on the draft Form 13614-C or the preparer's editing copy, in any language. This includes Additional Comments: a "Not sure" answer to one of them SHALL NOT be listed there.

#### Scenario: Not sure about both
- **WHEN** the draft is built in English, Simplified Chinese and Traditional Chinese for a tax-year-2026 case whose client answered "I'm not sure" to both questions and to nothing else
- **THEN** no draft quotes either question, and Additional Comments has no "Not sure" line

#### Scenario: Another state's name
- **WHEN** the draft is built for a client who chose Another state and typed "Maryland"
- **THEN** "Maryland" appears nowhere on the draft

#### Scenario: Other "Not sure" answers still print
- **WHEN** the draft is built for a client who answered "I'm not sure" to the two-states question and to the bank-account question
- **THEN** Additional Comments quotes the two-states question only
