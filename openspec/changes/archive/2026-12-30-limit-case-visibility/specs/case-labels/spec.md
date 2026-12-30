## MODIFIED Requirements

### Requirement: Staff who work on a case add and remove its labels
`vitally_set_case_label(p_action_id, p_case_id, p_label_id, p_on)` SHALL set whether a label is on a case.

- **Who may call it.** The caller SHALL be a cleared `staff` member who works on the case: a person whose effective capabilities include `admin` or `followup`, or the case's current preparer or reviewer. The reviewer SHALL NOT count while the case is at Corrections in progress (capability `review-and-corrections`), and neither the preparer nor the reviewer SHALL count at Accepted or Closed (capability `case-visibility`).
- **Checks, in this order:**
  1. An uncleared staff member SHALL get `NOT_CLEARED`.
  2. A client SHALL get `FORBIDDEN`.
  3. A case that is missing, in another workspace, a client's private draft, or one the caller can't read SHALL get `NOT_FOUND`.
  4. A staff member who can read the case but does not work on it SHALL get `FORBIDDEN`.
  5. A label not in the case's workspace SHALL get `VALIDATION`.
  6. A closed case SHALL get `INVALID_TRANSITION`.
- **Receipt:** the RPC SHALL return `{actionId, caseId, labelId, on}`.

#### Scenario: The preparer adds a label
- **WHEN** a case's preparer sets Multi-state on that case
- **THEN** the case carries Multi-state

#### Scenario: The office adds a label to any case
- **WHEN** a cleared admin who is neither preparer nor reviewer sets City Tax on a case at `screening`
- **THEN** the case carries City Tax

#### Scenario: Someone else's case
- **WHEN** a cleared preparer sets a label on a case another volunteer prepares
- **THEN** it is refused with `NOT_FOUND`, and the case's labels do not change

#### Scenario: A case they are helping with
- **WHEN** an Intaker who holds a claimed help request on a case sets a label on it
- **THEN** it is refused with `FORBIDDEN`, and the case's labels do not change

#### Scenario: A closed case
- **WHEN** an admin sets or removes a label on a closed case
- **THEN** it is refused with `INVALID_TRANSITION`, and the case's labels do not change

#### Scenario: A label from another workspace
- **WHEN** an admin sets, on a case, a label id that belongs to another workspace
- **THEN** it is refused with `VALIDATION`

#### Scenario: A client's private draft
- **WHEN** an admin sets a label on a client's unsubmitted application
- **THEN** it is refused with `NOT_FOUND`

#### Scenario: The reviewer during corrections
- **WHEN** the reviewer of a case at Corrections in progress, without `admin` or `followup`, sets a label on it
- **THEN** it is refused with `FORBIDDEN`, and the case's labels do not change

