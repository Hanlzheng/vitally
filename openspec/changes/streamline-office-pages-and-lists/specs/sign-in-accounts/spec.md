## MODIFIED Requirements

### Requirement: The Roster shows each volunteer's account
Each Roster row SHALL show an Account column with "Not created", "Invited", "Active" or "Deactivated". Once the volunteer has passed the site check, the Edit drawer's Account section SHALL also show "Signed in as <name>" with the name they entered; the row SHALL NOT.

#### Scenario: The four states
- **WHEN** the Roster has a volunteer with no account, one invited, one active and one deactivated
- **THEN** their Account column shows "Not created", "Invited", "Active" and "Deactivated"

#### Scenario: The signed-in name
- **WHEN** a volunteer entered "Rowan P." at the site check
- **THEN** their drawer shows "Signed in as Rowan P.", and their row shows only "Active"
