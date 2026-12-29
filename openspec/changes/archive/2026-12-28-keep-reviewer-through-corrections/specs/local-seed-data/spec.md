## MODIFIED Requirements

### Requirement: The seed creates one client case, ten office scenarios and one help request
In the target workspace the seed SHALL create:
- **Client A's case:** owned by client A, submitted, at `received`.
- **Ten office-entered cases with no client owner:**
  - one at `preparation_ready`, with no preparer;
  - one at `preparing`, held by the Preparer, with one open document request;
  - one at `preparing`, held by the Preparer, whose document request has been escalated into an open follow-up assigned to the Site Coordinator;
  - one at `review_ready`, held by the Preparer, with no reviewer;
  - one at `corrections_required`, held by the Preparer, whose correction round was written by the Reviewer, who is still the case's reviewer;
  - one at `review_approved`, with the Preparer and Reviewer named;
  - one at `rejected`, with the state return rejected;
  - one at `accepted`, with both returns accepted;
  - one at `on_hold`, put on hold from Waiting for documents;
  - one at `closed`, with closing reason `withdrawn`.
- **One open, unassigned help request** linked to client A's case.

#### Scenario: The seeded set
- **WHEN** the seed runs on a workspace with no earlier seed
- **THEN** the workspace has exactly these eleven new cases and one new help request, with the stages, owners, preparers, reviewers and follow-up assignee listed above

#### Scenario: Each login has its own work
- **WHEN** the Preparer, the Reviewer and the Site Coordinator each read their cases after a seed
- **THEN** the Preparer holds the cases in preparation and corrections, the Reviewer is the named reviewer on the corrections case and on the cases from review approved on, and the Site Coordinator has the escalated follow-up and the help request waiting
