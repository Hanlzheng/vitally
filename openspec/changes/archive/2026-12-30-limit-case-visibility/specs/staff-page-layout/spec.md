## MODIFIED Requirements

### Requirement: The work board is compact when its table doesn't fit
Whenever the work board's list is too narrow for its table (a phone, a tablet, or a laptop window with the side menu open), at one width for the whole page, it SHALL show each case as a few short lines, with a thin line between cases and no box around the list:
- its client number and name together;
- its language, service and day of last update in small grey text on one line, for example "C, M · Same-day · Updated today", with no field labels. A waiting case on the board of a volunteer who does not see every case SHALL show how long it has waited in place of the day, for example "Waiting 4 days";
- its labels, only when it has any.

On the Unclaimed tab a case SHALL NOT show its stage, preparer or reviewer, which are the same on every row there, and Claim SHALL be an outlined button at the right. The other two tabs and a search SHALL keep the stage, phone, preparer and reviewer, with the row's button at the right: one per line on a phone, and side by side on one or two lines where there is room. When the viewer can't claim the case, the reason SHALL be beside Open, under the rest.

The tabs SHALL be on one line, each with its count. At every width they SHALL read "Unclaimed", "Preparation" and "Review", and screen readers SHALL hear the same names. While the list is compact, "Volunteer workspace" and "Showing N of M cases" SHALL NOT be visible, and SHALL stay for screen readers. Every button on the list SHALL be at least 44 px tall. From 360 px, nothing SHALL be cut off or scroll sideways, with long names and several labels too. Where the table fits, the work board SHALL show the table.

#### Scenario: An unclaimed case on a phone
- **WHEN** a Preparer opens the Unclaimed tab at 390 px, and #1033 Wei Chen speaks Cantonese and Mandarin, chose Same-day, has waited four days and has the label City Tax
- **THEN** the case reads "#1033 Wei Chen", "C, M · Same-day · Waiting 4 days" and City Tax, with Claim at the right and no stage, preparer or reviewer

#### Scenario: An unclaimed case on an admin's phone
- **WHEN** an admin who is also a Preparer opens the Unclaimed tab at 390 px, and the same case was updated today
- **THEN** its grey line reads "C, M · Same-day · Updated today"

#### Scenario: A case being prepared on a phone
- **WHEN** a volunteer opens the Preparation tab at 390 px
- **THEN** each case also shows its stage, phone, preparer and reviewer

#### Scenario: A tablet
- **WHEN** a volunteer opens the work board at 720 px
- **THEN** its cases have the same layout as on a phone, the tabs read "Preparation" and "Review", and on those tabs the stage, phone, preparer and reviewer are side by side

#### Scenario: A laptop window with the side menu open
- **WHEN** a volunteer opens the work board at 1024 px with the side menu open
- **THEN** its cases have the compact layout, and "Volunteer workspace" and "Showing N of M cases" are not visible

#### Scenario: The table fits
- **WHEN** a volunteer opens the work board at 1280 px
- **THEN** its cases are in a table, with "Volunteer workspace" and "Showing N of M cases" visible

#### Scenario: Screen readers on a phone
- **WHEN** a volunteer using a screen reader opens the work board at 390 px
- **THEN** they hear "Showing 3 of 14 cases" and a tab named "Preparation" with its count

#### Scenario: A long name and several labels
- **WHEN** a case with a long name and five labels is listed at 360 px
- **THEN** the name and labels wrap, nothing is cut off, and neither the list nor the page scrolls sideways
