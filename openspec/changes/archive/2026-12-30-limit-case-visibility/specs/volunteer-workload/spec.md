## MODIFIED Requirements

### Requirement: Staff lists and the Workload show the primary taxpayer's name
The primary taxpayer's name SHALL show in the Workload's case lists, in its Assign/Reassign drawer, on the work board, in All cases, in the office queue and in the case page's title. The Workload SHALL stay a cleared admin's only. No client SHALL see another client's name. A list SHALL name only the clients whose cases, waiting entries, documents rows or help requests the viewer may see (capability `case-visibility`).

#### Scenario: The board names the client
- **WHEN** a preparer opens the work board, and a listed case's primary taxpayer is Wei Chen
- **THEN** the row shows "Wei Chen"

