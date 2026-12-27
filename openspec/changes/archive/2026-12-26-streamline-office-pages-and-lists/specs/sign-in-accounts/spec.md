## MODIFIED Requirements

### Requirement: The Roster shows each volunteer's account
Each Roster row SHALL show an Account column with "Not created", "Invited", "Active" or "Deactivated". Once the volunteer has passed the site check, the Edit drawer's Account section SHALL also show "Signed in as <name>" with the name they entered; the row SHALL NOT.

#### Scenario: The four states
- **WHEN** the Roster has a volunteer with no account, one invited, one active and one deactivated
- **THEN** their Account column shows "Not created", "Invited", "Active" and "Deactivated"

#### Scenario: The signed-in name
- **WHEN** a volunteer entered "Rowan P." at the site check
- **THEN** their drawer shows "Signed in as Rowan P.", and their row shows only "Active"

### Requirement: A volunteer confirms the site at first sign-in
A signed-in volunteer whose account is `invited` SHALL see "Confirm your site" instead of the setup screen or the work, and SHALL enter their name (required, at most 80 characters) and the site's SIDN. Client invitations SHALL have no site check.

The SIDN SHALL be a workspace setting, `S` followed by eight digits, set by a site coordinator on Season settings (capability `season-settings`). No signed-in user SHALL read it. Spaces, hyphens and letter case in the number entered SHALL be ignored. The repository, the seed, the tests and screenshots SHALL use fictional numbers only.

The check SHALL be a database RPC for the caller's own account. In order:
- an invitation past its `expires_at` SHALL be cancelled, and the window SHALL say "This invitation was cancelled. Ask your site coordinator to invite you again.";
- a missing name SHALL be refused with `VALIDATION` (`NO_NAME`), "Enter your name.", and counts as no attempt;
- a blank SIDN SHALL be refused with `VALIDATION` (`NO_SIDN`), "Enter this site's SIDN.", and counts as no attempt;
- a workspace with no SIDN SHALL refuse with `VALIDATION` (`SITE_NOT_SET`), "This site isn't set up for sign-in yet. Ask your site coordinator.", and counts as no attempt;
- the right SIDN SHALL make the account `active` with `activated_at`, and store the name as the volunteer's signed-in name;
- a wrong SIDN SHALL keep the account `invited`, count one attempt, and say "That isn't this site's number.";
- the fifth wrong SIDN SHALL cancel the invitation, as Cancel invitation does.

When the RPC answers `FORBIDDEN` because the invitation was cancelled meanwhile, the window SHALL show the cancelled message; when it answers `INVALID_TRANSITION` because an earlier press already passed, the window SHALL read the clearance again and move on.

The signed-in name SHALL be stored on the admin-only volunteer profile, never on the person. The RPC SHALL be refused with `FORBIDDEN` for a caller with no `invited` volunteer account of their own, and with `INVALID_TRANSITION` once the account is not `invited`.

#### Scenario: The right number
- **WHEN** an invited volunteer enters their name and the site's SIDN
- **THEN** their account is `active`, the Roster shows "Active", the volunteer's Edit drawer shows "Signed in as <name>", and they see "Finish your setup for this season" until they are cleared

#### Scenario: A wrong number
- **WHEN** an invited volunteer enters another SIDN
- **THEN** they see "That isn't this site's number.", and their account is still `invited`

#### Scenario: Five wrong numbers
- **WHEN** an invited volunteer enters a wrong SIDN for the fifth time
- **THEN** the invitation is cancelled, and the volunteer has no access

#### Scenario: No case data before the check
- **WHEN** an invited volunteer with roles and certificates has signed in but not passed the site check
- **THEN** they read no cases, documents, document requests or client events, and every case action is refused with `NOT_CLEARED`

#### Scenario: A SIDN changed on Season settings
- **WHEN** a site coordinator changes the SIDN on Season settings, and an invited volunteer then enters the old number
- **THEN** they see "That isn't this site's number.", and the new number passes
