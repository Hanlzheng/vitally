## MODIFIED Requirements

### Requirement: Volunteers read only the cases they work on
A cleared staff member whose effective capabilities include `admin`, or who is a site coordinator, SHALL be able to read every case of their workspace, in every season, except a client's private draft. Any other cleared staff member SHALL be able to read a case only while it is of the current season and:
- they are its current preparer or current reviewer, at any stage; or
- they hold a claimed help request that names it.

Reading a case SHALL mean every row about it: the case, its documents, requests, history, participants, follow-ups, reviews, questionnaires, filing records, materials, document cards, contact details, contact log, labels and stored Exit Forms. The case's client folder link is the one exception: reading a case SHALL NOT give it, and capability `client-folder-link` says who gets it. An uncleared staff member SHALL read none of them. Nobody SHALL read another workspace's.

#### Scenario: Someone else's case
- **WHEN** a cleared preparer reads every case-data table, and the workspace has a case they prepare, a case another volunteer prepares and a waiting case
- **THEN** they get the rows of the case they prepare and no row of the other two

#### Scenario: The reviewer during corrections
- **WHEN** a reviewer asks for corrections and then reads the case
- **THEN** they get its rows

#### Scenario: A finished case
- **WHEN** a case is Accepted, and another is Closed
- **THEN** each one's last preparer and reviewer can read it until the season ends

#### Scenario: Admins and site coordinators
- **WHEN** a cleared admin, and a cleared site coordinator whose only role is Preparer, read every case-data table
- **THEN** each gets every row of the workspace, past seasons included, minus clients' private drafts

#### Scenario: Clients are unchanged
- **WHEN** a client reads their own case, and a volunteer's rows
- **THEN** they get the same rows of their own case as before, and nothing else

### Requirement: Every case-data policy and callable function uses the shared rule
Every policy that lets staff read a table with case data SHALL use the same two checks: whether the caller sees every case, and the caller's own case ids. Help requests and the workspace's label names SHALL be the only exceptions, listed by name. Both checks SHALL run once per statement. A table with case data that nobody reads directly SHALL be listed by name, SHALL have row security on with no policy and no grant to any API role, and SHALL NOT be broadcast; the function that answers from it SHALL first ask whether the caller can see the case. Every function that signed-in users can call SHALL be classified as returning no case data, applying the rule, or returning only named fields.

#### Scenario: A new table skips the rule
- **WHEN** a table with a case id and a staff policy without the two checks is added
- **THEN** the database catalog test fails and names it

#### Scenario: Once per statement
- **WHEN** a volunteer reads many rows of `cases` in one statement
- **THEN** the plan runs each check once, not once per row

#### Scenario: A new table is in no list
- **WHEN** a table with a case id is added, and it is neither among the readable case-data tables nor among the ones nobody reads directly
- **THEN** the database catalog test fails and names it

#### Scenario: A table nobody reads directly gets a grant
- **WHEN** such a table is given a policy, a grant to an API role, or a place in the live broadcast
- **THEN** the database catalog test fails and names it
