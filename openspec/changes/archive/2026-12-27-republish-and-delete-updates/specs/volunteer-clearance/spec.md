## MODIFIED Requirements

### Requirement: Only a cleared staff member reads case data
Every SELECT policy that gives a `staff` member access to case data SHALL require the caller to be cleared. These policies are on:
- admin_followups, assistance_items, case_contacts, case_document_cards, case_events, case_label_links, case_labels, case_materials, cases;
- client_events, contact_attempts, contact_log, contact_log_versions, document_requests, documents;
- filing_attempts, filing_notes, filing_returns;
- preparation_participants, preparer_questionnaires, preparer_shaded_fields, reviewer_questionnaires, reviews.

The check SHALL be the no-argument `vitally_policy.cleared_workspace_id()`, used as an uncorrelated subquery so it is evaluated once per statement. A client's access through the same policies SHALL NOT change. `people` SHALL NOT be gated, so an uncleared staff member still reads their own row and the other staff names. `posted_updates` holds no case data and SHALL NOT be gated by clearance: its audience policy (capability `posted-updates`) lets an uncleared staff member read the updates addressed to them. The same holds for `update_deletions`, the short record of a deleted update.

#### Scenario: An uncleared staff member reads nothing
- **WHEN** a staff member who is not cleared reads each of the 23 tables
- **THEN** they get no rows

#### Scenario: They still read people
- **WHEN** a staff member who is not cleared reads `people`
- **THEN** they get their own row and the default follow-up person's row

#### Scenario: A cleared staff member reads as before
- **WHEN** a cleared staff member reads each of the 23 tables
- **THEN** they get the same rows a staff member got before this change, and the label tables' rows of their workspace on cases they can see

#### Scenario: Clients are unchanged
- **WHEN** a client reads their own case, documents and requests
- **THEN** they get the same rows as before this change

#### Scenario: Live updates stop
- **WHEN** an uncleared staff member is subscribed to changes on `cases`, and a case changes
- **THEN** they receive no change

#### Scenario: Every case-data policy is gated
- **WHEN** the database catalog is read
- **THEN** every policy with a staff branch, except on `people`, `posted_updates` and `update_deletions`, calls `vitally_policy.cleared_workspace_id()`

#### Scenario: Evaluated once per statement
- **WHEN** a cleared staff member reads many rows of `cases` in one statement
- **THEN** the plan evaluates `vitally_policy.cleared_workspace_id()` once, as an InitPlan, not per row

### Requirement: Dialogs on the roster ceiling keep their submit
A dialog whose RPC checks only the workspace admin answer (a site coordinator, or the Admin role this season), or only that the caller is staff (Notifications), SHALL NOT be replaced when effective capabilities change. These are the volunteer drawer, Send invitation, Cancel invitation, Deactivate account, Who has read it, Unpublish, Publish again, Delete (a draft or an update), Change the SIDN and Notifications.

#### Scenario: A ceiling drawer is not replaced
- **WHEN** a cleared site coordinator has the volunteer drawer open, loses the Admin role, and the window re-reads its clearance
- **THEN** the volunteer drawer keeps its Save button
