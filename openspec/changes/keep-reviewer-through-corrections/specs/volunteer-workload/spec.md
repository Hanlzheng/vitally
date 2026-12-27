## MODIFIED Requirements

### Requirement: The Workload has one row per volunteer who can prepare or review
The Workload SHALL list, one row each, every volunteer with a roster entry for the workspace's current season whose effective capabilities include `prepare` or `review`. A volunteer whose effective capabilities include neither, and who holds no Open case and no case waiting for corrections as its reviewer, SHALL NOT have a row, even with the Admin role. A volunteer with a row who is not cleared SHALL be tagged "Not cleared".

Anyone who holds an Open case, or a case waiting for corrections as its reviewer, in a slot whose capability they lack (`prepare` for a preparer, `review` for a reviewer) SHALL also have a row, so an admin can reassign the case: for example a volunteer whose role was removed by mistake, or a person with no roster entry for the current season (shown under their name, and tagged "Not cleared"). Such a row SHALL be tagged "Holds cases without the role", and each such case in its list SHALL say "No prepare role" or "No review role". Each row SHALL show:
- the volunteer's name;
- Open;
- a breakdown bar of Preparing and Review, with both numbers available to screen readers;
- Preparing;
- Review;
- Waiting on client;
- Stalled.

The Workload SHALL NOT show an hours column.

#### Scenario: Who has a row
- **WHEN** the roster has a cleared Preparer, a cleared Reviewer, a cleared admin with only the Admin role, and a Preparer who is new with no photo ID check
- **THEN** the Preparer, the Reviewer and the new Preparer have rows, the new Preparer's row is tagged "Not cleared", and the admin has no row

#### Scenario: An admin who also reviews
- **WHEN** a cleared volunteer has the Admin and Reviewer roles
- **THEN** they have a row

#### Scenario: A ceiling wider than the roles
- **WHEN** a volunteer's only role is Greeter, `prepare` is written directly into their `people.capabilities`, and they hold no case
- **THEN** they have no row

#### Scenario: A role removed while holding a case
- **WHEN** an admin unticks the Preparer role of a volunteer who is preparing VT-ABCD-EFGH, leaving them only Greeter
- **THEN** the volunteer keeps a row tagged "Holds cases without the role", with Open 1, and expanding it lists VT-ABCD-EFGH with "No prepare role" and Reassign

#### Scenario: A former reviewer with a case in corrections
- **WHEN** an admin unticks the Reviewer role of a volunteer who is the reviewer of a case at Corrections in progress, leaving them only Greeter
- **THEN** the volunteer keeps a row tagged "Holds cases without the role", with Open 0, and expanding it lists the case with "No review role" and Reassign

### Requirement: The Workload counts what each volunteer is holding
For each volunteer the Workload SHALL count:
- **Preparing**: cases whose preparer is the volunteer and whose stage is `preparing` or `corrections_required`;
- **Review**: cases whose reviewer is the volunteer and whose stage is `reviewing`;
- **Open**: Preparing plus Review;
- **Waiting on client**: the volunteer's Preparing cases with at least one document request whose status is `open`;
- **Stalled**: the volunteer's Open cases whose last activity was 5 or more calendar days ago.

A case's last activity SHALL be the later of when its last accepted case action was committed (`cases.updated_at`) and when its newest contact-log entry was logged. Editing an existing contact SHALL NOT count as activity. Cases at any other stage, including after approval, SHALL NOT count for the preparer or reviewer. A case at Corrections in progress SHALL count for its preparer only, although it keeps its reviewer. Waiting on client and Stalled SHALL be parts of Open, not added to it. The counts SHALL update without a reload when another window changes a case.

#### Scenario: Counting a volunteer's cases
- **WHEN** a volunteer prepares two cases at Filing in progress, one of them with an open document request, prepares one at Corrections in progress, and reviews one at Review in progress
- **THEN** their row shows Preparing 3, Review 1, Open 4 and Waiting on client 1

#### Scenario: Approved cases leave the count
- **WHEN** a volunteer prepared a case that is now at Ready to exit
- **THEN** it is not in any of their counts

#### Scenario: A stalled case
- **WHEN** a volunteer's case at Filing in progress had its last accepted action 6 days ago and no contact logged since
- **THEN** their Stalled count includes it

#### Scenario: A logged contact keeps a case moving
- **WHEN** that case's last accepted action was 6 days ago, but a contact was logged on it 2 days ago
- **THEN** it is not stalled

#### Scenario: An edited contact does not
- **WHEN** a case's last accepted action and its newest contact were both 6 days ago, and that contact was edited today
- **THEN** it is stalled

#### Scenario: Another window claims a case
- **WHEN** an admin has the Workload open and a preparer claims a case in another window
- **THEN** that preparer's Preparing and Open counts go up by one without a reload

#### Scenario: Corrections count for the preparer only
- **WHEN** a case at Corrections in progress has preparer Alex Chen and reviewer Morgan Lee, and neither holds another case
- **THEN** Alex Chen's row shows Preparing 1 and Open 1, and Morgan Lee's shows Review 0 and Open 0

### Requirement: A volunteer's row lists their cases
Expanding a volunteer's row SHALL list their Open cases, and then the cases at Corrections in progress whose reviewer they are. Those cases SHALL say "Reviewer, waiting for corrections" as the slot, SHALL NOT be marked Stalled, and SHALL NOT be in the row's counts. Each case SHALL show:
- its case #;
- the primary taxpayer's full name (first and last name from the intake answers, "—" when neither is given);
- its staff stage name;
- which slot the volunteer holds;
- Stalled when it is stalled;
- an Open button that opens the staff case page;
- a Reassign button.

#### Scenario: Expanding a row
- **WHEN** an admin expands the row of a volunteer preparing VT-ABCD-EFGH for the fictional client Lena Ortiz
- **THEN** the list shows VT-ABCD-EFGH, "Lena Ortiz", "Filing in progress (preparing)", Preparer, Open and Reassign

#### Scenario: A reviewer waiting for corrections
- **WHEN** an admin expands the row of the reviewer of a case at Corrections in progress
- **THEN** the case is listed with "Reviewer, waiting for corrections", Open and Reassign, and Reassign opens the reviewer slot

### Requirement: An admin assigns or reassigns a case's preparer or reviewer
A staff member whose effective capabilities include `admin` SHALL be able to send `ASSIGN_CASE` with a slot (`preparer` or `reviewer`), a person, and the slot's holder as the admin saw it (none for an empty slot). It SHALL go through the case action path: receipt, case lock, revision check, and refusal of an uncleared caller with `NOT_CLEARED` first. The drawer SHALL send the case's revision and the slot's holder as they were when it opened, not as they are when Choose is pressed. It SHALL be allowed:
- preparer, no preparer yet: at Pending intake / filing (an Assign);
- preparer, already held: at Filing in progress, Corrections in progress, Pending review and Review in progress (a Reassign);
- reviewer, no reviewer yet: at Pending review (an Assign);
- reviewer, already held: at Review in progress and Corrections in progress (a Reassign).

A slot whose holder is not the one named SHALL be refused with `CONFLICT`, whatever revision is sent, so an Assign never becomes a Reassign. Any other stage, or assigning the slot's current holder again, SHALL be refused with `INVALID_TRANSITION`. A caller without effective `admin` SHALL be refused with `FORBIDDEN`. A person not in the workspace SHALL be refused with `FORBIDDEN`. A person who is not cleared, or whose effective capabilities lack `prepare` (preparer) or `review` (reviewer), SHALL be refused with `INELIGIBLE`. A preparation participant as reviewer, or the case's current reviewer as preparer, SHALL be refused with `SELF_REVIEW`. On any refusal nothing SHALL be written and no receipt SHALL be stored. A stale revision SHALL be refused with `CONFLICT`.

#### Scenario: A non-admin
- **WHEN** a cleared Reviewer sends `ASSIGN_CASE` for a case's preparer
- **THEN** it is refused with `FORBIDDEN`

#### Scenario: After approval
- **WHEN** an admin sends `ASSIGN_CASE` for the preparer of a case at Ready to exit
- **THEN** it is refused with `INVALID_TRANSITION`

#### Scenario: A preparer as their own reviewer
- **WHEN** an admin assigns, as reviewer, a cleared Reviewer who is a preparation participant of the case
- **THEN** it is refused with `SELF_REVIEW`, and the case is unchanged

#### Scenario: The reviewer as preparer
- **WHEN** an admin reassigns the preparer of a case at Review in progress to the case's current reviewer
- **THEN** it is refused with `SELF_REVIEW`

#### Scenario: Two admins at once
- **WHEN** two admins reassign the same case's preparer from the same revision
- **THEN** one succeeds and the other is refused with `CONFLICT`

#### Scenario: Claimed while the drawer is open
- **WHEN** an admin opens Assign a preparer for a case at Pending intake / filing, and a volunteer claims the case before the admin presses Choose
- **THEN** the admin's Choose is refused with `CONFLICT`, the drawer says the case changed and now offers Reassign the preparer, and the volunteer keeps the case

#### Scenario: A holder named wrongly at the current revision
- **WHEN** an admin's `ASSIGN_CASE` carries the case's current revision but names no holder for a preparer slot that is held
- **THEN** it is refused with `CONFLICT`, and the case is unchanged

#### Scenario: Reassigning the reviewer during corrections
- **WHEN** an admin reassigns the reviewer of a case at Corrections in progress to a cleared Reviewer who did not prepare it
- **THEN** it is accepted, and the case stays at Corrections in progress

#### Scenario: No reviewer to replace during corrections
- **WHEN** an admin sends `ASSIGN_CASE` for the reviewer of a case at Corrections in progress that has none
- **THEN** it is refused with `INVALID_TRANSITION`

#### Scenario: The kept reviewer as preparer
- **WHEN** an admin reassigns the preparer of a case at Corrections in progress to its reviewer
- **THEN** it is refused with `SELF_REVIEW`

### Requirement: A reassignment hands over the work in progress
Reassigning a case's preparer SHALL set the new preparer and record them as a preparation participant. The previous preparer SHALL stay a preparation participant, so they can never be assigned or claim the case's review. The stage SHALL NOT change. Open corrections SHALL pass to the new preparer: the reviewer's findings stay on the case, and the new preparer resubmits as the preparer.

Reassigning a case's reviewer at Review in progress SHALL hand the active review to the new reviewer. Its preparation version and start time SHALL be kept, no new review SHALL be opened, and the new reviewer SHALL be able to request corrections or approve it. A reviewer questionnaire that the previous reviewer filled in but did not send exists only in their browser and SHALL NOT carry over.

Reassigning a case's reviewer at Corrections in progress SHALL change only who the reviewer is. The finished review SHALL keep the name of the person who wrote its findings, and no review SHALL open until the preparer resubmits. The resubmitted case SHALL then go to the new reviewer.

A reassignment SHALL add no client progress line. The previous holder's screens SHALL drop the case from their own work without a reload. An action they send from a screen that was already open SHALL be refused as it is today for a case that is not theirs.

#### Scenario: Reassigning during corrections
- **WHEN** an admin reassigns the preparer of a case at Corrections in progress from Alex Chen to Jordan Park
- **THEN** Jordan Park is the preparer, both are preparation participants, the stage is unchanged, and Jordan Park can resubmit it

#### Scenario: Reassigning mid-review
- **WHEN** an admin reassigns the reviewer of a case at Review in progress from Morgan Lee to Riley Quinn
- **THEN** the same review is now Riley Quinn's, no new review exists, and Riley Quinn can approve it

#### Scenario: The previous reviewer's stale screen
- **WHEN** Morgan Lee, after being reassigned off the review, presses Approve on a screen that was already open
- **THEN** it is refused, and nothing is recorded

#### Scenario: No client line
- **WHEN** an admin reassigns a case's preparer
- **THEN** the client's progress gains no new line

#### Scenario: A new reviewer during corrections
- **WHEN** an admin reassigns the reviewer of a case at Corrections in progress from Morgan Lee to Riley Quinn, and the preparer resubmits
- **THEN** the case is at Review in progress with Riley Quinn, the first review still names Morgan Lee, and Morgan Lee can't approve it
