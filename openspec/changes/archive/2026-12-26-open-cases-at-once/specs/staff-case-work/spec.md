## ADDED Requirements

### Requirement: Opening a case shows its page at once
When a staff member opens a case from the work board, Follow-ups, All cases, Volunteers or a drawer, the case page SHALL show at once, before the case is read. Until the whole case is read it SHALL show:
- as its title, the client number and name the case list shows, "No name yet" included;
- the link back, as on the loaded page;
- "Opening…" where the content goes.

When the case list does not have the case, the page SHALL show only "Opening…" and the link back. Until then it SHALL offer no case action, tab or form. Unsaved input SHALL still be asked about first.

#### Scenario: A slow read
- **WHEN** a volunteer presses "Wei Chen" on the work board and the case takes two seconds to read
- **THEN** the case page shows at once with "#1044 Wei Chen", the Work board link and "Opening…", with no tab and no action
- **AND** the full page takes its place when the case is read

#### Scenario: A case with no name yet
- **WHEN** client #1072 has no name and a staff member opens the case
- **THEN** the title reads "#1072 No name yet" with "Opening…" below

#### Scenario: A case no list has
- **WHEN** the opened case is not in the case list
- **THEN** the page shows "Opening…" and the link back, with no number or name

### Requirement: An opening case says it is working and blocks nothing
While a case is opening, the pointer SHALL show progress, and a screen reader SHALL be told once that the case is opening. The link back, the side menu and Check in SHALL keep working. When the case arrives, the keyboard SHALL stay on the control the person moved it to, when that control is still there. A live refresh of the open case SHALL NOT show "Opening…".

#### Scenario: The rest of the page still works
- **WHEN** a case is opening and the staff member presses the link back, Check in or a side menu link
- **THEN** the press does what it always does

#### Scenario: A screen reader
- **WHEN** a volunteer opens "#1044 Wei Chen" with a screen reader
- **THEN** it says once that #1044 Wei Chen is opening

#### Scenario: A live refresh
- **WHEN** another window changes the case that is open here
- **THEN** the page updates without showing "Opening…"

### Requirement: The last choice wins while a case is opening
When a staff member opens another case, or goes to another page, while a case is being read, the later choice SHALL stand. An answer or a failure that arrives for an earlier choice SHALL change nothing on screen: no page, case, error or dialog. A late refresh of a case opened before SHALL NOT replace the case now open.

#### Scenario: A quick second click
- **WHEN** a volunteer opens case A, goes back and opens case B, and A's answer arrives after B's
- **THEN** B stays on the page

#### Scenario: Going back while loading
- **WHEN** a volunteer opens a case and presses Work board before it is read
- **THEN** the Work board shows and stays when the case's answer, or its failure, arrives

#### Scenario: A late refresh of the previous case
- **WHEN** case A is being refreshed as the volunteer opens case B, and A's answer arrives while B is opening
- **THEN** nothing of A shows, and B opens

### Requirement: A row's action goes to the row's case
An action pressed on a list row (Claim, Claim review, Send a reminder, and any later one) SHALL be sent for the case of that row, fixed when the button is pressed, whatever the person opens before it is sent. A dialog opened from a row SHALL act only on that row's case, and SHALL NOT open once the person has opened another case or gone to another page.

After a claim, the claimed case SHALL open only when the person has not opened anything else meanwhile. When they have, their page SHALL stay, and the message that says how the action ended SHALL name the case by its client number and name.

A failed row action's message SHALL stay until the person acts on it, presses another action, or goes elsewhere: a refresh, or a case that opens or fails to open by itself, SHALL NOT replace it. Once the person has signed out, the end of the action SHALL show nothing and SHALL NOT offer to send it again.

#### Scenario: Claim, then open another case
- **WHEN** a volunteer presses Claim on #1044 Wei Chen and opens #1072 before the claim is sent
- **THEN** #1044 is claimed, #1072 is not and stays on the page, and the message names #1044 Wei Chen

#### Scenario: Claim and wait
- **WHEN** a volunteer presses Claim on a row and does nothing else
- **THEN** the case is claimed and its page opens

#### Scenario: A claim that fails after moving on
- **WHEN** the volunteer has opened #1072 and the claim on #1044 is refused
- **THEN** the error names #1044 Wei Chen, and #1072 stays open and unclaimed

#### Scenario: Signing out while an action is out
- **WHEN** a volunteer signs out after pressing Claim and the claim then fails
- **THEN** the sign-in screen shows no client name, no error and no Try again

#### Scenario: A dialog's button, then another case
- **WHEN** an admin presses "Mark ready to e-file…" on one row and opens another case before the dialog shows
- **THEN** no dialog opens and nothing is sent

### Requirement: A case that can't be opened says so
When reading an opened case fails, the case page SHALL stay, with its title and link back. It SHALL say "This case couldn't open." and show the failure's own message with Try again, which opens the same case again.

A case that does not exist for this person any more (deleted, or of a past season) SHALL instead return them to the list they came from, with the error shown there and no Try again. When there is no such list, or it is not open to them, they SHALL go to their home screen. A reload on the page of such a case SHALL go to the home screen, as before.

#### Scenario: The connection drops
- **WHEN** opening a case fails because the server can't be reached
- **THEN** the case page shows the title, the link back, "This case couldn't open." and the error with Try again
- **AND** pressing Try again shows "Opening…", then the case once it is read

#### Scenario: A deleted case
- **WHEN** an admin opens a case from All cases that was deleted meanwhile
- **THEN** All cases shows with the error, and no Try again

### Requirement: Reopening the case already held shows it at once
When a staff member opens the case their window already holds, the full case SHALL show at once, without "Opening…", and SHALL be read again quietly. A change found by that read SHALL be applied as a live refresh applies it, and what the person typed meanwhile SHALL be kept. When that read fails, the case SHALL stay on the page with the error and Try again. When the case is gone for this person, "A case that can't be opened says so" applies.

#### Scenario: Back to the same case
- **WHEN** a volunteer goes from a case to the Work board and opens the same case, which a colleague has just changed
- **THEN** the case shows at once, and the colleague's change appears without "Opening…"

#### Scenario: Typing during the quiet read
- **WHEN** they start a contact note before that read answers
- **THEN** the note is still there after it does

### Requirement: A case and the case list are read a few reads at a time
Reading a case and reading the case list SHALL first make, one at a time and in the order they have today, the reads that decide what the person may see: the membership, the season (for staff) and the case, or the cases. The remaining reads SHALL then overlap, with at most six running at once in a window across both. A read that has not answered after 10 seconds SHALL no longer count towards the six. The result SHALL be the same as reading one at a time. When reads fail, the caller SHALL get the error it would have got reading one at a time. A slow or failed read SHALL NOT stop the others from finishing. A refused check SHALL stop the read before any other table is asked for.

When several live changes ask for the open case, or for the list, at about the same time, they SHALL share one further read that starts after the one already out.

#### Scenario: Reads overlap
- **WHEN** a staff member opens a case
- **THEN** after the checks, its sections are read together, never more than six at once

#### Scenario: Two reads fail
- **WHEN** the reviews read fails first and the documents read, which comes before it, fails later
- **THEN** the caller gets the documents read's error

#### Scenario: One slow read
- **WHEN** one of a case's reads does not answer for a long time
- **THEN** every other read of that case, and of a list read started meanwhile, still finishes

#### Scenario: Many changes at once
- **WHEN** ten live changes to the open case arrive together and the volunteer then opens another case
- **THEN** the first case is read at most twice, and the second case is read without waiting behind ten re-reads

#### Scenario: An applicant
- **WHEN** a client opens their own case
- **THEN** only the tables and columns a client reads are asked for

## MODIFIED Requirements

### Requirement: Staff screens show only the current season's cases
A staff window SHALL load and list only cases from the workspace's current season, plus drafts the office owns, whose season is not yet set. Past-season cases SHALL NOT be loaded into a staff window at all. Staff SHALL NOT be offered any way to reach past-season cases in this release. A staff window that restores a past-season case SHALL treat it as unavailable and go to its home screen. One that opens a past-season case from a list SHALL treat it as a case that is gone (see "A case that can't be opened says so"). Read access to past-season rows SHALL be unchanged (see "Staff see every case except a client's private draft"). When the season starts, every open staff window SHALL read its cases again.

#### Scenario: After the season starts
- **WHEN** the workspace moves from 2026 to 2027 and an admin opens the case pool
- **THEN** no 2026 case is listed, and the pool says "No cases yet this season."

#### Scenario: An office draft
- **WHEN** an admin started an office draft before the season started
- **THEN** it is still listed after the start

#### Scenario: A restored window
- **WHEN** a staff window whose saved screen is a 2026 case is restored after the season moved to 2027
- **THEN** the window shows its home screen, not the case

#### Scenario: Client numbers repeat
- **WHEN** 2026 and 2027 each have a client number 31
- **THEN** a staff list shows only the 2027 case

#### Scenario: Opened from a list read before the season moved
- **WHEN** a staff member on All cases presses a 2026 case after the season moved to 2027
- **THEN** All cases shows with the error, and the case does not
