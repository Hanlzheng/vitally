## ADDED Requirements

### Requirement: From tax year 2026 the form asks which states the client worked in
For tax year 2026 and later, right after the two-states question, the form SHALL ask, required, in which states the client worked in the tax year. The client SHALL be able to choose several of: Pennsylvania, New Jersey, Delaware, New York, Another state, Did not work, and I'm not sure. Choosing Did not work SHALL clear the other choices, and choosing another choice SHALL clear Did not work. Choosing Another state SHALL open an optional text for the states' names. For tax year 2025 the question SHALL NOT be asked.

#### Scenario: Two states
- **WHEN** a never-married client on a case whose tax year is 2026 opens Your 2026 situation
- **THEN** after the two-states question it asks "In which states did you work in 2026?", and choosing Pennsylvania and New Jersey saves both

#### Scenario: A retired client
- **WHEN** a client who has ticked Pennsylvania chooses "Did not work (for example, retired or unemployed)"
- **THEN** Pennsylvania is cleared, and the question counts as answered

#### Scenario: Another state
- **WHEN** a client chooses Another state and leaves the text empty
- **THEN** the text is offered, and the application can still be submitted

#### Scenario: Not answered
- **WHEN** a client on a case whose tax year is 2026 submits without answering the question
- **THEN** submission is refused, and `work_states` is listed as missing

#### Scenario: Tax year 2025
- **WHEN** a client on a case whose tax year is 2025 opens Your 2025 situation
- **THEN** the question isn't asked, and submission doesn't need it

### Requirement: A remote worker is asked for both states
The work-states question's tip SHALL ask a client who worked from home for an employer in another state to choose both states: the one they worked from and the one where the employer is. It SHALL NOT tell a remote worker to choose only the state they lived in. The preparer decides which state returns are needed.

#### Scenario: The tip in the standard version
- **WHEN** a client on a case whose tax year is 2026 opens the work-states question
- **THEN** its tip includes "If you worked from home for an employer in another state, choose both states: the one you worked from and the one where your employer is." (如果您在家为外州的公司工作，两个州都要选：您在家工作的州，和公司所在的州。)

#### Scenario: The tip in the senior version
- **WHEN** a client using the senior version opens the work-states question
- **THEN** its tip includes "If you worked from home and your employer is in another state, choose both states: the one you lived in and the one where your employer is." (如果您在家上班，公司在别的州，请把两个州都选上：您住的州，和公司在的州。)

### Requirement: The work-states question covers the spouse on a joint return
When filing with the spouse is possible (married, or widowed with the spouse's death in the tax year), the work-states question SHALL ask about the client and the spouse together, and a tip SHALL say to include both. Otherwise it SHALL name no spouse.

#### Scenario: A married client
- **WHEN** a married client on a case whose tax year is 2026 opens Your 2026 situation
- **THEN** it asks "In which states did you or your spouse work in 2026?", with a tip to include the states where both worked

### Requirement: From tax year 2026 the form asks whether one bank account may serve all taxes
For tax year 2026 and later, when the client chose Direct deposit for a refund or Bank account for a balance due, the form SHALL ask, required, "May we use the same bank account for your federal, state and city taxes?" (您的联邦税、州税和市税，可以都用同一个银行账户吗？). The senior version SHALL ask "Can we use the same bank account for all your taxes: federal, state and city?" (联邦、州、市的税，都用您同一个银行账户，可以吗？). The answers SHALL be Yes, "No, I want to use a different account or method", and I'm not sure. Any of the three SHALL allow the application to be submitted. In any other case the question SHALL NOT be asked.

#### Scenario: Direct deposit
- **WHEN** a client on a case whose tax year is 2026 chooses Direct deposit for a refund and Other for a balance due
- **THEN** the question is asked

#### Scenario: Bank account for a balance due
- **WHEN** a client on a case whose tax year is 2026 chooses Other for a refund and Bank account for a balance due
- **THEN** the question is asked

#### Scenario: Neither uses a bank account
- **WHEN** a client on a case whose tax year is 2026 chooses Other for both
- **THEN** the question isn't asked, and submission doesn't need it

#### Scenario: No or not sure
- **WHEN** a client answers "No, I want to use a different account or method" or "I'm not sure", and nothing else is missing
- **THEN** the application can be submitted, and no further question follows

#### Scenario: Tax year 2025
- **WHEN** a client on a case whose tax year is 2025 chooses Direct deposit
- **THEN** the question isn't asked

### Requirement: The bank-account answer is a preference, not permission to debit
The bank-account question SHALL show a hint that the answer is only a preference, not permission to take money, and that staff will confirm the amount and date before any payment. The question SHALL NOT ask for a routing or account number, and SHALL NOT offer a text box.

#### Scenario: The hint
- **WHEN** a client on a case whose tax year is 2026 chooses Direct deposit in the standard version
- **THEN** the question's hint reads "This is only your preference, not permission to take money from your account. Staff will confirm the amount and date with you before any payment."

#### Scenario: Nowhere to type an account number
- **WHEN** that client answers "No, I want to use a different account or method"
- **THEN** no text box opens

### Requirement: The bank-account question and a split refund
A client who chose Split between accounts for a refund SHALL be asked the bank-account question only when they also chose Bank account for a balance due. A tip SHALL then say that the refund will still be split and that the question is only about paying a balance due.

#### Scenario: Split refund, bank account for a balance due
- **WHEN** a client on a case whose tax year is 2026 chooses Split between accounts and Bank account
- **THEN** the question is asked, with the tip about the split refund

#### Scenario: Split refund only
- **WHEN** a client on a case whose tax year is 2026 chooses Split between accounts and, for a balance due, Other
- **THEN** the question isn't asked

### Requirement: The bank-account answer follows the refund and payment choices
When the client changes the refund or balance-due choice and the bank-account question still shows, its answer SHALL be kept. When the question no longer shows, its stored answer SHALL be ignored: the client's summary, the staff answers and the season export SHALL NOT show it, and it SHALL NOT be needed to submit. If the question shows again, the earlier answer SHALL be shown and can be changed.

#### Scenario: One choice still uses a bank account
- **WHEN** a client who chose Direct deposit and Bank account and answered Yes changes the refund to Other
- **THEN** the question still shows Yes

#### Scenario: No choice uses a bank account
- **WHEN** that client also changes the balance due to Other
- **THEN** the question is gone, and neither the summary nor the staff answers show it

#### Scenario: The client goes back
- **WHEN** that client chooses Direct deposit again
- **THEN** the question shows again with Yes chosen

### Requirement: Cases submitted before PCDC's questions are left as they are
A case whose tax year is 2026 or later that was submitted before these questions existed SHALL keep its answers unchanged: no answer SHALL be filled in, and no later step SHALL be refused because one is missing.

#### Scenario: A case submitted earlier
- **WHEN** staff move a tax-year-2026 case with no `work_states` answer to its next step
- **THEN** the step is accepted, and the case's answers are unchanged

## MODIFIED Requirements

### Requirement: The form asks what the case's tax year's 13614-C asks
The intake SHALL ask what Form 13614-C asks for the case's tax year (capability `case-tax-year`): Rev. 10-2025 for tax year 2025, and Rev. 10-2026 for tax year 2026, in both versions of the form. From tax year 2026 it SHALL also ask PCDC's own questions, which the form doesn't have: the states the client worked in, and whether one bank account may serve all taxes. For tax year 2025 every question, option and text SHALL be what it was before Rev. 10-2026 and PCDC's own questions were added.

#### Scenario: Tax year 2025 keeps its questions
- **WHEN** a client on a case whose tax year is 2025 opens the refund and balance-due sub-step, the income sub-steps and the events sub-step
- **THEN** Check by mail, IRS.gov Direct Pay, Installment agreement and Mail payment to the IRS are offered, the energy improvements question is asked, and neither a gig income question nor a bank-account question appears
