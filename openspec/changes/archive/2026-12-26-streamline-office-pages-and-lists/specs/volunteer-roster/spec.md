## MODIFIED Requirements

### Requirement: An admin can search and filter the Roster
The Roster SHALL have:
- a search box, "Name, email or phone", matching all three without regard to case;
- a role filter offering All roles and each of Greeter, Intaker, Preparer, Reviewer and Admin;
- a Show filter offering "Everyone" and "Uploads to review". Uploads to review keeps the volunteers who have a Form 13615 or photo ID sent date set. The Show filter's views SHALL be one list, so a later view is one more entry.

The role filter and the Show filter SHALL be filter menus (capability `staff-page-layout`), in one row with the search, Export CSV and Add a volunteer. Add a volunteer SHALL be there while the list loads and when it couldn't load. Clear SHALL turn off both filters and leave the search.

A row SHALL be shown only if it passes all three. When nothing passes, the table SHALL say so.

#### Scenario: Search by phone
- **WHEN** an admin types part of a volunteer's phone number
- **THEN** only volunteers whose name, email or phone contains it are shown

#### Scenario: Filter by role
- **WHEN** an admin chooses Reviewer
- **THEN** only volunteers with the Reviewer role are shown

#### Scenario: Search and filter together
- **WHEN** an admin chooses Reviewer and types a name that matches only a Preparer
- **THEN** no rows are shown, and the table says nobody matches

#### Scenario: Uploads to review
- **WHEN** an admin chooses Show: Uploads to review
- **THEN** only volunteers with a Form 13615 or photo ID sent date set are shown

#### Scenario: Show and role together
- **WHEN** an admin chooses Uploads to review and Preparer
- **THEN** only Preparers with a sent date set are shown

#### Scenario: Clear
- **WHEN** an admin has chosen Reviewer, typed "kerr", and presses Clear
- **THEN** every role is shown again, still narrowed to "kerr"

### Requirement: The Roster lists the current season's volunteers and whether each is cleared
The Roster SHALL list every volunteer with a roster entry for the workspace's current season, one row each. Each row SHALL show:
- the name, and a small Remote mark when they work remotely or both;
- email and phone;
- their roles, and their confirmed certificates, as plain text;
- their languages;
- their account: "Not created", "Invited", "Active" or "Deactivated";
- whether they are cleared, and if not, what is missing, in this order:
  - their Form 13615 when they have no roles;
  - the photo ID check when they are new and unchecked;
  - "SC certificate missing" when they are a site coordinator without SC confirmed;
  - "No account yet" when they have no account, "Hasn't signed in yet" when it is invited, or "Account deactivated" when it is deactivated;
- "Form 13615 to review" when their Form 13615 sent date is set, and "Photo ID to review" when their photo ID sent date is set, whether or not they are cleared;
- an Edit button.

Apart from the Remote mark, only what needs attention SHALL be colored: Not cleared, an upload to review, and an account that isn't active. The row SHALL NOT show the name the volunteer signed in with; the Edit drawer does.

A volunteer with no roles SHALL show "No roles recorded", and one with no certificates SHALL show "None recorded". Each volunteer's row SHALL say whether they are cleared and, if not, why. The page SHALL show no season label. Roster records, including the sent dates, SHALL stay readable only by workspace admins.

#### Scenario: The list
- **WHEN** an admin opens the Roster
- **THEN** every volunteer on the current season's roster has one row with those columns

#### Scenario: A staff member nobody has recorded yet
- **WHEN** a staff member created by the roster command appears on the Roster before anyone has recorded them
- **THEN** their row shows the email from their account, "No roles recorded", "Active", and that they are not cleared because their Form 13615 is missing

#### Scenario: A cleared volunteer
- **WHEN** a volunteer with an active account has Preparer with VSC, IT&QR and Basic confirmed, and is not marked new
- **THEN** their row shows them as cleared

#### Scenario: New and not yet checked
- **WHEN** a volunteer with an active account has Greeter with VSC, and is marked new with no photo ID check
- **THEN** their row says the photo ID check is missing

#### Scenario: Waiting for review
- **WHEN** a volunteer with no roles has marked their Form 13615 as sent
- **THEN** their row shows their Form 13615 missing and "Form 13615 to review"

#### Scenario: Others' sent dates stay hidden
- **WHEN** a staff member who is not a workspace admin reads the roster entries
- **THEN** they get no rows, so no sent date of anyone

#### Scenario: A site coordinator without SC
- **WHEN** a site coordinator with an active account has the Admin role with VSC and IT&QR, is not marked new, and has no SC
- **THEN** their row shows not cleared, with "SC certificate missing"

#### Scenario: Roles but no account
- **WHEN** a volunteer with no sign-in has Preparer with its certificates and is not marked new
- **THEN** their row shows "Not created" and not cleared, with "No account yet"

#### Scenario: Invited
- **WHEN** a volunteer with roles has an invited account
- **THEN** their row shows "Invited" and not cleared, with "Hasn't signed in yet"

#### Scenario: Deactivated
- **WHEN** a volunteer with roles has a deactivated account
- **THEN** their row shows "Deactivated" and not cleared, with "Account deactivated"
