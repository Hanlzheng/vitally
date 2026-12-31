# case-visibility Specification

## Purpose
Decide which cases each member of staff can read: volunteers read the cases they work on and short lists of the work waiting for them, Intakers chase documents without opening a case, and admins and site coordinators read every case. The database enforces it, and screens follow as soon as access changes.

## Requirements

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

### Requirement: Access follows the current holder at once
When a case's preparer or reviewer is replaced, the previous one SHALL lose the case at that moment, unless another rule still gives it to them. They SHALL stay a preparation participant if they were one. When a season ends, a volunteer's cases of that season SHALL no longer be readable to them.

#### Scenario: Reassigned
- **WHEN** an admin reassigns a case's preparer from Alex Chen to Jordan Park
- **THEN** Jordan Park can read it, Alex Chen reads no row of it, and Alex Chen still can't review it

#### Scenario: A former preparer who holds its help request
- **WHEN** Alex Chen holds a claimed help request on that case when it is reassigned
- **THEN** Alex Chen can still read it, until the request is resolved

#### Scenario: The next season
- **WHEN** a site coordinator starts the next season
- **THEN** a preparer reads no case of the season before, and an admin reads them as before

### Requirement: Volunteers see a short list of waiting cases
`vitally_waiting_cases()` SHALL return this season's waiting cases:
- to a person with effective `prepare`, the cases at Pending intake / filing with no preparer;
- to a person with effective `review`, also the cases at Pending review with no reviewer, except any the person ever took part in preparing.

Each entry SHALL hold only: the id and revision needed to claim it, which queue it is in, client number, the primary taxpayer's first and last name, the languages the client speaks, the service type, the label ids, and when it started waiting. An entry waiting for a reviewer SHALL also hold the preparer's name. Waiting SHALL count from the move that put the case in the queue.

A person with neither capability SHALL be refused with `FORBIDDEN`.

#### Scenario: Exactly these fields
- **WHEN** a preparer reads the list, and a waiting case has a phone, an address, a household and an Application ID
- **THEN** the entry's keys are exactly the ones named above, and none of those values is in the answer

#### Scenario: A preparer and a reviewer
- **WHEN** one case waits for a preparer and one, prepared by Alex Chen, waits for a reviewer
- **THEN** a Preparer gets the first, a Reviewer gets both and sees Alex Chen's name on the second

#### Scenario: A case they once prepared
- **WHEN** Alex Chen, who can review, prepared a case before it was reassigned, and it now waits for a reviewer
- **THEN** it is not in Alex Chen's list

#### Scenario: A reminder does not restart the wait
- **WHEN** a case has waited four days and an admin sends its client a reminder
- **THEN** it still says it has waited four days

### Requirement: The work board shows a volunteer's own cases and the waiting ones
For a person who does not see every case, the Work board SHALL list the waiting cases and their own cases on its three tabs. A waiting case SHALL show its fields as text, with **Claim** or **Claim review**, and SHALL NOT offer a link, Open or a phone. The language and service filters SHALL cover both kinds of row. The "Everyone / Mine" filter SHALL NOT show. The board SHALL say "To find a finished case, search by name or client number."

A person who sees every case SHALL keep the board they have today.

#### Scenario: Claim from the list
- **WHEN** a preparer presses Claim on a waiting case
- **THEN** the case is theirs, and its page opens with the answers

#### Scenario: Someone else's work is not listed
- **WHEN** a preparer opens the Preparation tab, and other volunteers are preparing five cases
- **THEN** only the preparer's own cases are listed and counted

#### Scenario: Finding a finished case
- **WHEN** a volunteer searches for part of the name of an Accepted case they prepared
- **THEN** it shows under "Search results" and opens

### Requirement: An unseen case answers as if it did not exist
A staff member's action on a case they can't read SHALL be refused with `NOT_FOUND`, with the same message and detail as for an id that does not exist, whatever the case's stage, season or revision. This SHALL hold for every case action, logging and editing a contact, setting a label, and help request actions. Where another requirement says that a staff member's action on a case is refused with another code, it SHALL apply to a case they can read.

Only these SHALL be accepted on a case the caller can't read:
- claiming preparation, or a review, of a case in the caller's own waiting list;
- logging a contact, and correcting a contact they logged, on a case in the caller's own list of clients waiting for documents;
- recording a received document, by a person with effective `receive_documents`, on a submitted case of this season.

#### Scenario: Every action
- **WHEN** a cleared preparer sends each staff action for another volunteer's case, and again for an id that does not exist
- **THEN** both answers are `NOT_FOUND` with the same message and detail, nothing is written, and no receipt is stored

#### Scenario: Two people claim at once
- **WHEN** two preparers claim the same waiting case at the same moment
- **THEN** one gets it, the other is refused with `NOT_FOUND`, and the other's board says "Someone else may have taken this case. The list is up to date now."

#### Scenario: The current preparer claims the review
- **WHEN** a case's current preparer, who can review, claims its review
- **THEN** it is refused with `SELF_REVIEW`, because they can see the case

### Requirement: A repeated action still returns its result after access ended
An action that was accepted SHALL return its stored result when it is sent again with the same action id by the same person, even if they can no longer read the case. This SHALL include an action that itself ended their access. The checks that already apply to a repeated action SHALL stay: the person is cleared and still holds the capability it needs. An action's answer, the first or a repeated one, SHALL leave out the Application ID for a staff member who can't read the case at that moment.

The page SHALL then show the action's normal confirmation on the list, and no error about the case.

#### Scenario: Resolving a help request with a lost reply
- **WHEN** an Intaker resolves the help request they hold, the reply is lost, and the same action is sent again
- **THEN** it returns the stored result, the request is resolved once, and the page shows the confirmation on Follow-ups with no error

#### Scenario: The last document arrives before the retry
- **WHEN** an Intaker logs a contact on a client waiting for documents, or corrects one, the reply is lost, the case then stops waiting for documents, and the same action is sent again
- **THEN** it returns the stored result, the entry is saved once, and Follow-ups shows the normal confirmation with no error

#### Scenario: Reassigned before the retry
- **WHEN** a preparer's logged contact was saved but its reply was lost, an admin then reassigns the case, and the contact is sent again
- **THEN** it returns the stored result, and only one entry exists

#### Scenario: The Application ID in an answer
- **WHEN** an Intaker records a document on a case they can't open, and sends the same action again
- **THEN** neither answer holds the Application ID, and an admin's answer to the same action holds it both times

#### Scenario: A new action after losing the case
- **WHEN** the same preparer sends a new contact with a new action id
- **THEN** it is refused with `NOT_FOUND`

### Requirement: Finished cases are read-only for their volunteers
At Accepted and Closed, the database SHALL refuse these from the case's preparer and reviewer with `FORBIDDEN`, unless they hold `admin` or `followup`: changing contact details, recording materials, marking or moving a document card, setting a label, logging a contact, and editing a contact they logged. Nothing SHALL be written.

The case page SHALL show them no form or button that changes the case, and SHALL say "This case is finished. You can read it until the season ends."

#### Scenario: Each change after Accepted
- **WHEN** the preparer, and then the reviewer, of an Accepted case sends each of those changes directly to the database
- **THEN** each is refused with `FORBIDDEN`, and nothing is written

#### Scenario: Each change after Closed
- **WHEN** the same is tried on a Closed case
- **THEN** each is refused with `FORBIDDEN`, and nothing is written

#### Scenario: The office is not limited
- **WHEN** an admin logs a contact on an Accepted case
- **THEN** it is saved

### Requirement: Whoever claims a help request reads its case until it is resolved
Claiming a help request that names a current-season case SHALL let the person read that whole case, answers and phone included, log contacts on it, and correct the contacts they logged themselves on that case, whenever they logged them. They SHALL NOT correct anyone else's contact, edit anything else on the case, or move it, unless another rule lets them. Their access SHALL end when the request is resolved.

#### Scenario: Claimed, then resolved
- **WHEN** an Intaker claims a help request on Lena Ortiz's case, logs a contact, and resolves the request
- **THEN** they can read the case and the contact is saved, and after resolving they read no row of the case

#### Scenario: Reading, not editing
- **WHEN** the same Intaker sets a label or changes the contact details while holding the request
- **THEN** each is refused with `FORBIDDEN`

#### Scenario: Correcting their own entry
- **WHEN** the Intaker who holds the request corrects a contact they logged, and then tries to correct one that Morgan Lee logged
- **THEN** the first is saved with its earlier version kept, and the second is refused with `FORBIDDEN`

#### Scenario: Correcting after the request is resolved
- **WHEN** the Intaker resolves the request and then sends a new correction of their own entry
- **THEN** it is refused with `NOT_FOUND`

### Requirement: Open help requests are listed only for people who can claim them
`vitally_open_help_requests()` SHALL return the open help requests to a person with effective `assist`, and SHALL refuse anyone else with `FORBIDDEN`. Each entry SHALL hold only the id and revision needed to claim it, its title, its language, since when it waits, and the client number and name when it names a case. It SHALL NOT hold the case's id or the client's contact preference.

A person who does not see every case SHALL read a help request directly only while they hold it. An action on one they neither hold nor can claim SHALL be refused with `NOT_FOUND`.

#### Scenario: Before and after claiming
- **WHEN** an open help request's contact preference is "Call after 5, (215) 555-0123"
- **THEN** an Intaker's list shows its title and client without that text, and shows the text once they claim it

#### Scenario: Taken by someone else
- **WHEN** an Intaker claims a help request that another Intaker claimed a moment before
- **THEN** it is refused with `NOT_FOUND`, and the request leaves their list

### Requirement: An Intaker sees which clients still owe documents
`vitally_documents_waiting()` SHALL return every current-season case at Waiting for documents with at least one open document request, whether or not the client has an account, to a person with effective `receive_documents`, and SHALL refuse anyone else with `FORBIDDEN`. A case on Hold SHALL NOT be in it.

Each entry SHALL hold only:
- the case's id, revision, client number, the primary taxpayer's name and the languages the client speaks;
- whether the client has an account;
- the title of each open request, and since when the oldest of them has been open;
- the client's phone, best time and note for contact;
- the last contact: when, direction and method, outcome, and who logged it;
- the contacts the caller logged themselves on that case, in full.

#### Scenario: Both kinds of client
- **WHEN** Lena Ortiz's office-entered case and Wei Chen's case, sent from an account, both wait for documents with an open request
- **THEN** an Intaker's list has both

#### Scenario: Exactly these fields
- **WHEN** an Intaker reads the list, and a listed case has answers, a spouse phone, labels, and a contact with a note that Morgan Lee logged last
- **THEN** the entry's keys are exactly the ones named above, the last contact shows its time, method, outcome and Morgan Lee's name without the note, and no answer beyond the name and languages, no spouse phone and no label is in it

#### Scenario: Everything has arrived
- **WHEN** a listed case's last open request is recorded as received and waits to be verified
- **THEN** the case leaves the list

#### Scenario: A call does not restart the wait
- **WHEN** the oldest open request is six days old and someone logs a contact
- **THEN** the entry still says six days

### Requirement: An Intaker contacts a client who owes documents
While a case is in their list, a person with effective `receive_documents` SHALL be able to log a contact on it and correct a contact they logged themselves, under the same rules as anyone else's entries. They SHALL NOT correct anyone else's entry, link a contact to an office task without `followup`, or change the contact details. The list SHALL NOT give them the case: every case-data table SHALL still return no row of it, and no link or button SHALL open it.

This SHALL end as soon as the case leaves the list, and SHALL be decided by the database on the locked case.

#### Scenario: Chasing a document
- **WHEN** an Intaker reveals the phone in Lena Ortiz's row, calls, and logs "No answer"
- **THEN** the contact is saved under their name, and the row shows it as the last contact

#### Scenario: Correcting an entry
- **WHEN** the Intaker corrects that entry to "Left voicemail", and then tries to correct one that Morgan Lee logged
- **THEN** the first is saved with its earlier version kept, and the second is refused with `FORBIDDEN`

#### Scenario: The case itself stays closed
- **WHEN** the same Intaker reads every case-data table, sets a label, or changes the contact details of the listed case
- **THEN** they get no row, and each change is refused with `NOT_FOUND`

#### Scenario: No longer waiting
- **WHEN** the case goes to another stage or to a Hold, or its last open request is received, and the Intaker then logs a contact or corrects their own entry with a new action id
- **THEN** it is refused with `NOT_FOUND`, and the phone is no longer in the list or on the page

#### Scenario: Found by name only
- **WHEN** an Intaker finds a client by name whose case is in preparation
- **THEN** no phone or contact is shown, and logging a contact on it is refused with `NOT_FOUND`

### Requirement: An Intaker finds a client by name
Follow-ups SHALL give a person with effective `receive_documents` who does not see every case a **Find a client** box. `vitally_find_client(p_name)` SHALL need at least two characters, not counting spaces, and SHALL return at most 20 submitted cases of the current season whose primary taxpayer's name matches, by the same matching rules as the Work board's search, and whether there are more.

Each result SHALL hold only the case's id, client number, name and stage. The page SHALL show the stage's plain name. The search SHALL NOT show clients until a name is typed, and the name SHALL NOT go into the page's address or be kept after a reload.

#### Scenario: Finding a client
- **WHEN** an Intaker types "garc" and José García's case is at Waiting for documents
- **THEN** the result reads the client number, "José García" and "Waiting for documents", and nothing else about the client

#### Scenario: One character
- **WHEN** an Intaker types "g"
- **THEN** the page asks for at least two characters, and the database refuses the same search with `VALIDATION`

#### Scenario: A draft or an earlier season
- **WHEN** the name matches a client's unsubmitted application and a case of the season before
- **THEN** neither is in the results

#### Scenario: Too many
- **WHEN** 25 cases match
- **THEN** 20 show, with "More clients match. Keep typing the name."

### Requirement: An Intaker sees a client's documents and records new ones
From a result, a person with effective `receive_documents` SHALL be able to open the client's documents. `vitally_client_documents(p_case_id)` SHALL return only: the case's id, revision, client number, name, stage and, on a Hold, the stage it came from; whether the client has an account; each open document request's id, title and message; and each received document's name, its request's title and when it was received. For a case that is not a submitted case of this season it SHALL answer `NOT_FOUND`.

For each open request the page SHALL offer **Record document received** when the client has no account and the stage allows it, and otherwise SHALL say why not. Recording SHALL use the action the office uses today, SHALL show the updated list, and SHALL NOT open the case.

#### Scenario: Recording a document
- **WHEN** an Intaker finds a client with no account whose case waits for "W-2 from the second job", and presses Record document received
- **THEN** the request leaves the open ones, the document shows as received, and the preparer or the office sees it waiting to be verified

#### Scenario: Nothing beyond the list
- **WHEN** an Intaker reads that client's documents
- **THEN** the answer has no intake answer, phone, contact, history, label, preparer, reviewer or checklist item, and reading the case itself returns no row

#### Scenario: A client with an account
- **WHEN** the client has an account
- **THEN** the page shows the same lists and says "This client sends documents from their own account."

#### Scenario: The case changed meanwhile
- **WHEN** a colleague records the same document first
- **THEN** the Intaker's press is refused, the list is read again, and the page says that the case changed

### Requirement: Screens learn that access changed without learning about the case
When a case enters, leaves or changes in a waiting list, a help request becomes or stops being open, or anything shown in the list of clients waiting for documents changes, every open staff window SHALL read its lists again. When a person stops being a case's preparer, reviewer or helper, that person's windows SHALL read again. The message that causes this SHALL hold no case, client, person's name or action, and one meant for a person SHALL reach only that person.

An open case page that the person can no longer read SHALL close, show the list they came from, and say "You can't open this case any more. It may have been given to someone else."

#### Scenario: Another volunteer claims
- **WHEN** two preparers have the Unclaimed tab open, and one claims a case
- **THEN** the case leaves the other's tab without a reload

#### Scenario: Documents are asked for, received or chased
- **WHEN** an Intaker has Follow-ups open, and a colleague asks a client for a document, records the last one, changes a listed client's phone, or logs a contact with a listed client
- **THEN** the list shows it without a reload

#### Scenario: The list's client leaves while its panel is open
- **WHEN** an Intaker has a listed client's panel open and the case stops waiting for documents
- **THEN** the panel closes, the phone is gone from the page, and Follow-ups says "This client may not be waiting for documents any more. The list is up to date now."

#### Scenario: Reassigned while open
- **WHEN** Alex Chen has a case open, and an admin reassigns it
- **THEN** the page closes to the Work board with that message, and no part of the case stays on the page

#### Scenario: What the message holds
- **WHEN** the signals a case caused are read by every kind of account
- **THEN** cleared staff get only an id, the workspace, a time and, on their own, their person id; clients and uncleared staff get none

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
