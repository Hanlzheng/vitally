## MODIFIED Requirements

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

### Requirement: Staff can log a contact on any case they can open
Every staff persona SHALL be able to log a contact on any case staff can read (every case except a client's private draft), at any stage, whatever the persona's capabilities. An entry SHALL record:
- **Direction**: we contacted the client (outgoing) or the client contacted us (incoming); "we contacted" by default;
- **Contact time**: when the contact happened, now by default, settable when logging, and no later than five minutes from now;
- **Logged by** and **logged at**: the chosen persona and the time of logging, filled in, never typed and never changed afterwards;
- **With**: client, spouse, or other; "other" SHALL require a name of 1 to 80 characters, and client or spouse SHALL carry no name;
- **Method**: phone, text, email, in person or video; phone by default;
- **Purpose**: go over tax return, ask a question, request documents, schedule an appointment, or other; required;
- **Outcome**, which follows the method: for phone and video, reached, no answer, left voicemail, or wrong or invalid number; for text and email, sent, client replied, or failed to deliver; for in person, and for every incoming contact, always reached, with no choice offered;
- **Note**: optional free text of at most 1000 characters; a blank note SHALL be stored as no note.

Direction, with, method, purpose and outcome SHALL be dropdowns, in a grid with the contact time, the note and the button. The grid SHALL have as many columns as the form's own width can hold without cutting a choice short: at most three in a window wider than 800 px, at most two at 800 px or less, and one in a form 480 px wide or less. Direction and method SHALL start on their defaults; with, purpose and outcome SHALL start at "Choose". When no outcome is offered, no outcome dropdown SHALL show. The same form SHALL be used on the Contacts tab, in Follow-up tasks, in the office drawer and for editing an entry. The stored values SHALL be the keys `outgoing`, `incoming`; `phone`, `text`, `email`, `in_person`, `video`; `go_over_return`, `ask_question`, `request_documents`, `schedule_appointment`, `other`; `reached`, `no_answer`, `left_voicemail`, `wrong_number`, `sent`, `replied`, `failed`. The database SHALL refuse an entry that breaks any of these rules. Logging a contact SHALL NOT change the case's stage, revision or history, and SHALL send the client nothing.

There SHALL be one exception: the reviewer of a case at Corrections in progress can't log on it (capability `review-and-corrections`).

#### Scenario: Each staff persona logs a contact
- **WHEN** Alex, Morgan and Sam each log a phone call on a case in a different stage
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

### Requirement: Only the logger or an admin can edit a contact, and every version is kept
The persona that logged an entry, and any persona with the `admin` capability, SHALL be able to edit the entry's direction, contact time, with, name, method, purpose, outcome and note, under the same rules as logging. Any other persona SHALL be refused by the database, and so SHALL the logger while they are the reviewer of a case at Corrections in progress without `admin` or `followup` (capability `review-and-corrections`). Each edit SHALL keep every earlier version unchanged, with who saved it and when. An edited entry SHALL show "edited" and the time of its latest edit, and its earlier versions SHALL be openable from the entry, read-only. An edit sent against a version that is no longer current SHALL be refused as a conflict, and the newest version SHALL be shown. Editing SHALL NOT change the entry's logger, logged-at time or follow-up task.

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
- **WHEN** Alex tries to edit an entry that Morgan logged
- **THEN** no Edit button is offered to Alex, and the database refuses the edit sent directly

#### Scenario: Two edits at once
- **WHEN** Morgan and Sam both open the same entry for editing and Morgan saves first
- **THEN** Sam's save is refused as a conflict and Sam sees Morgan's version

#### Scenario: The logger is the reviewer during corrections
- **WHEN** a reviewer logged a contact, asked for corrections, and then edits that contact
- **THEN** the database refuses it with `FORBIDDEN`, and no Edit button is offered until the case comes back to them
