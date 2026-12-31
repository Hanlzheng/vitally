# client-folder-link Specification

## Purpose
Each case can hold one link to the client's OneDrive folder. Admins enter, change and clear it; the case's preparer and reviewer open it while they work on the case. This capability says who gets the link and when, which addresses are accepted, and where the address may never appear.

## Requirements

### Requirement: A case holds one client folder link, and only Admins change it
A case SHALL hold at most one client folder link: the web address of that client's folder in PCDC's OneDrive. ViTally SHALL store the address and no file.

`vitally_set_client_folder` SHALL set, change or clear the link, and a blank address SHALL clear it. It SHALL be allowed only for a cleared staff member with effective `admin`. Anyone else who can read the case SHALL be refused with `FORBIDDEN`, a site coordinator without the Admin role included. A staff member who can't read the case SHALL be refused with `NOT_FOUND`, and a client with `FORBIDDEN`. A refused call SHALL write nothing and store no receipt.

The link SHALL be changeable at every stage of a current-season case that staff can open, Accepted and Closed included. On a case of an earlier season the call SHALL be refused with `INVALID_TRANSITION` (`PAST_SEASON`).

#### Scenario: An Admin sets, changes and clears it
- **WHEN** an Admin saves a link on Lena Ortiz's case, saves another one, and then clears it
- **THEN** the case holds the first link, then the second, then none

#### Scenario: Everyone else is refused
- **WHEN** the case's preparer, its reviewer, an Intaker who holds its help request, and a site coordinator whose only role is Preparer each send a link for it
- **THEN** each is refused with `FORBIDDEN`, and nothing is written

#### Scenario: Someone else's case
- **WHEN** a preparer sends a link for a case they don't work on, and for an id that does not exist
- **THEN** both answers are `NOT_FOUND` with the same message and detail

#### Scenario: A finished case
- **WHEN** an Admin changes the link of an Accepted case
- **THEN** it is saved

### Requirement: Two Admins do not overwrite each other
A change to the link or to the exception SHALL carry the revision the page showed when the person began. When it is not the current one, the change SHALL be refused with `CONFLICT` and nothing SHALL be written. A repeated request with the same action id SHALL return the stored result, provided the person still has effective `admin`. Saving what is already saved SHALL change nothing and add no history.

Changing the link or the exception SHALL NOT change the case's own revision.

#### Scenario: Changed meanwhile
- **WHEN** an Admin starts typing a link, another Admin saves one, and the first presses Save link
- **THEN** it is refused, the page shows the other Admin's link and says "Someone else changed this link. The newest one is shown now."

#### Scenario: A lost reply
- **WHEN** a save lands, its reply is lost, and the Admin presses Save link again
- **THEN** the link is saved once, and the history has one line

#### Scenario: The preparer is in the middle of something
- **WHEN** a preparer is filling in the hand-off form, an Admin saves the link, and the preparer sends the form
- **THEN** the form is accepted

### Requirement: Only OneDrive and SharePoint links are accepted
The database SHALL accept an address only when it uses `https`, is at most 2000 characters, has a path after its host, and its host is `1drv.ms`, `onedrive.live.com`, or a name ending in `.sharepoint.com`. It SHALL refuse a user name, a port, a space, a backslash or any other character a web address may not hold. Spaces around the address SHALL be dropped. The refusal SHALL be `VALIDATION` with the detail `CLIENT_FOLDER_LINK`, and the page SHALL say "Paste a OneDrive or SharePoint folder link that starts with https://."

The accepted hosts SHALL be listed in one place, in the database.

#### Scenario: Accepted
- **WHEN** an Admin saves `https://pcdc-example.sharepoint.com/:f:/s/clients/Ab12?e=x1`, `https://pcdc-example-my.sharepoint.com/personal/office/Ab12`, `https://1drv.ms/f/s!Ab12` or `https://onedrive.live.com/?id=Ab12`
- **THEN** it is saved

#### Scenario: Refused
- **WHEN** an Admin saves `http://1drv.ms/f/x`, `https://sharepoint.com/x`, `https://evilsharepoint.com/x`, `https://a.sharepoint.com.example.com/x`, `https://a.sharepoint.com@example.com/x`, `https://example.com\.sharepoint.com/x`, `https://a.sharepoint.com:8443/x`, `https://a.sharepoint.com`, `javascript:alert(1)` or an address of 2001 characters
- **THEN** each is refused with `VALIDATION`, and the link stays as it was

### Requirement: The preparer and reviewer get the link while the case is open
`vitally_client_folder` SHALL give the link of a case to:
- a cleared staff member with effective `admin`, and a cleared site coordinator, always;
- the case's current preparer and current reviewer, until the case is Accepted or Closed.

It SHALL NOT give it to anyone else who can read the case, such as a person holding its help request. For a case the caller can't read it SHALL answer `NOT_FOUND`. The database SHALL decide this on every read.

Someone who stops being the case's preparer or reviewer SHALL stop getting the link at that moment.

#### Scenario: Preparer and reviewer
- **WHEN** a case with a link is in preparation, in review, or back for corrections
- **THEN** its current preparer and its current reviewer get the link

#### Scenario: Reassigned
- **WHEN** an Admin reassigns the case from Alex Chen to Jordan Park
- **THEN** Jordan Park gets the link, Alex Chen is answered `NOT_FOUND`, and Alex Chen's open page of the case closes

#### Scenario: Reassigned, but still helping
- **WHEN** Alex Chen also holds the case's help request when it is reassigned
- **THEN** Alex Chen can still open the case, and the answer holds no link

#### Scenario: Site coordinator without the Admin role
- **WHEN** a cleared site coordinator whose only role is Preparer opens the case
- **THEN** they see the link, and no way to change it

### Requirement: A finished case hides the link until an Admin shows it again
Once a case is Accepted or Closed, its preparer and reviewer SHALL NOT get the link, and the answer SHALL hold no address. `vitally_show_client_folder` SHALL let a cleared staff member with effective `admin` show the link to them again, and stop showing it. Its refusals SHALL be those of setting the link.

Showing it again SHALL need a finished case and a link, and SHALL otherwise be refused with `INVALID_TRANSITION`. It SHALL stay on until an Admin turns it off, also when the link is changed or cleared meanwhile. It SHALL NOT give a volunteer a case of an earlier season.

#### Scenario: Accepted
- **WHEN** a case with a link becomes Accepted
- **THEN** the preparer's and the reviewer's next read holds no address, and an Admin's still does

#### Scenario: Closed
- **WHEN** a case with a link is closed
- **THEN** the same holds

#### Scenario: A notice arrives later
- **WHEN** an Admin shows the link of an Accepted case again, and later stops showing it
- **THEN** the preparer and reviewer get it in between, and not after

#### Scenario: Not finished yet
- **WHEN** an Admin tries to show the link again on a case in review
- **THEN** it is refused with `INVALID_TRANSITION`

### Requirement: The case page shows the client folder first in Documents
The Documents tab SHALL start with a "Client folder" panel on both case pages, for everyone who may get the link and for the preparer and reviewer of a finished case. It SHALL NOT show for anyone else.
- With a link: **Open client folder**, which SHALL open the link in a new tab without telling OneDrive which page it came from.
- With none: "No client folder link yet. Ask the office." For an Admin on the office page, the empty form instead.
- On a finished case, for its preparer and reviewer: "This case is finished, so the client folder link isn't shown any more. Ask the office if you need it."

On the office case page only, an Admin SHALL also get the field "OneDrive folder link" with **Save link**, and **Clear link** when there is one. On a finished case with a link they SHALL also get "The preparer and reviewer can't see this link any more." with **Show it to them again**, or "The preparer and reviewer can see this link again." with **Stop showing it**. On a finished case whose link was shown again and then cleared, they SHALL get "The preparer and reviewer will see a link you save here." with **Stop showing it**. With no link and nothing shown again, they SHALL get neither line.

**Save link** with an empty field SHALL clear the saved link. With no saved link it SHALL send nothing, and the page SHALL say "Paste a OneDrive or SharePoint folder link that starts with https://." beside the field, with the keyboard in the field.

A link typed and not sent SHALL count as unsaved input on the case page.

#### Scenario: Opening the folder
- **WHEN** the preparer presses Open client folder
- **THEN** the link opens in a new tab, and the case page stays as it was

#### Scenario: Nothing set
- **WHEN** a reviewer opens the Documents tab of a case with no link
- **THEN** it reads "No client folder link yet. Ask the office."

#### Scenario: Shown again, then cleared
- **WHEN** an Admin shows an Accepted case's link again and then clears it
- **THEN** the panel reads "The preparer and reviewer will see a link you save here.", and **Stop showing it** turns the exception off

#### Scenario: Save link with nothing to save
- **WHEN** an Admin presses Save link with an empty field on a case with no link
- **THEN** the page says "Paste a OneDrive or SharePoint folder link that starts with https://." beside the field, and nothing is sent

#### Scenario: An Admin on the Cases side
- **WHEN** an Admin who is also a Preparer opens the case on the Cases side
- **THEN** the panel shows Open client folder and no form

### Requirement: An open case page follows the link
When the link is set, changed or cleared, or the exception is turned on or off, every open page of that case SHALL read it again without a reload. So SHALL a page whose case becomes Accepted or Closed. A page that missed the change SHALL read it when it wakes. The message that causes this SHALL NOT hold the address.

#### Scenario: Set while the case is open
- **WHEN** the preparer has the case's Documents tab open with half a sentence typed in a form, and an Admin saves the link
- **THEN** Open client folder appears without a reload, and the typed text stays

#### Scenario: Accepted while the case is open
- **WHEN** the reviewer has the tab open with the link, and the office records that the return was accepted
- **THEN** the link leaves the page without a reload

### Requirement: The history says who changed the link, and never the address
Each change SHALL add one line to the case's staff history, with the person and the time: "added the client folder link", "changed the client folder link", "cleared the client folder link", "showed the client folder link to the preparer and reviewer again", or "stopped showing the client folder link to the preparer and reviewer". The client's own history SHALL get no line, and the client SHALL NOT be notified.

The address SHALL be stored only in the link's own table, and SHALL be given only by `vitally_client_folder`. It SHALL NOT be in a history line, a stored receipt, an error, a notification, a live message, a log line written by ViTally, the browser's storage, the waiting lists, any answer to a client, or the season export. It SHALL be deleted with the case.

#### Scenario: Reading the history
- **WHEN** an Admin sets the link, and the preparer opens History
- **THEN** it says that the Admin added the client folder link, without the address

#### Scenario: Looking for the address
- **WHEN** a case has a link, and every other table, every waiting list, the client's own answers and the season export are searched for it
- **THEN** it is found in none of them

#### Scenario: A refused address
- **WHEN** an Admin saves an address that is not accepted
- **THEN** the error's message, detail and hint don't hold it

#### Scenario: The case is deleted
- **WHEN** a case with a link is deleted
- **THEN** its link is gone too
