## MODIFIED Requirements

### Requirement: Past-season cases are read-only
Every write to a case whose season is set and is not the workspace's current season SHALL be refused with `INVALID_TRANSITION` (`PAST_SEASON`), writing nothing. A staff member who can't read past-season cases SHALL get `NOT_FOUND` instead (capability `case-visibility`). This SHALL hold for staff and clients, and for every case-writing database call:
- every case action;
- the season-end close;
- logging and editing a contact;
- setting a case label;
- help request actions on a help request that names such a case.

It SHALL also hold for any direct write to a case's rows. A draft, whose season is not yet set, SHALL stay writable, and SHALL join the current season when it is submitted.

#### Scenario: A staff action on a past case
- **WHEN** an admin adds a label to, or logs a contact on, an Accepted case from the season before
- **THEN** it is refused with `PAST_SEASON`, and nothing is written

#### Scenario: Every case-writing call
- **WHEN** an admin or the case's client sends each case-writing database call they may send for a case from the season before
- **THEN** each is refused with `PAST_SEASON`

#### Scenario: A leftover draft
- **WHEN** a client's unsubmitted draft from before the start is submitted after it
- **THEN** it is accepted, and the case is in the new season

#### Scenario: The volunteer who prepared it
- **WHEN** the preparer of a case from the season before logs a contact on it
- **THEN** it is refused with `NOT_FOUND`, and nothing is written

### Requirement: Clients keep their past-season applications, read-only
A client SHALL still see their own applications from earlier seasons, as today. Any action on them SHALL be refused with `PAST_SEASON`. Read access to past-season rows SHALL be unchanged for clients, admins and site coordinators. Other staff members SHALL read none (capability `case-visibility`).

#### Scenario: A returning client
- **WHEN** a client with an Accepted application from the season before signs in after the start
- **THEN** they see that application, and they can start a new application for the new season

