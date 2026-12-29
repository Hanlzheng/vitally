## ADDED Requirements

### Requirement: The reviewer stays on the case through corrections
Asking for corrections SHALL keep the case's reviewer. The case SHALL move to Corrections in progress, and the finished review SHALL keep its findings and the name of the person who wrote them.

While the case is at Corrections in progress, its reviewer SHALL be able to open and read it, contact details included. Nobody SHALL be able to claim its review.

#### Scenario: The reviewer is kept
- **WHEN** Morgan Lee, reviewing a case that Alex Chen prepared, asks for corrections
- **THEN** the case is at Corrections in progress with preparer Alex Chen and reviewer Morgan Lee, and the finished review keeps Morgan Lee's findings

#### Scenario: Nobody else can claim it
- **WHEN** another cleared reviewer sends a claim for the review of a case at Corrections in progress
- **THEN** it is refused with `INVALID_TRANSITION`, and the case is unchanged

#### Scenario: The kept reviewer's role can't be taken away
- **WHEN** an admin unticks the Reviewer role of the reviewer of a case at Corrections in progress, or makes a change that would end their clearance
- **THEN** the save is refused with `OPEN_WORK` listing "reviewing client <n>", and the roster entry and the case are unchanged

### Requirement: The reviewer can read but not change a case in corrections
While a case is at Corrections in progress, the database SHALL refuse these from its reviewer with `FORBIDDEN`, unless the reviewer's effective capabilities include `admin` or `followup`:
- changing contact details (`UPDATE_CONTACT`);
- recording materials (`RECORD_MATERIALS`);
- marking or moving a document card (`SET_DOCUMENT_CARD`, `SET_DOCUMENT_GROUP`);
- adding or removing a label (`vitally_set_case_label`);
- logging a contact (`vitally_log_contact`);
- editing a contact they logged earlier (`vitally_edit_contact`).

Nothing SHALL be written on a refusal.

#### Scenario: Each change is refused
- **WHEN** the reviewer of a case at Corrections in progress, who has only the Reviewer role, sends each of the seven changes directly to the database
- **THEN** each is refused with `FORBIDDEN`, nothing is written, and no receipt is stored

#### Scenario: Editing comes back with the case
- **WHEN** the preparer resubmits and the case returns to the reviewer
- **THEN** the reviewer can log a contact and change labels again

### Requirement: The case page tells the reviewer why a case in corrections is read-only
To the reviewer of a case at Corrections in progress without office access, the case page SHALL show the case in full and SHALL offer no form or button that changes it. It SHALL say "The preparer is making corrections. You can read this case; it comes back to you when they finish."

#### Scenario: The page says why
- **WHEN** that reviewer opens the case
- **THEN** they can read the answers, documents, contacts and history and reveal the phone, and the page offers no form or button that changes the case, with the sentence that it comes back to them

### Requirement: The reviewer's read-only rule limits nobody else
The preparer and office staff SHALL keep everything they can do at Corrections in progress. What the reviewer can do through another role SHALL NOT change. An action the reviewer already completed SHALL return its stored result when it is sent again, even if the case has since moved to Corrections in progress.

#### Scenario: The preparer is not limited
- **WHEN** the preparer of that case logs a contact, marks a document card and adds a label
- **THEN** each is saved

#### Scenario: A reviewer who is also an admin
- **WHEN** the reviewer of a case at Corrections in progress also has the Admin role and logs a contact
- **THEN** it is saved

#### Scenario: A lost reply
- **WHEN** a reviewer's label change was saved but its reply was lost, the reviewer then asks for corrections, and the label change is sent again with the same action id
- **THEN** it returns the stored result, and the label is not changed again

### Requirement: A resubmitted case goes back to its reviewer
When the preparer resubmits a case that has a reviewer, the case SHALL go straight to Review in progress with the same reviewer, and an active review SHALL open for them at the new preparation version. The case SHALL NOT pass through Pending review. The confirmation SHALL read "The corrections are recorded, and the case is back in review."

#### Scenario: Back to the same reviewer
- **WHEN** Alex Chen resubmits a case whose reviewer is Morgan Lee
- **THEN** the case is at Review in progress with Morgan Lee, at preparation version 2, with one active review for version 2, and Morgan Lee can approve it without claiming it

#### Scenario: A second round
- **WHEN** Morgan Lee asks for corrections again and Alex Chen resubmits again
- **THEN** the case is at Review in progress with Morgan Lee at version 3, and the two earlier reviews keep their findings

#### Scenario: Sent twice
- **WHEN** a resubmission is accepted but its reply is lost, and the same action is sent again
- **THEN** it returns the stored result, and only one active review exists

### Requirement: A resubmitted case waits for anyone when its reviewer can't take it
A resubmitted case SHALL go to Pending review with no reviewer, for any eligible reviewer to claim, when at that moment:
- the case has no reviewer, as for a case that was already in corrections when this rule began; or
- its reviewer is not cleared, has no active account, has no effective `review`, or is a preparation participant.

The office can't normally cause the second case, because a roster save that takes the role or clearance from someone who holds a case is refused (`OPEN_WORK`); this rule is a safety net. The resubmission SHALL succeed in every one of these cases. The database SHALL lock the reviewer's roster entry before it checks them.

#### Scenario: The reviewer lost their clearance
- **WHEN** a case at Corrections in progress has a reviewer who is already not cleared, and the preparer resubmits
- **THEN** the case is at Pending review with no reviewer and no active review, and another eligible reviewer can claim it

#### Scenario: The reviewer can no longer review
- **WHEN** a case at Corrections in progress has a reviewer who already lacks the Reviewer role, and the preparer resubmits
- **THEN** the case is at Pending review with no reviewer

#### Scenario: A case from before this rule
- **WHEN** a case at Corrections in progress with no reviewer is resubmitted
- **THEN** it is at Pending review with no reviewer
