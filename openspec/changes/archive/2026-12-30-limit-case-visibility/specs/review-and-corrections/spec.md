## MODIFIED Requirements

### Requirement: Only the case's preparer and reviewer answer
The preparer questionnaire SHALL be accepted only from the case's preparer, and the reviewer questionnaire only from the case's reviewer. These are the same checks the hand-off actions already make. Any other persona who can read the case SHALL be refused as the action is refused today, one who can't SHALL be refused with `NOT_FOUND` (capability `case-visibility`), and nothing SHALL be stored.

#### Scenario: Another volunteer cannot submit for the preparer
- **WHEN** an admin who is not the case's preparer sends `SUBMIT_REVIEW` with a valid questionnaire
- **THEN** the database refuses it with `FORBIDDEN`, and no preparer questionnaire is stored
- **AND WHEN** a volunteer who can't read the case sends it
- **THEN** the database refuses it with `NOT_FOUND`, and no preparer questionnaire is stored

#### Scenario: The preparer cannot approve their own case
- **WHEN** the case's preparer sends `APPROVE_REVIEW` with a valid questionnaire
- **THEN** the database refuses it as today, and no reviewer questionnaire is stored

### Requirement: An approved review offers the Exit Form
ViTally SHALL offer "Download Exit Form" for an approved review that has a reviewer questionnaire. On a volunteer's case page, each such review in the Case details' review SHALL have the button, whether or not the viewer is on the case, as long as they can read it. On the office's case page, which has no Case details' review, the Overview SHALL have an Exit Form panel with the button for the latest approved review. If the latest approved review has no questionnaire, there SHALL be no panel: ViTally SHALL NOT fall back to an earlier approved review. Neither SHALL appear for a review with no questionnaire, or before there is an approved review. The office's panel SHALL stay on the case at later stages. What the form prints after a Return to signing is set by "The Exit Form after a Return to signing prints only what ViTally holds".

#### Scenario: A volunteer sees the button on the approved review
- **WHEN** a volunteer opens a case with an approved review that has a reviewer questionnaire
- **THEN** that review in the Case details' review has "Download Exit Form"

#### Scenario: A volunteer not on the case sees the button
- **WHEN** a site coordinator without the Admin role, who is neither the case's preparer nor its reviewer, opens that case
- **THEN** the approved review has "Download Exit Form"

#### Scenario: A review with no questionnaire offers nothing
- **WHEN** a case's approved review has no reviewer questionnaire
- **THEN** neither a volunteer's case page nor the office's has "Download Exit Form"

#### Scenario: The office uses the latest approval
- **WHEN** an office persona opens a case with two approved reviews that each have a questionnaire
- **THEN** the Exit Form panel has one button, and it is for the later review

#### Scenario: No fallback to an earlier approval
- **WHEN** an office persona opens a case whose latest approved review has no questionnaire and an earlier approved review has one
- **THEN** the Overview has no Exit Form panel

#### Scenario: The office's panel stays after filing
- **WHEN** an office persona opens an e-filed case whose approved review has a questionnaire
- **THEN** the Overview still has the Exit Form panel

#### Scenario: The office sees no panel before approval
- **WHEN** an office persona opens a case with no approved review
- **THEN** the Overview has no Exit Form panel

