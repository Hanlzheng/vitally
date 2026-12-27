## MODIFIED Requirements

### Requirement: A client page never makes a draft 13614-C
A draft Form 13614-C SHALL be made only for staff. When anyone who is not staff asks for one, for example with a button added to a client page, the page SHALL open no tab, build no draft, offer no link and show no error. A client SHALL still be able to make the draft Form 14446.

#### Scenario: A forged button on the summary page
- **WHEN** a View Draft 13614-C button is added to a client's summary page and pressed
- **THEN** no tab opens, no draft link appears, and no error is shown

#### Scenario: Staff are unaffected
- **WHEN** the case's preparer chooses English from the Draft 13614-C menu on the case page after the claim
- **THEN** the draft 13614-C opens in its own tab, as before
