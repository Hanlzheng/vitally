## MODIFIED Requirements

### Requirement: My profile shows the office's records read-only
My profile SHALL show:
- this season's roles and confirmed certificates, read-only, under "Managed by the office";
- the email, as plain text, with "Your email is how you sign in.";
- the account status, read-only.

The person's own details SHALL be on the left with each label beside its control, and this season's records, the shifts and Form 13615 on the right; where there is no room for two columns, they SHALL be one under the other. The screen SHALL offer no way to change these. The text SHALL be English only.

#### Scenario: Roles and certificates
- **WHEN** a cleared Reviewer opens My profile
- **THEN** they see Reviewer and their confirmed certificates and "Managed by the office", with no line naming the site coordinator, and no control that changes them

#### Scenario: Email locked
- **WHEN** a cleared Preparer opens My profile
- **THEN** the email is shown as text with "Your email is how you sign in.", and there is no box to edit it
