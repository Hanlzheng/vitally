# staff-case-work Specification

## Purpose
What staff see and do on a case page and in the tables that list cases. It covers how a client's phone numbers are shown, masked or revealable, depending on whether the chosen persona works on the case. It also covers how the work board, the case pool and Follow-ups show every language a client speaks, and how their language filters find a client by any of those languages.

## Requirements

### Requirement: A client's phone on the staff case page is shown masked
On the staff case page, which is the volunteer case page and the admin/office case page, each client phone SHALL first show as a mask in the form `(•••) •••-1234`. The mask SHALL be built from the number's last four digits only. This SHALL hold for the Phone and Spouse phone rows of the Contact details card, and for the phone rows of "What the client told us". An empty phone SHALL read as it does today, for every viewer. In the Contact details card it SHALL read "Not given". In "What the client told us" it SHALL follow the rule for any unanswered question: an empty required phone reads "Not answered", and an empty optional phone shows no row.

#### Scenario: The case page shows the mask first
- **WHEN** a staff persona opens a case whose client phone is `(215) 555-0123`
- **THEN** the Phone row shows `(•••) •••-0123`, and the full number is not visible until the viewer reveals it

#### Scenario: An empty spouse phone in the contact card
- **WHEN** a case has no spouse phone
- **THEN** the Contact details card's Spouse phone row reads "Not given"

#### Scenario: An empty required phone in the answers
- **WHEN** a case has no client phone
- **THEN** the Phone number row of "What the client told us" reads "Not answered", whether or not the viewer may see contact details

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

### Requirement: Staff tables show every language a client speaks
The Language column of the work board, the case pool and Follow-ups SHALL list every language the client speaks, as letters, the preferred language first:
- E for English, C for Cantonese, M for Mandarin and O for Other, separated by ", ";
- no language listed twice.

The cell SHALL give the full names on hover, and screen readers SHALL read the full names instead of the letters, for example "Cantonese (preferred), Mandarin, Other: Vietnamese". A cell with no language SHALL show "—".

A Follow-ups row without a case SHALL use the help request's own language text:
- English, Cantonese or Mandarin shows its letter;
- any other text shows "O", with that text in the full names.

#### Scenario: A client with two languages
- **WHEN** staff open the work board, and a case's client prefers Cantonese and also speaks Mandarin
- **THEN** that row's Language cell shows "C, M", and its full names read "Cantonese (preferred), Mandarin"

#### Scenario: Another language
- **WHEN** a client prefers English and also named Other, typing "Vietnamese"
- **THEN** the case pool row shows "E, O", and its full names read "English (preferred), Other: Vietnamese"

#### Scenario: Only the preferred language
- **WHEN** a client named only Mandarin
- **THEN** the row shows "M"

#### Scenario: A help request without a case
- **WHEN** a Follow-ups row comes from a help request whose language is "Cantonese" and which has no case
- **THEN** its Language cell shows "C"

### Requirement: Language filters match any language the client speaks
The language filter menus of the work board, Follow-ups and All cases SHALL match a client when any language they speak, preferred or other, is the chosen language. The filter's options SHALL be the full names of every language that appears among the listed cases, preferred or other, sorted, each with its count (capability `staff-page-layout`). A saved filter value that names English, Cantonese, Mandarin or Other SHALL keep working; a saved free-text value (for example "Polish", from before this change) SHALL match no row until it is cleared, and the empty state SHALL offer to show all languages.

#### Scenario: Filtering by a second language
- **WHEN** staff choose "Mandarin" on the work board
- **THEN** the board shows both a client who prefers Mandarin and a client who prefers Cantonese and also speaks Mandarin

#### Scenario: The options include second languages
- **WHEN** the only Mandarin speaker in All cases named Mandarin in Q0.5
- **THEN** "Mandarin" is one of All cases' language options

#### Scenario: A saved free-text filter
- **WHEN** Follow-ups opens with a saved language filter of "Polish"
- **THEN** no row matches, and the empty state offers "Show all languages"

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

### Requirement: A viewer who works on a listed case can reveal its phone
When the chosen persona may see a listed case's contact details, its phone cell SHALL be the revealable mask the case page uses: an eye icon, the full number shown on pointer hover and on keyboard focus, kept shown after a click until focus leaves, present only as page text and never in an attribute. Each revealable mask SHALL have an id unique to its row (`board-phone-<case id>` on the work board, `pool-phone-<case id>` in All cases), so that a redraw puts focus back on it.

#### Scenario: A volunteer reveals the phone of their own case on the board
- **WHEN** Alex prepares a listed case and moves the pointer over its masked phone on the work board
- **THEN** `(215) 555-0123` is shown in place of the mask

#### Scenario: An admin can reveal every phone in the case pool
- **WHEN** Sam opens All cases
- **THEN** every listed phone carries the eye icon and is focusable, including cases nobody has claimed

#### Scenario: A realtime update keeps a revealed listed number revealed
- **WHEN** Alex has the masked phone of their own case focused on the work board, so the number is revealed, and a realtime update redraws the board
- **THEN** that row's mask still has focus and the full number stays shown

#### Scenario: No attribute carries a listed number
- **WHEN** the work board or All cases is rendered for a viewer who may see the listed numbers
- **THEN** no attribute in the page contains a listed phone's digits beyond the last four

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

### Requirement: Claiming a case shows its listed phone without a reload
When the chosen persona claims preparation or review of a case, every work board showing that case to that persona SHALL show its phone as revealable after the claim, with no page reload and no navigation, including a board open in another window.

#### Scenario: Another window's board unlocks the row in place
- **WHEN** Alex has the work board open in one window, showing the search result for an unclaimed case with no phone, and claims preparation of that case in another window
- **THEN** in the first window, without a reload, that row's phone becomes the revealable mask with the id `board-phone-<case id>`

#### Scenario: The claiming window's board shows the row unlocked
- **WHEN** Alex claims preparation of a case from the work board and then returns to the work board
- **THEN** that case's phone is the revealable mask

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

### Requirement: No one can delete a contact
The contact log SHALL offer no way to delete an entry or any of its versions, on screen or in the database. A wrong entry SHALL be corrected by editing it.

#### Scenario: No delete anywhere
- **WHEN** any staff persona or a client tries to delete or overwrite an entry or a version through the database
- **THEN** the database refuses it, and the entry and its versions are unchanged

### Requirement: Clients can never see the contact log
Only staff SHALL be able to read log entries and their versions. A client session SHALL read no entry and no version, not even on its own case, and SHALL receive no Realtime change about them. Logging or editing a contact SHALL show no phone number; the masked-phone rules stay as they are.

#### Scenario: A client reads nothing
- **WHEN** a client session reads the log tables for its own case, which has logged contacts
- **THEN** it receives no rows

#### Scenario: A client cannot write
- **WHEN** a client session calls the log or edit function
- **THEN** the database refuses it as forbidden

### Requirement: Other staff windows see new and edited contacts live
Another staff window open on the same case SHALL show a new or edited entry, in the Contacts tab and in the linked task's list, without a reload and without any change to the case itself.

#### Scenario: A second window
- **WHEN** Alex has a case open in one window and Sam logs a contact on it in another
- **THEN** Alex's Contacts tab shows the entry without a reload
- **AND WHEN** Sam edits it
- **THEN** Alex's window shows the edited entry

### Requirement: The staff case page has a Contacts tab
The staff case page, for volunteers and for the office, SHALL have a "Contacts" tab between Follow-up and History, showing the number of entries on the tab when there are any. The tab SHALL hold a "Contacts" section with, in order: Copy all in the section header when there is at least one entry; the Log contact form; and the entries, newest contact time first. Each entry SHALL show its summary line, a Copy button, Edit when the persona may edit it, "edited <time>" when it was edited, the follow-up task it belongs to when it is linked, and "Earlier versions (<n>)" when it has any. A case with no entries SHALL say "No contacts logged yet." and offer no Copy all.

#### Scenario: The tab and its count
- **WHEN** a staff persona opens a case with three logged contacts
- **THEN** the tabs read Overview, Intake answers, Documents, Follow-up, Contacts, History, and the Contacts tab shows 3

#### Scenario: Newest first
- **WHEN** a case has contacts at 10:00 and at 15:45 the same day
- **THEN** the 15:45 entry is listed first

#### Scenario: An empty log
- **WHEN** a staff persona opens the Contacts tab of a case with no contacts
- **THEN** it says "No contacts logged yet." and has the Log contact form and no Copy all

### Requirement: Each contact has a one-line summary to copy
Each entry SHALL have one English summary line, built from its latest version, with its contact time in America/New_York time:
- outgoing: `<M/D/YYYY h:mm AM/PM> — <logger> → <who>, <method> — <purpose> — <outcome>.`
- incoming: `<M/D/YYYY h:mm AM/PM> — <who> → <logger>, <method> — <purpose>.`
- in person: the outcome segment is left out, as for incoming;
- followed by ` Note: <note>` only when there is a note.

The logger SHALL be the persona's first name and the initial of its last name with a period ("Hailey Z.") when the name has two or more words, and the name as it is otherwise ("Alex"). `<who>` SHALL be "client (<first> <last>)" or "spouse (<first> <last>)" with the names from the intake, just "client" or "spouse" when the intake has no name, or the typed name for other. Method, purpose and outcome SHALL read: phone, text, email, in person, video; Go over tax return, Ask a question, Request documents, Schedule an appointment, Other; Reached, No answer, Left voicemail, Wrong or invalid number, Sent, Client replied, Failed to deliver. Every time shown in the log SHALL be America/New_York time, whatever the viewer's time zone.

Copy SHALL put the entry's line on the clipboard. Copy all SHALL put every entry's line for the case on it, oldest contact time first, one per line. Both SHALL work without leaving the page and SHALL confirm with the toast. If the browser refuses the clipboard, the toast SHALL say so, and the lines SHALL stay on screen to copy by hand.

#### Scenario: The exact line
- **WHEN** a persona named "Hailey Zhang" logged an outgoing phone call with the client Mei Wang at 3:45 PM New York time on 10/17/2026, to go over the tax return, outcome reached, note "asked about the 1099-R; she'll bring it Monday."
- **THEN** Copy puts `10/17/2026 3:45 PM — Hailey Z. → client (Mei Wang), phone — Go over tax return — Reached. Note: asked about the 1099-R; she'll bring it Monday.` on the clipboard

#### Scenario: An incoming contact
- **WHEN** the client Mei Wang phoned Hailey Zhang at the same time to ask a question
- **THEN** the line reads `10/17/2026 3:45 PM — client (Mei Wang) → Hailey Z., phone — Ask a question.`

#### Scenario: A one-word persona, a text and no note
- **WHEN** Alex texted the spouse, whose intake name is Lin Wang, to request documents, and the text was sent, with no note
- **THEN** the line ends `— Alex → spouse (Lin Wang), text — Request documents — Sent.` with no "Note:"

#### Scenario: New York time for every viewer
- **WHEN** a browser set to Pacific time shows an entry whose contact time is 3:45 PM New York time
- **THEN** the line says 3:45 PM

#### Scenario: Copy all
- **WHEN** a case has three entries and a persona presses Copy all
- **THEN** the clipboard holds the three lines, oldest contact time first, separated by line breaks, and the toast confirms the copy

### Requirement: Office follow-up contacts are logged in the contact log by anyone with follow-up access
The case page's Follow-up tab and the office queue's drawer SHALL use the same Log contact form as the Contacts tab, inside each open task, for a staff member holding `followup`, and SHALL call it "Log contact"; the drawer and the queue button that opens it SHALL be named "Log contact". A contact logged there SHALL be a log entry linked to that task. Inside a task, the form SHALL start with the task's purpose chosen: "Request documents" for a document follow-up, "Go over tax return" for a go-over follow-up (capability `office-follow-up`). The staff member SHALL be able to choose another purpose. The Contacts tab's own form SHALL still start with no purpose chosen.

Any staff member whose person holds `followup` SHALL be able to log a contact linked to an open task, whoever it is assigned to (capability `office-follow-up`). The browser SHALL offer the form and "Resolve this task" to them on every open task. A staff member without `followup` SHALL see "Needs office follow-up access." in their place, with no form to log or resolve. The database SHALL refuse a link to a task that is not open, to a task of another case, or by anyone without `followup`. Each task SHALL list, under "Contacts so far", the summary lines of the entries linked to it, oldest first, or "No contact has been logged on this task yet.". "Resolve this task" SHALL stay as it is, separate from logging.

The office's Follow-up tab SHALL carry the note "The office raises a task when a preparer asks it to contact a client, when a reviewer didn't go over the return with the client, or when a case is withdrawn or closed before its return is filed. Anyone in the office with follow-up access can log contacts on it and resolve it.". Each task SHALL show "Assigned to" and its assignee's name as a label.

The volunteer's case page SHALL list the case's office tasks read-only, each with its status and "Assigned to" and its assignee's name, and SHALL keep the note "Contacts for an office task are logged on the office screens. Any other contact goes in the Contacts tab.".

#### Scenario: The Site Coordinator logs from the drawer
- **WHEN** the Site Coordinator, assigned to an open follow-up task, logs a phone call with no answer from the office queue's Log contact drawer
- **THEN** the entry appears under that task's "Contacts so far" and in the case's Contacts tab, marked with the task, and the task stays open

#### Scenario: The task's purpose is chosen
- **WHEN** the Site Coordinator opens the Log contact form inside a document follow-up, and then inside a go-over follow-up
- **THEN** the first starts with "Request documents" chosen and the second with "Go over tax return", and the Contacts tab's form starts with no purpose chosen

#### Scenario: Another follow-up holder logs on the task
- **WHEN** a staff member holding `admin` and `followup` opens the Follow-up tab of a case whose open task is assigned to someone else
- **THEN** the task offers Log contact and "Resolve this task", and a contact they log is linked to the task

#### Scenario: Without follow-up access the task says why
- **WHEN** a staff member holding `admin` but not `followup` opens the Follow-up tab of a case with an open task
- **THEN** the task shows "Needs office follow-up access." and offers no form to log or resolve

#### Scenario: Someone without follow-up access cannot log on the task
- **WHEN** a preparer without `followup` sends a contact linked to an open task directly to the database
- **THEN** the database refuses it as forbidden

#### Scenario: A resolved task takes no more contacts
- **WHEN** a contact is sent linked to a resolved task
- **THEN** the database refuses it as an invalid transition

#### Scenario: Resolving is unchanged
- **WHEN** the Site Coordinator resolves the task with "Reached" and a note
- **THEN** the task is resolved exactly as before, and no log entry is created by resolving

#### Scenario: The Follow-up tab says who may work a task
- **WHEN** an office staff member opens a case's Follow-up tab
- **THEN** it reads "The office raises a task when a preparer asks it to contact a client, when a reviewer didn't go over the return with the client, or when a case is withdrawn or closed before its return is filed. Anyone in the office with follow-up access can log contacts on it and resolve it.", and each task shows "Assigned to" and its assignee's name

#### Scenario: The volunteer page shows the assignee as a label
- **WHEN** the case's preparer opens its Follow-up tab, and the case has an open office task assigned to the Site Coordinator
- **THEN** the task shows "Assigned to Sky Chen (site coordinator)", and no form to log or resolve

### Requirement: Earlier follow-up attempts are moved into the contact log once
The migration SHALL move every recorded follow-up attempt into the contact log once, as an entry with one version, linked to its task: outgoing, phone, with the client, purpose request documents, with its contact time and logged-at time equal to the attempt's time and its logger equal to the attempt's persona. The old outcomes SHALL map as: no answer → no answer; reached → reached; no further contact → reached, with "Client asked for no further contact." before the note; closure requested → reached, with "Client asked to close the case." before the note. After the move no attempt SHALL remain in the old list.

#### Scenario: A closing outcome keeps its meaning
- **WHEN** a task had an attempt recorded as "closure requested" with the note "Will file elsewhere."
- **THEN** after the migration the task lists an entry with outcome Reached and the note "Client asked to close the case. Will file elsewhere."

#### Scenario: Times and people are kept
- **WHEN** an attempt was recorded by Sam on 3/2/2026 at 9:15 AM New York time
- **THEN** its entry's contact time and logged-at time are that moment and its logger is Sam

### Requirement: The old attempt action refuses new requests
The database SHALL refuse every new `RECORD_CONTACT` request as a validation error, and no screen SHALL send one. A replay of a `RECORD_CONTACT` request that was accepted before the change SHALL still return its stored receipt. History events that earlier attempts recorded SHALL keep their wording.

#### Scenario: A stale tab records an attempt
- **WHEN** a window still running the old code sends `RECORD_CONTACT`
- **THEN** the database refuses it as a validation error and records nothing

### Requirement: For a staff account, the persona is its own person
Wherever a staff requirement refers to "the chosen persona", "a staff persona" or "the persona", it SHALL mean the person linked to the signed-in `staff` account, for every staff screen and rule, including phone masking, the contact log and the follow-up queue. Names such as Alex, Morgan and Sam in these requirements' scenarios SHALL stand for staff members with those names.

#### Scenario: A staff member who prepares a case sees its phone
- **WHEN** a staff member has claimed preparation of a case and opens it
- **THEN** the client's phone is revealable

#### Scenario: A staff member's contact log entry
- **WHEN** a staff member named "Riley Park" logs a contact
- **THEN** the entry's "Logged by" is Riley Park, and only Riley Park or someone with `admin` can edit it

### Requirement: Staff actions are attributed to the signed-in staff member
Every record of who did something on a case SHALL name the signed-in staff member's person when a `staff` account acts. That covers:
- the action receipt;
- the case's internal history (`case_events`);
- the person who created a case in assisted mode;
- the preparation participants;
- the preparer and reviewer on the case;
- reviews, follow-up records, assistance items and contact log entries.

The browser SHALL NOT be able to make a staff action be recorded under any other person. Its requests SHALL carry no person.

#### Scenario: Two staff members share a case
- **WHEN** staff member Riley (`prepare`) claims and submits a case for review, and staff member Jordan (`review`) claims and approves the review, each in their own window
- **THEN** the case's history names Riley for the preparation steps and Jordan for the review steps, and each step's receipt names the same person

#### Scenario: A tampered request
- **WHEN** Riley's browser sends Jordan's person id as `p_person_id` with an action
- **THEN** no function matches the call, and nothing is recorded under either name

### Requirement: A staff member never reviews a case they prepared
The independence rule SHALL hold between staff accounts: a staff member whose person is a preparation participant of a case SHALL NOT be able to claim its review, request corrections on it or approve it, whichever window or browser they use.

#### Scenario: A preparer who can also review
- **WHEN** a staff member with both `prepare` and `review` prepares a case and submits it for review, then tries to claim its review
- **THEN** the claim is refused, and the case stays waiting for review

#### Scenario: Another reviewer can claim it
- **WHEN** the case is at Pending review with no reviewer, and a different staff member with `review` claims it
- **THEN** the claim succeeds

#### Scenario: A resubmitted case is not up for claiming
- **WHEN** the preparer resubmits a case whose reviewer can still review
- **THEN** the case is at Review in progress with that reviewer, and any other reviewer's claim is refused

### Requirement: Staff screens have no persona picker or sample controls
A `staff` account SHALL get the staff screens: the work board, the case pages and the office screens its capabilities allow. Its screens SHALL NOT show a persona picker, "Reset the sample cases" or "Load a sample checkpoint". The side menu SHALL show the staff member's person name: "Signed in as <name>" on the setup screen, and the name under My profile everywhere else. The case page SHALL NOT repeat it. A staff window SHALL never save or restore a chosen persona, and SHALL ignore one left in its browser storage. Staff screens SHALL stay in English whatever language the browser chose. No account SHALL be offered a persona picker, a sample reset or a checkpoint.

#### Scenario: A staff member signs in
- **WHEN** Riley Park signs in with a staff account
- **THEN** the work board opens with "Riley Park" under My profile in the side menu, with no "Acting as" buttons and no reset or checkpoint controls

#### Scenario: A leftover persona in browser storage
- **WHEN** a browser whose storage still holds a persona chosen as Sam, left by an earlier version of the app, signs in as staff member Riley
- **THEN** Riley's window acts as Riley, never as Sam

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

### Requirement: A case page shows only its own side's actions
A case page SHALL show only the actions of the side the window is on: the office case page on the office side, the volunteer case page on the Cases side. It SHALL NOT show both sides' actions together.

#### Scenario: An admin-reviewer sees a case waiting for review
- **WHEN** an Admin who is also a Reviewer, on the office side, opens a case at Pending review that nobody has claimed and that they did not prepare
- **THEN** the office case page shows no Claim review

### Requirement: The office case page points a person with both sides to Cases
On the office case page of a staff member who has the workspace switch, the Overview tab SHALL open with at most one line pointing to Cases. It SHALL be the first the volunteer case's rules allow, in this order:
1. claim preparation: "You can claim this case — switch to Cases"
2. claim the review: "You can review this case — switch to Cases"
3. preparation work: "You're preparing this case — switch to Cases"
4. the review decision: "You're reviewing this case — switch to Cases"

#### Scenario: A review to claim
- **WHEN** an Admin who is also a Reviewer, on the office side, opens a case at Pending review that nobody has claimed and that they did not prepare
- **THEN** the Overview shows "You can review this case — switch to Cases"

#### Scenario: Work already held
- **WHEN** an Intaker who is also a Preparer and is this case's preparer opens it on the office side while it is being prepared
- **THEN** the Overview shows "You're preparing this case — switch to Cases"

#### Scenario: Nothing to claim
- **WHEN** an Admin who is also a Preparer opens, on the office side, a case at Screening in progress
- **THEN** no line pointing to Cases shows

#### Scenario: Admin only
- **WHEN** an Admin with no `prepare` or `review` opens a case at Ready to prepare
- **THEN** no line pointing to Cases shows

### Requirement: Switch to Cases keeps the same case open
The line pointing to Cases SHALL carry a **Switch to Cases** button. Pressing it SHALL switch the window to Cases, as the workspace switch does, and SHALL show the same case as the volunteer case page on its Overview tab.

#### Scenario: Switching from the line
- **WHEN** the Admin who is also a Reviewer presses Switch to Cases on that case
- **THEN** the same case shows as the volunteer case page on its Overview tab, with Claim review, and Cases is pressed in the sidebar

### Requirement: Every way out of a case page that would drop unsaved input asks first
On a staff case page, on either side, every way out that would drop unsaved input SHALL first open the "Leave without saving?" dialog: "What you typed on this case is not saved yet. If you leave now, it is lost.", with "Leave and discard" and "Keep editing". The ways out include the Office / Cases switch, Switch to Cases and every sidebar link. Leave and discard SHALL go where the pressed control leads. Sign out SHALL still leave without asking.

#### Scenario: A sidebar link with a half-typed contact note
- **WHEN** a staff member has typed half a contact note on a case's Contacts tab and presses Work board in the sidebar (Follow-ups on the office side)
- **THEN** the "Leave without saving?" dialog opens, and the case page stays behind it

#### Scenario: Leave and discard
- **WHEN** they press Leave and discard
- **THEN** the Work board shows, and opening the case again shows an empty note box

#### Scenario: Switching back after Leave and discard
- **WHEN** an Admin who is also a Reviewer leaves the office case page with a half note through Switch to Cases and Leave and discard, then presses Office
- **THEN** the office case page's note box is empty

#### Scenario: Switch to Cases with unsaved input
- **WHEN** an Admin who is also a Reviewer has typed half a contact note on the office case page and presses Switch to Cases on its Overview
- **THEN** the "Leave without saving?" dialog opens; and Leave and discard shows the same case as the volunteer case page on its Overview tab

#### Scenario: Sign out does not ask
- **WHEN** a staff member with a half-typed contact note presses Sign out
- **THEN** Sign out leaves without asking: no dialog opens, and they are signed out

### Requirement: Unsaved input on a case page is what was typed and not sent
Unsaved input on a case page SHALL be any entry on that case that was typed or ticked but not sent. An entry SHALL count if it differs from the field's saved value (blank when nothing is saved); a box SHALL count if its tick differs from its saved state. A blank box typed into and emptied again, a saved value typed back as it was, or a tick undone SHALL NOT count. With no unsaved input, every way out SHALL leave at once, without the dialog.

#### Scenario: Nothing typed
- **WHEN** a staff member on a case page has typed nothing and presses My profile
- **THEN** My profile shows without a dialog

#### Scenario: Typed and emptied again
- **WHEN** a staff member types into a blank contact note, deletes it all, and presses Work board
- **THEN** the Work board shows without a dialog

#### Scenario: A saved value emptied
- **WHEN** a staff member deletes the whole of a saved best-time note and presses Work board
- **THEN** the "Leave without saving?" dialog opens

#### Scenario: Typed back to the saved value
- **WHEN** a staff member edits a saved best-time note and then types it back exactly as saved, and presses Work board
- **THEN** the Work board shows without a dialog

### Requirement: Keep editing leaves the case page as it was
Keep editing SHALL close the leave dialog and keep the window on the same side, case page and tab, with the unsaved input as it was. The keyboard SHALL return to the control that was pressed, found again on the redrawn page by what it does and what it belongs to (the Office or Cases side, the Switch to Cases line), and SHALL go to the main content only when that control is gone.

#### Scenario: Keep editing
- **WHEN** a staff member with half a contact note pressed Work board and then presses Keep editing
- **THEN** the dialog closes, the Contacts tab still shows the half note, and the keyboard is back on the Work board link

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

### Requirement: The case page says whose case it is and where it stands
The case page's title SHALL be the client number and the primary taxpayer's name, or "No name yet", with a link above it back to the list the person came from: "Work board", "Follow-ups", "All cases" or "Volunteers". When that list is not one they can open now, it SHALL lead to their own board.

Under the title, a card SHALL show the stage, the progress summary (capability `case-lifecycle`), and on one line the preparer, the reviewer, the case's labels and the Application ID. A person whose account is not linked to a volunteer SHALL be told so there.

#### Scenario: Back to All cases
- **WHEN** an admin opens a case from All cases with a filter on, then presses the link back
- **THEN** All cases shows with the same filter

#### Scenario: After a reload
- **WHEN** they reload the case page first
- **THEN** the link still reads "All cases"

#### Scenario: The Application ID
- **WHEN** a staff member opens a case
- **THEN** its Application ID is in the card

### Requirement: The Overview starts with the next step and states each fact once
A volunteer's Overview SHALL show "Your next step" first. One "Case details" card SHALL then hold the intake checks, when the case was updated, the return version, who prepared it, the preparation milestones and the review. It SHALL show only what has happened; a case waiting for a reviewer SHALL say so, and that it can't be someone who prepared the return. Every review attempt, questionnaire, correction and Download Exit Form SHALL show once it exists. The office's Overview SHALL keep every office panel. While a return is being prepared, the volunteer's Overview SHALL say that it is prepared in TaxSlayer.

#### Scenario: A case nobody has started
- **WHEN** a site coordinator without effective `admin` opens an unclaimed case
- **THEN** Case details names no preparation version, no milestone and no review

#### Scenario: Two review attempts
- **WHEN** a case was sent back once and then approved
- **THEN** both attempts show with their questionnaires, and Download Exit Form shows on the approved one

### Requirement: Intake answers fold by section
The Intake answers tab SHALL keep every question in its full wording, in the same order, one per row, with the answer in a fixed column beside the question at 17 px; at 800 px or less the answer SHALL be under its question. Each intake step SHALL be a section that folds, and every section SHALL be folded when a case is first opened. A section's title SHALL say how many of its answers are "Not sure", when any are, and those rows SHALL be shaded. Open all and Close all SHALL open and fold every section. Opened sections SHALL stay open while the person moves between that case's tabs and through live updates. A required question with no answer SHALL read "Not answered". A sub-heading that repeats its section's title SHALL NOT show.

#### Scenario: First opened
- **WHEN** a staff member opens a case's Intake answers with two "Not sure" answers under Income
- **THEN** every section is folded, and Income's title says "2 not sure"

#### Scenario: Between tabs
- **WHEN** they open Income, go to Documents and come back
- **THEN** Income is still open

#### Scenario: Another case
- **WHEN** they then open another case
- **THEN** its sections are all folded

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

### Requirement: The case page offers each draft form as one menu
Staff who can open a case's drafts SHALL have two menus on its Intake answers: "Draft 13614-C", with English, 简体中文 and 繁體中文, and "Draft 14446", with English and 繁體中文. Choosing a language SHALL open that draft in a new tab, with the waiting page, the file name and the errors the drafts have. The menus SHALL follow the keyboard rules of the filter menus (capability `staff-page-layout`), and a screen reader SHALL hear the form and the language of each choice. On a phone the two menus SHALL be side by side.

#### Scenario: Opening a Chinese draft
- **WHEN** a preparer opens "Draft 13614-C" and chooses 繁體中文
- **THEN** the 繁體 draft of the case opens in one new tab, and the keyboard is back on the menu's button

#### Scenario: Form 14446 has no 简体
- **WHEN** a preparer opens "Draft 14446"
- **THEN** it offers English and 繁體中文 only

#### Scenario: A screen reader
- **WHEN** a screen reader reaches the third choice of "Draft 13614-C"
- **THEN** it says "Draft 13614-C, 繁體中文"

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

### Requirement: Staff see PCDC's own questions with the other intake answers
"What the client told us" SHALL show the answers to PCDC's own questions (the states the client worked in, and the bank-account question) in their sub-steps, in English, in the wording that client saw. A required one that shows but has no answer SHALL read "Not answered". An answer with several choices that includes "I'm not sure" SHALL be flagged "Not sure" and counted once, as a single "Not sure" answer is.

#### Scenario: The answers show
- **WHEN** staff open the answers of a tax-year-2026 client who worked in Pennsylvania and New Jersey and answered Yes to the bank-account question
- **THEN** the states row reads both states, and the bank-account row reads "Yes"

#### Scenario: A state and not sure
- **WHEN** staff open the answers of a client who chose Pennsylvania and "I'm not sure"
- **THEN** the row shows both, is flagged "Not sure", and adds one to the "Not sure" count

#### Scenario: A case submitted before the questions existed
- **WHEN** staff open the answers of a tax-year-2026 case submitted without them, whose client chose Direct deposit
- **THEN** both rows read "Not answered"
