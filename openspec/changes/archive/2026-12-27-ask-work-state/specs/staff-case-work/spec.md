## ADDED Requirements

### Requirement: Staff see PCDC's own questions with the other intake answers
"What the client told us" SHALL show the answers to PCDC's own questions (the states the client worked in, and the bank-account question) in their sub-steps, in English, in the wording that client saw. A required one that shows but has no answer SHALL read "Not answered". An answer with several choices that includes "I'm not sure" SHALL be flagged "Not sure" and counted once, as a single "Not sure" answer is.

#### Scenario: The answers show
- **WHEN** staff open the answers of a tax-year-2026 client who worked in Pennsylvania and New Jersey and answered Yes to the bank-account question
- **THEN** the states row reads both states, and the bank-account row reads "Yes"

#### Scenario: A state and not sure
- **WHEN** staff open the answers of a client who chose Pennsylvania and "I'm not sure"
- **THEN** the row shows both, is flagged "Not sure", and adds one to the "Not sure" count

#### Scenario: A case submitted before the questions existed
- **WHEN** staff open the answers of a tax-year-2026 case submitted without them, whose client chose Direct deposit
- **THEN** both rows read "Not answered"
