## MODIFIED Requirements

### Requirement: Only a cleared staff member reads case data
Every SELECT policy that gives a `staff` member access to case data SHALL require the caller to be cleared. These policies are on:
- admin_followups, assistance_items, case_contacts, case_document_cards, case_events, case_label_links, case_labels, case_materials, cases;
- client_events, contact_attempts, contact_log, contact_log_versions, document_requests, documents;
- filing_attempts, filing_notes, filing_returns;
- preparation_participants, preparer_questionnaires, preparer_shaded_fields, return_to_signing_exit_forms, reviewer_questionnaires, reviews.

The check SHALL be the no-argument `vitally_policy.cleared_workspace_id()`, used as an uncorrelated subquery so it is evaluated once per statement. Which of those rows a cleared staff member then reads is set by capability `case-visibility`. `case_client_folders` also holds case data. It SHALL have no policy and no grant, so nobody reads it directly, cleared or not. A client's access through the same policies SHALL NOT change. `people` SHALL NOT be gated, so an uncleared staff member still reads their own row and the other staff names. `posted_updates` holds no case data and SHALL NOT be gated by clearance: its audience policy (capability `posted-updates`) lets an uncleared staff member read the updates addressed to them. The same holds for `update_deletions`, the short record of a deleted update.

#### Scenario: An uncleared staff member reads nothing
- **WHEN** a staff member who is not cleared reads each of the 24 tables
- **THEN** they get no rows

#### Scenario: They still read people
- **WHEN** a staff member who is not cleared reads `people`
- **THEN** they get their own row and the default follow-up person's row

#### Scenario: A cleared staff member reads as before
- **WHEN** a cleared staff member reads each of the 24 tables
- **THEN** they get the rows of the cases they can see, and the label names of their workspace

#### Scenario: Clients are unchanged
- **WHEN** a client reads their own case, documents and requests
- **THEN** they get the same rows as before this change

#### Scenario: Live updates stop
- **WHEN** an uncleared staff member is subscribed to changes on `cases` and on the access signals, and a case changes
- **THEN** they receive no change and no signal

#### Scenario: Every case-data policy is gated
- **WHEN** the database catalog is read
- **THEN** every policy with a staff branch, except on `people`, `posted_updates` and `update_deletions`, calls `vitally_policy.cleared_workspace_id()`

#### Scenario: Evaluated once per statement
- **WHEN** a cleared staff member reads many rows of `cases` in one statement
- **THEN** the plan evaluates `vitally_policy.cleared_workspace_id()` once, as an InitPlan, not per row

#### Scenario: The table nobody reads directly
- **WHEN** a cleared admin, an uncleared staff member, a client and an anonymous caller each read `case_client_folders`
- **THEN** each is refused, and no row is returned

### Requirement: The case RPCs refuse an uncleared staff member first
`vitally_apply_action`, `vitally_assistance_action`, `vitally_close_unsigned`, `vitally_create_case`, `vitally_log_contact`, `vitally_edit_contact`, `vitally_set_case_label`, `vitally_save_label`, `vitally_client_folder`, `vitally_set_client_folder` and `vitally_show_client_folder` SHALL refuse a `staff` caller who is not cleared with `NOT_CLEARED` (SQLSTATE VT009). The refusal SHALL come after the caller is resolved and before any case, item, contact, label or receipt is read. Nothing SHALL be written, and no receipt SHALL be stored. A client caller SHALL NOT be checked. `vitally_save_volunteer` SHALL NOT be checked.

#### Scenario: Each case RPC
- **WHEN** an uncleared staff member calls each of the eleven RPCs
- **THEN** each is refused with `NOT_CLEARED`, and nothing changes

#### Scenario: An unknown id
- **WHEN** an uncleared staff member calls `vitally_apply_action` with a case id that does not exist
- **THEN** it is refused with `NOT_CLEARED`, not `NOT_FOUND`

#### Scenario: A replay
- **WHEN** a staff member who lost clearance repeats an action id that succeeded while they were cleared
- **THEN** it is refused with `NOT_CLEARED`

#### Scenario: A client is not checked
- **WHEN** a client submits their application
- **THEN** it succeeds as before

#### Scenario: An uncleared admin can still save a volunteer
- **WHEN** an admin with no roles saves their own certificates and Admin role through `vitally_save_volunteer`
- **THEN** the save succeeds, and they are cleared
