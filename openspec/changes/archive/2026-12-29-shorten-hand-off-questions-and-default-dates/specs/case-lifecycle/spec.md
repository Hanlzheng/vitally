## MODIFIED Requirements

### Requirement: Return to signing can record the corrected Exit Form values
The Return to signing… confirmation SHALL offer, after "The fix is done.", optional corrected Exit Form values:
- a Federal group and a State group, each only for a return that has a filing method on the case;
- the five Local groups (NPT, BIRT, EET, SIT, PAIBWTR);
- a Remarks box.

Each group SHALL be collapsible, closed and empty when the dialog opens, and SHALL have "Clear this section". Nothing SHALL be filled in from the review's questionnaire. A group the admin typed in SHALL stay open when the dialog is shown again after a refusal.

A group SHALL ask the same fields, under the same rules, as the reviewer questionnaire's Exit Form groups. That includes the rule that no account number, routing number or other banking detail is ever stored. Three things differ:
- a settled return's group (its method set and its result not `rejected`) SHALL show that method as fixed, with no choice;
- the rejected return's group SHALL let the admin choose E-file or Paper;
- a group's debit date SHALL start empty, and "Clear this section" SHALL empty it.

`RETURN_TO_SIGNING` SHALL accept, besides `confirmed`, an optional `exitForm` in the reviewer questionnaire's shape and an optional `remarks` of up to 2000 characters. The database SHALL refuse the action with `VALIDATION`, changing nothing, when:
- `exitForm` breaks the reviewer questionnaire's Exit Form rules;
- it carries any other key;
- it has a Federal or State group for a return with no method on the case;
- a settled return's group has a different method.

When at least one group or Remarks is given, the values SHALL be stored once for that Return to signing and SHALL never be changed afterwards. With none, nothing SHALL be stored, and the move SHALL behave as before this change.

#### Scenario: The values are optional
- **WHEN** an admin returns a Rejected case to signing, ticking only "The fix is done."
- **THEN** the case is at Ready to exit, and no corrected Exit Form values are stored

#### Scenario: The values are stored with the move
- **WHEN** the federal return was rejected and the state return accepted, and the admin returns the case to signing with Federal (e-file, refund 1,250.00, direct deposit), State (refund 85.00, check) and Remarks "Corrected dependent SSN"
- **THEN** the case is at Ready to exit, and the stored values hold the Federal and State groups and the Remarks

#### Scenario: The groups start empty and closed
- **WHEN** an admin opens Return to signing… on a case whose approved review has Exit Form values
- **THEN** every group in the dialog is closed and empty, its debit date included, and the Remarks box is empty

#### Scenario: A settled return's method is fixed
- **WHEN** an admin opens Return to signing… on a case whose state return was e-filed and accepted
- **THEN** the State group shows E-file as fixed, with no Paper choice

#### Scenario: A settled method can't be changed
- **WHEN** `RETURN_TO_SIGNING` carries a State group with method `paper` for a case whose state return was e-filed and accepted
- **THEN** the database refuses it with `VALIDATION`, and the case stays Rejected

#### Scenario: No group for a return the case doesn't have
- **WHEN** `RETURN_TO_SIGNING` carries a State group for a case with no state filing method
- **THEN** the database refuses it with `VALIDATION`, and the case stays Rejected

#### Scenario: Banking details are refused
- **WHEN** `RETURN_TO_SIGNING` carries a Federal group with refund by direct deposit and an `accountNumber`
- **THEN** the database refuses it with `VALIDATION`, nothing is stored, and the case stays Rejected
