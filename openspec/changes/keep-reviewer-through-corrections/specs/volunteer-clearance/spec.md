## MODIFIED Requirements

### Requirement: Staff assign work only to a cleared person
When a staff member's action puts another person on a case, a follow-up or a help request that the system did not choose, the database SHALL refuse the action with `INELIGIBLE` if that person is not cleared. Nothing SHALL be written, and no receipt SHALL be stored. Any picker that offers people for such an assignment SHALL list only cleared people.

Work the system assigns to the workspace's default follow-up person SHALL never be refused because that person is not cleared, whether a staff member's action or a client's triggers it. This covers escalating a document request, approving a review, closing a case and a client's withdrawal. Claiming preparation, a review or a help request puts the caller on the work, and the caller is already checked. Resubmitting corrections gives the case back to its reviewer only if they are cleared and can review; otherwise it assigns nobody, and SHALL NOT be refused for that reason.

Filters SHALL keep listing people by `people.capabilities`. An admin's assignment of a case's preparer or reviewer SHALL also require the assignee's effective capabilities to include `prepare` or `review` respectively, and its picker SHALL apply the same rule.

The functions that write a case's preparer or reviewer, a follow-up's or help request's assignee, or the default follow-up person SHALL be exactly these:
- `act_claim_preparation`, `act_claim_review` and `act_assistance_claim`: the caller;
- `act_assign_case`: the person an admin chose, checked with `require_cleared_assignee`;
- `act_escalate_contact`, `act_approve_review`, `act_close_case` and `act_withdraw`: the default follow-up person;
- `set_default_followup`: the roster command;
- `act_resubmit_review`: the case's own reviewer, checked for clearance and effective `review`;
- `hand_to_review`, which clears the reviewer.

A new function that assigns work SHALL be added to that list together with this check.

#### Scenario: Today's assignments
- **WHEN** the database catalog is read for functions that write those columns or insert follow-ups, help requests, reviews or preparation participants
- **THEN** exactly the functions listed above do, so a new assignment path fails the test until it is classified

#### Scenario: Claims assign only the caller
- **WHEN** a cleared preparer claims preparation, a cleared reviewer claims a review, and a cleared intaker claims a help request
- **THEN** each piece of work is assigned to the caller

#### Scenario: An uncleared default follow-up person
- **WHEN** the default follow-up person is not cleared, and a cleared staff member escalates a document request
- **THEN** the follow-up is created and assigned to the default follow-up person

#### Scenario: A client's withdrawal
- **WHEN** the default follow-up person is not cleared, and a client withdraws their application
- **THEN** the withdrawal succeeds, and its notice is assigned to the default follow-up person

#### Scenario: A staff assignment to someone uncleared
- **WHEN** an admin assigns or reassigns a case's preparer to a person who has the Preparer role but is not cleared
- **THEN** it is refused with `INELIGIBLE`, nothing is written, no receipt is stored, and the picker offered no such person

#### Scenario: A reviewer who is no longer cleared
- **WHEN** a preparer resubmits a case whose reviewer is not cleared
- **THEN** the resubmission succeeds, and the case is at Pending review with no reviewer
