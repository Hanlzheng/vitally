## MODIFIED Requirements

### Requirement: Only a cleared staff member reads case data
Every SELECT policy that gives a `staff` member access to case data SHALL require the caller to be cleared. These policies are on:
- admin_followups, assistance_items, case_contacts, case_document_cards, case_events, case_label_links, case_labels, case_materials, cases;
- client_events, contact_attempts, contact_log, contact_log_versions, document_requests, documents;
- filing_attempts, filing_notes, filing_returns;
- preparation_participants, preparer_questionnaires, preparer_shaded_fields, return_to_signing_exit_forms, reviewer_questionnaires, reviews.

The check SHALL be the no-argument `vitally_policy.cleared_workspace_id()`, used as an uncorrelated subquery so it is evaluated once per statement. Which of those rows a cleared staff member then reads is set by capability `case-visibility`. A client's access through the same policies SHALL NOT change. `people` SHALL NOT be gated, so an uncleared staff member still reads their own row and the other staff names. `posted_updates` holds no case data and SHALL NOT be gated by clearance: its audience policy (capability `posted-updates`) lets an uncleared staff member read the updates addressed to them. The same holds for `update_deletions`, the short record of a deleted update.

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

### Requirement: The caller's capabilities come from their roles
For a `staff` caller, every public RPC SHALL use effective capabilities: the union of the capabilities of the caller's current-season roles. A caller with no roles SHALL have no effective capabilities. There SHALL be no ceiling: `people.capabilities` is the mirror of the same roles (requirement "A person's capabilities mirror this season's roles while they have a sign-in"). The role capabilities SHALL be:
- Greeter: none;
- Intaker: `receive_documents`, `assist`;
- Preparer: `prepare`;
- Reviewer: `prepare`, `review`;
- Admin: `admin`, `followup`, `assist`, `receive_documents`.

Checks of another person's capability, for example that a follow-up assignee has `followup`, SHALL read that person's `people.capabilities`. The default follow-up person SHALL instead be accepted when they are a site coordinator or hold `followup` (capability `sign-in`). The person an admin assigns as a case's preparer or reviewer (`ASSIGN_CASE`, capability `volunteer-workload`) SHALL have their `prepare` or `review` read from their effective capabilities. The Roster's admin check SHALL be the workspace admin check (capability `volunteer-roster`). Independent review SHALL be unchanged: a preparation participant SHALL still be refused the review with `SELF_REVIEW`.

#### Scenario: A role narrower than the ceiling
- **WHEN** a cleared staff member whose only role is Preparer has `prepare` and `review` written directly into `people.capabilities`, and claims a review
- **THEN** the stored capabilities stay `prepare`, and the claim is refused with `NOT_FOUND`, because a case waiting for a reviewer is not in their list

#### Scenario: A role wider than the ceiling
- **WHEN** a cleared staff member whose only role is Reviewer has only `review` written directly into `people.capabilities`, and claims preparation
- **THEN** the stored capabilities stay `prepare` and `review`, and the claim succeeds

#### Scenario: Creating an assisted case
- **WHEN** a cleared site coordinator whose only role is Intaker creates an assisted case
- **THEN** it is refused with `FORBIDDEN`

#### Scenario: The self-review rule still holds
- **WHEN** a cleared Reviewer is a case's current preparer and tries to claim its review
- **THEN** the claim is refused with `SELF_REVIEW`

#### Scenario: Assigning a reviewer whose role is narrower than the ceiling
- **WHEN** an admin assigns, as a case's reviewer, a cleared person whose only role is Preparer
- **THEN** it is refused with `INELIGIBLE`

### Requirement: A refusal makes a cleared window re-read its clearance
When an action in a cleared staff window is refused with `FORBIDDEN` or `INELIGIBLE`, or a claim is refused with `NOT_FOUND`, the window SHALL re-read `vitally_my_clearance()`. The refusal SHALL stay on screen while the buttons follow the answer. An `INELIGIBLE` refusal for assigning someone who is not cleared SHALL also cause the re-read.

#### Scenario: A narrowed role is noticed on the refusal
- **WHEN** a cleared staff member whose roles were Preparer and Reviewer loses Reviewer while their window is open, and they press Claim review on a case
- **THEN** the claim is refused with `NOT_FOUND`, the refusal stays on screen, and no claim-review button is offered any more

#### Scenario: Assigning someone uncleared
- **WHEN** a cleared admin assigns a case's preparer to a person who is not cleared, and the assignment is refused with `INELIGIBLE`
- **THEN** the window re-reads its clearance once, the refusal stays on screen, and the admin's buttons are unchanged

### Requirement: Losing or gaining effective Admin keeps the person in place
When a re-read changes which sides a cleared staff member has (see staff-workspaces: the office side is any of `admin`, `followup`, `assist` or `receive_documents`; the Cases side is `prepare` or `review`), the window SHALL follow these rules without a reload.

**Losing the side the window is on** SHALL move the window to the side that remains:
- **Follow-ups** SHALL stay on the same screen, which becomes the Work board, and the reverse.
- **All cases** SHALL move to the Work board.
- **A case page** SHALL stay on the same case, shown as the other side's case page, while the person can still read that case. Otherwise it SHALL close (capability `case-visibility`).
- **The Roster, Post an update, Season settings, the Schedule and My profile** SHALL NOT move.

**Gaining a side** SHALL show the switch and SHALL NOT change the screen or the workspace. The remembered side SHALL change only when the person presses the switch.

**Losing the other side** SHALL remove the switch and SHALL NOT move the window.

All cases SHALL stay effective Admin's: losing effective `admin` on All cases SHALL move the window to its home, even when an office side remains.

#### Scenario: Losing Admin on Follow-ups
- **WHEN** a cleared admin who is also a Preparer is on Follow-ups, loses the Admin role, and the window re-reads its clearance
- **THEN** the same screen shows the Work board, without the All cases link and without the switch

#### Scenario: Losing Admin on All cases
- **WHEN** a cleared admin who is also a Preparer is on All cases, loses the Admin role, and the window re-reads its clearance
- **THEN** the window shows the Work board, and a later gain of Admin does not return them to All cases by itself

#### Scenario: Losing Admin on an office case page
- **WHEN** a cleared admin who is also a Preparer has open a case they prepare, loses the Admin role, and the window re-reads its clearance
- **THEN** the same case shows as the volunteer case page, with no office actions

#### Scenario: Losing Admin on someone else's case
- **WHEN** a cleared admin who is also a Preparer has open a case another volunteer prepares, loses the Admin role, and the window re-reads its clearance
- **THEN** the page closes to the Work board with "You can't open this case any more. It may have been given to someone else.", and no part of the case stays on the page (capability `case-visibility`)

#### Scenario: Gaining Admin on the work board
- **WHEN** a cleared Preparer is on the Work board, gains the Admin role, and the window re-reads its clearance
- **THEN** the Work board stays, and the switch appears at the top of the sidebar with Cases pressed

#### Scenario: Gaining Admin on a case page, then reloading
- **WHEN** a cleared Preparer who has never pressed the switch has a case open, gains the Admin role, the window re-reads its clearance, and the person then reloads without pressing the switch
- **THEN** after the re-read the same volunteer case page stays, with Cases pressed; after the reload the window opens on the office side, because nothing was remembered and Office is the default

#### Scenario: Losing Review while on the Cases side
- **WHEN** a cleared Admin who is also a Reviewer is on the Work board on the Cases side, loses the Reviewer role, and the window re-reads its clearance
- **THEN** the same screen shows Follow-ups, the switch is gone, and their remembered side is still Cases

#### Scenario: Losing the other side
- **WHEN** a cleared Admin who is also a Reviewer is on Follow-ups, loses the Reviewer role, and the window re-reads its clearance
- **THEN** Follow-ups stays and the switch is gone
