## MODIFIED Requirements

### Requirement: A viewer who works on the case can reveal the phone
When the chosen persona may see the case's contact details, the mask SHALL carry an eye icon and SHALL reveal the full number on pointer hover, on keyboard focus and on a tap. The persona may see them when it has `admin` or `followup`, or when it is the case's preparer or reviewer, or holds a claimed help request on the case. A person with `receive_documents` may also see the client phone, best time and note of a client waiting for documents, in Follow-ups only (capability `case-visibility`). The notes that explain it SHALL use words that hold on a phone too, such as "select a number to see it". After the viewer clicks or taps the mask, the full number SHALL stay shown until focus leaves it, so it can be selected and copied. It SHALL be hidden again once focus leaves. There SHALL be no copy button. The full number SHALL be present only as page text, never in a `title`, `aria-label` or any other attribute. Screen readers SHALL read the full number.

#### Scenario: Hover reveals the number
- **WHEN** Alex has claimed the case and moves the pointer over the masked phone
- **THEN** `(215) 555-0123` is shown in place of the mask

#### Scenario: Keyboard focus reveals the number
- **WHEN** Sam tabs to the masked phone on any case
- **THEN** the full number is shown while the mask has focus

#### Scenario: A click keeps the number shown until focus leaves
- **WHEN** Alex clicks the masked phone on a case Alex prepares and moves the pointer away
- **THEN** the full number stays shown
- **AND WHEN** focus moves elsewhere
- **THEN** the mask shows again

#### Scenario: A realtime update keeps a revealed number revealed
- **WHEN** Alex has the masked phone focused, so the number is revealed, and a realtime update redraws the case page
- **THEN** the mask still has focus and the full number stays shown

#### Scenario: No attribute carries the number
- **WHEN** the case page is rendered for a viewer who may see the number
- **THEN** no attribute in the page contains the phone's digits beyond the last four

#### Scenario: Tapping on a phone
- **WHEN** Alex taps the masked phone of a case Alex prepares, on a touch screen
- **THEN** the full number shows and stays until they tap elsewhere

### Requirement: A viewer who does not work on the case sees a locked mask
When the chosen persona may not see the case's contact details, the phone rows SHALL show the mask muted, with a lock icon and the tooltip "Claim this case to see the full number". This covers a site coordinator without the Admin role on a case they don't work on. A volunteer can't open such a case at all (capability `case-visibility`). The full number SHALL NOT be anywhere in the page, in text or in any attribute, and the mask SHALL NOT be focusable. Screen readers SHALL hear the last four digits and the sentence "Claim this case to see the full number." In the Contact details card, best time and the note SHALL stay hidden, and the sentence "Contact details are shown to the office, and to the preparer and reviewer once the case is claimed." SHALL show in their place. The draft 13614-C buttons SHALL NOT be offered.

#### Scenario: An unclaimed case shows the locked mask
- **WHEN** Alex, a site coordinator whose only role is Preparer, opens an available case that nobody has claimed
- **THEN** the Phone row shows `(•••) •••-0123` with a lock icon and the tooltip "Claim this case to see the full number", and `(215) 555-0123` appears nowhere in the page

#### Scenario: Best time and the note stay hidden
- **WHEN** the same site coordinator opens an available case
- **THEN** the Contact details card shows the masked phones and the sentence "Contact details are shown to the office, and to the preparer and reviewer once the case is claimed.", and no best time or note

#### Scenario: The answers panel masks the phone too
- **WHEN** the same site coordinator opens an available case
- **THEN** "What the client told us" shows the phone rows locked and masked, not left out

#### Scenario: Claiming the case unlocks the phone
- **WHEN** Alex claims preparation of the case
- **THEN** the lock is replaced by the eye icon, and the number can be revealed

### Requirement: The work board and All cases show phones masked, and none on an unclaimed case
The volunteer work board and the admin's All cases SHALL each have a "Phone" column, placed right after the Stage column, except that the work board's Unclaimed tab SHALL have none. An unclaimed case (Pending intake / filing with no preparer) SHALL show no phone on the work board, not even masked: found by the search, its Phone cell reads "—". So does any case that a volunteer sees only as waiting (capability `case-visibility`). Every other row SHALL show the case's client phone, never the spouse phone, in the mask form and with the same rule as the staff case page: `(•••) •••-1234`, built from the last four digits only, revealable when the chosen persona may see the case's contact details and locked otherwise. A case with no client phone SHALL show "—" in that cell, for every viewer. In each row, the case's name link SHALL come before the phone in keyboard tab order. Each table's note SHALL say "Names are shown so you can recognize returning clients." and that phone numbers stay masked, and SHALL NOT say that a case's details stay hidden until it is claimed. The work board's note SHALL also say how to find a case that is on no tab.

#### Scenario: The board shows the phone column after Stage
- **WHEN** a staff persona opens the work board's Preparation tab and a listed case's client phone is `(215) 555-0123`
- **THEN** the table's columns read Client, Stage, Phone, then the rest, and that case's Phone cell shows `(•••) •••-0123`

#### Scenario: The case pool shows the phone column after Stage
- **WHEN** Sam opens All cases
- **THEN** the table's columns read Client, Stage, Phone, then the rest, and each case with a client phone shows its mask

#### Scenario: A case with no phone shows a dash
- **WHEN** a listed case has no client phone
- **THEN** its Phone cell reads "—", whoever is viewing

#### Scenario: No phone on an unclaimed case
- **WHEN** a volunteer opens the Unclaimed tab, or finds an unclaimed case by its client number
- **THEN** no part of its phone number is on the board

#### Scenario: The spouse phone is not listed
- **WHEN** a listed case has a spouse phone
- **THEN** no list cell shows the spouse phone or its last four digits

#### Scenario: The case link comes before the phone
- **WHEN** a viewer who may see a listed case's phone focuses that row's name link and presses Tab
- **THEN** focus moves to the row's phone mask, and the full number shows

### Requirement: A listed case the viewer does not work on shows a locked phone
When the chosen persona may not see the contact details of a case they can read, which covers a site coordinator without the Admin role on a case they don't work on, its phone cell SHALL show the locked mask the case page uses: muted, with a lock icon and the tooltip "Claim this case to see the full number", not focusable, with no id, and read to screen readers as the last four digits and the sentence "Claim this case to see the full number." The full number SHALL NOT be anywhere in that row, in text or in any attribute.

#### Scenario: An available case is locked on the board
- **WHEN** Alex, a site coordinator whose roles are Preparer and Reviewer, opens the work board's Review tab and a case nobody has claimed for review, which Alex did not prepare, is listed with client phone `(215) 555-0123`
- **THEN** its Phone cell shows `(•••) •••-0123` with a lock icon and the tooltip "Claim this case to see the full number", is not focusable, and `(215) 555-0123` appears nowhere in the row

#### Scenario: Someone else's case is locked on the board
- **WHEN** that site coordinator opens the work board and a case Morgan prepares is listed
- **THEN** its Phone cell shows the locked mask

#### Scenario: A volunteer's waiting case
- **WHEN** a Reviewer who is not a site coordinator opens the Review tab and a waiting case is listed
- **THEN** its Phone cell reads "—", and no digit of the phone is in the page

### Requirement: Staff can log a contact on any case they can open
Every staff persona SHALL be able to log a contact on any case they can read, whatever the persona's capabilities, and a person with `receive_documents` also on a case in their list of clients waiting for documents (capability `case-visibility`). An entry SHALL record:
- **Direction**: we contacted the client (outgoing) or the client contacted us (incoming); "we contacted" by default;
- **Contact time**: when the contact happened, now by default, settable when logging, and no later than five minutes from now;
- **Logged by** and **logged at**: the chosen persona and the time of logging, filled in, never typed and never changed afterwards;
- **With**: client, spouse, or other; "other" SHALL require a name of 1 to 80 characters, and client or spouse SHALL carry no name;
- **Method**: phone, text, email, in person or video; phone by default;
- **Purpose**: go over tax return, ask a question, request documents, schedule an appointment, or other; required;
- **Outcome**, which follows the method: for phone and video, reached, no answer, left voicemail, or wrong or invalid number; for text and email, sent, client replied, or failed to deliver; for in person, and for every incoming contact, always reached, with no choice offered;
- **Note**: optional free text of at most 1000 characters; a blank note SHALL be stored as no note.

Direction, with, method, purpose and outcome SHALL be dropdowns, in a grid with the contact time, the note and the button. The grid SHALL have as many columns as the form's own width can hold without cutting a choice short: at most three in a window wider than 800 px, at most two at 800 px or less, and one in a form 480 px wide or less. Direction and method SHALL start on their defaults; with, purpose and outcome SHALL start at "Choose". When no outcome is offered, no outcome dropdown SHALL show. The same form SHALL be used on the Contacts tab, in Follow-up tasks, in the office drawer and for editing an entry. The stored values SHALL be the keys `outgoing`, `incoming`; `phone`, `text`, `email`, `in_person`, `video`; `go_over_return`, `ask_question`, `request_documents`, `schedule_appointment`, `other`; `reached`, `no_answer`, `left_voicemail`, `wrong_number`, `sent`, `replied`, `failed`. The database SHALL refuse an entry that breaks any of these rules. Logging a contact SHALL NOT change the case's stage, revision or history, and SHALL send the client nothing.

There SHALL be two exceptions, neither for a person with `admin` or `followup`: the reviewer of a case at Corrections in progress can't log on it (capability `review-and-corrections`), and the preparer and reviewer of a case at Accepted or Closed can't (capability `case-visibility`).

#### Scenario: Each staff persona logs a contact
- **WHEN** Alex, Morgan and Sam each log a phone call on a case they can read, each in a different stage before Accepted
- **THEN** each entry shows its contact time and the persona's name, and none of them typed the name or the logged-at time

#### Scenario: The defaults
- **WHEN** a persona opens the Log contact form
- **THEN** "We contacted" and "Phone" are already chosen, the contact time is now in New York time, and with, purpose and outcome read "Choose"

#### Scenario: Outcomes follow the method
- **WHEN** a persona chooses "Text"
- **THEN** the outcome choices are Sent, Client replied and Failed to deliver
- **AND WHEN** the persona chooses "In person"
- **THEN** no outcome is offered, and the entry is stored as reached

#### Scenario: An incoming contact is reached
- **WHEN** a persona logs that the client phoned in
- **THEN** no outcome is offered, the entry is stored as reached, and the database refuses an incoming entry with any other outcome

#### Scenario: A contact time in the past
- **WHEN** a persona logs a call that happened yesterday at 2:10 PM, setting the contact time
- **THEN** the entry's contact time is yesterday 2:10 PM in New York time, and its logged-at time is now

#### Scenario: Required choices
- **WHEN** a persona leaves purpose or a shown outcome unchosen, or picks "Other" with no name
- **THEN** the entry is not logged, and the database refuses the same entry sent directly

#### Scenario: Logging leaves the case alone
- **WHEN** Sam logs a contact on a case that Alex has open in another window
- **THEN** the case's revision is unchanged and Alex's open forms raise no conflict

#### Scenario: A private draft cannot be logged on
- **WHEN** a persona logs a contact on a case that is a client's private draft
- **THEN** the database refuses it as not found

#### Scenario: The reviewer during corrections
- **WHEN** the reviewer of a case at Corrections in progress, without `admin` or `followup`, logs a contact on it
- **THEN** the database refuses it with `FORBIDDEN` (capability `review-and-corrections`)

#### Scenario: Someone else's case
- **WHEN** a volunteer logs a contact on a case they can't read, which is not in an Intaker's list of clients waiting for documents
- **THEN** the database refuses it as not found

### Requirement: Only the logger or an admin can edit a contact, and every version is kept
The persona that logged an entry, and any persona with the `admin` capability, SHALL be able to edit the entry's direction, contact time, with, name, method, purpose, outcome and note, under the same rules as logging. Any other persona SHALL be refused by the database, and so SHALL the logger, without `admin` or `followup`, while they are the reviewer of a case at Corrections in progress (capability `review-and-corrections`), or are the preparer or reviewer of a case at Accepted or Closed (capability `case-visibility`). Someone holding a claimed help request, and a person with `receive_documents` on a case in their list of clients waiting for documents, SHALL be able to edit only the entries they logged themselves. On any other case the persona can't read, the edit SHALL be refused as not found. Each edit SHALL keep every earlier version unchanged, with who saved it and when. An edited entry SHALL show "edited" and the time of its latest edit, and its earlier versions SHALL be openable from the entry, read-only. An edit sent against a version that is no longer current SHALL be refused as a conflict, and the newest version SHALL be shown. Editing SHALL NOT change the entry's logger, logged-at time or follow-up task.

#### Scenario: A sent text is answered
- **WHEN** Alex logged a text as "Sent" at 10:00 and, after the client answers, edits it to "Client replied" at 11:30
- **THEN** the entry reads "Client replied" and shows "edited" with 11:30, and its earlier versions list the "Sent" version saved at 10:00

#### Scenario: The contact time is corrected
- **WHEN** Alex edits an entry's contact time from 3:45 PM to 2:45 PM
- **THEN** the summary line uses 2:45 PM, and the earlier version keeps 3:45 PM

#### Scenario: An admin corrects someone else's entry
- **WHEN** Sam edits an entry that Morgan logged
- **THEN** the edit is saved, and the entry still says Morgan logged it

#### Scenario: Another persona cannot edit
- **WHEN** Alex, who prepares the case, tries to edit an entry that Morgan logged on it
- **THEN** no Edit button is offered to Alex, and the database refuses the edit sent directly

#### Scenario: Two edits at once
- **WHEN** Morgan and Sam both open the same entry for editing and Morgan saves first
- **THEN** Sam's save is refused as a conflict and Sam sees Morgan's version

#### Scenario: The logger is the reviewer during corrections
- **WHEN** a reviewer logged a contact, asked for corrections, and then edits that contact
- **THEN** the database refuses it with `FORBIDDEN`, and no Edit button is offered until the case comes back to them

### Requirement: Staff screens show only the current season's cases
A staff window SHALL load and list only cases from the workspace's current season, plus drafts the office owns, whose season is not yet set. Past-season cases SHALL NOT be loaded into a staff window at all. Staff SHALL NOT be offered any way to reach past-season cases in this release. A staff window that restores a past-season case SHALL treat it as unavailable and go to its home screen. One that opens a past-season case from a list SHALL treat it as a case that is gone (see "A case that can't be opened says so"). Admins and site coordinators SHALL keep read access to past-season rows in the database; volunteers SHALL have none (capability `case-visibility`). When the season starts, every open staff window SHALL read its cases again.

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

### Requirement: Staff lists name each case by client number and name
The client cell of each row for a case on the work board, Follow-ups and All cases SHALL show the client number and then the primary taxpayer's name as the link that opens the case. A case that a volunteer sees only as waiting SHALL show the same number and name as text, with no link, and so SHALL an Intaker's row for a client waiting for documents (capability `case-visibility`). A case with no name SHALL read "No name yet" as its link. A case with no client number yet SHALL say so as it does today. The Application ID SHALL NOT be in the row. A help request with no case SHALL show the name or words it shows today.

#### Scenario: A named case
- **WHEN** client #1044 is Wei Chen
- **THEN** the row reads "#1044" then "Wei Chen", and pressing the name opens the case

#### Scenario: No name yet
- **WHEN** a case has no first or last name for its primary taxpayer
- **THEN** the link reads "No name yet" and opens the case

### Requirement: The work board finds a case from one small box
The work board SHALL have a search box with a magnifier button inside it and no separate Find button. Enter or the magnifier SHALL search. It SHALL accept a client's name, a client number of the current season or an Application ID, and SHALL find any case the person can read, in any stage, whether or not a tab lists it, and any case waiting for them by name or client number. Its placeholder SHALL name all three.

A name SHALL be matched by any part of it, in any letter case, with accents ignored, and with the first and last names in either order. A Chinese name SHALL be found by one character or more, with or without a space, family name first or last. Digits, with or without "#", SHALL be a client number. Up to three letters SHALL be looked for in names only.

The search SHALL look only at cases the window already lists for this person. The search text SHALL NOT go into the page's address, and a searched name SHALL NOT be kept after a reload. While a search is on, the board SHALL say "Search results" and offer Clear search.

#### Scenario: A closed case
- **WHEN** a volunteer types the Application ID of a closed case they prepared and presses Enter
- **THEN** the case shows under "Search results"

#### Scenario: The magnifier
- **WHEN** they type "1044" and press the magnifier
- **THEN** this season's client #1044 shows

#### Scenario: Part of a name
- **WHEN** a volunteer types "garc" and José García's case, which they are preparing, is in filing
- **THEN** García's case shows under "Search results"

#### Scenario: Accents and order
- **WHEN** they type "garcia jose"
- **THEN** the same case shows

#### Scenario: A Chinese name
- **WHEN** a client's first name is 华 and last name 李, and a volunteer types "李华"
- **THEN** their case shows

#### Scenario: Reloading after a name search
- **WHEN** a volunteer searches for "garcia" and reloads the page
- **THEN** the board shows its tab with no search, and neither the address nor the window's saved state holds the name

#### Scenario: Someone else's client
- **WHEN** a volunteer types the name of a client whose case another volunteer is preparing
- **THEN** no case shows

### Requirement: A case that can't be opened says so
When reading an opened case fails, the case page SHALL stay, with its title and link back. It SHALL say "This case couldn't open." and show the failure's own message with Try again, which opens the same case again.

A case that does not exist for this person any more (deleted, of a past season, or no longer theirs) SHALL instead return them to the list they came from, with the error shown there and no Try again. When there is no such list, or it is not open to them, they SHALL go to their home screen. A reload on the page of such a case SHALL go to the home screen, as before.

#### Scenario: The connection drops
- **WHEN** opening a case fails because the server can't be reached
- **THEN** the case page shows the title, the link back, "This case couldn't open." and the error with Try again
- **AND** pressing Try again shows "Opening…", then the case once it is read

#### Scenario: A deleted case
- **WHEN** an admin opens a case from All cases that was deleted meanwhile
- **THEN** All cases shows with the error, and no Try again

#### Scenario: Given to someone else
- **WHEN** a volunteer opens a case from the Work board that was reassigned a moment before
- **THEN** the Work board shows with "You can't open this case any more. It may have been given to someone else.", and no Try again

### Requirement: The Overview starts with the next step and states each fact once
A volunteer's Overview SHALL show "Your next step" first. One "Case details" card SHALL then hold the intake checks, when the case was updated, the return version, who prepared it, the preparation milestones and the review. It SHALL show only what has happened; a case waiting for a reviewer SHALL say so, and that it can't be someone who prepared the return. Every review attempt, questionnaire, correction and Download Exit Form SHALL show once it exists. The office's Overview SHALL keep every office panel. While a return is being prepared, the volunteer's Overview SHALL say that it is prepared in TaxSlayer.

#### Scenario: A case nobody has started
- **WHEN** a site coordinator without effective `admin` opens an unclaimed case
- **THEN** Case details names no preparation version, no milestone and no review

#### Scenario: Two review attempts
- **WHEN** a case was sent back once and then approved
- **THEN** both attempts show with their questionnaires, and Download Exit Form shows on the approved one

### Requirement: Each document is one row with its status as a menu
The document checklist SHALL show each document as one row, with whose it is under its name. For a person who may set documents, the next step SHALL stay a visible button: Mark received, then Mark verified. The status SHALL be a menu holding the row's other actions, including undo and Move, and each refused action SHALL keep its reason. For anyone else the status SHALL be plain text. The list SHALL mark a document only when it is maybe needed, optional or moved up by the office. "Asked by" and the reported time SHALL stay.

#### Scenario: Receiving a document
- **WHEN** a preparer presses Mark received on a row
- **THEN** its status reads Received, its visible button reads Mark verified, and focus stays on the row

#### Scenario: Undoing
- **WHEN** they open that row's status menu
- **THEN** it offers the step back

#### Scenario: Someone who may not set documents
- **WHEN** a volunteer who holds the case's help request, and neither prepares nor reviews it, opens its Documents tab
- **THEN** each status is text and no menu shows

## REMOVED Requirements

### Requirement: Staff see every case except a client's private draft

**Reason**: Volunteers no longer read every case. Only admins and site coordinators do.

**Migration**: Capability `case-visibility` replaces it. "Volunteers read only the cases they work on" says who reads what, for the same tables plus stored Exit Forms, and keeps the private draft, uncleared staff and other workspaces unreadable. "Screens learn that access changed without learning about the case" covers live updates.
