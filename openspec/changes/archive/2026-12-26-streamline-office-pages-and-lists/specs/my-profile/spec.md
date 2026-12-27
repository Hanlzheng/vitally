## MODIFIED Requirements

### Requirement: My profile shows the office's records read-only
My profile SHALL show:
- this season's roles and confirmed certificates, read-only, under "Managed by the office";
- the email, as plain text, with "Your email is how you sign in.";
- the account status, read-only.

The person's own details SHALL be on the left with each label beside its control, and this season's records, the shifts and Form 13615 on the right; where there is no room for two columns, they SHALL be one under the other. The screen SHALL offer no way to change these. The text SHALL be English only.

#### Scenario: Roles and certificates
- **WHEN** a cleared Reviewer opens My profile
- **THEN** they see Reviewer and their confirmed certificates and "Managed by the office", with no line naming the site coordinator, and no control that changes them

#### Scenario: Email locked
- **WHEN** a cleared Preparer opens My profile
- **THEN** the email is shown as text with "Your email is how you sign in.", and there is no box to edit it

### Requirement: My profile sends a new Form 13615
My profile SHALL have a section headed "Passed a higher certification?" with the sentence "Send your new Form 13615." that offers:
- **Upload**, which opens `uploadUrl` in a new tab, and nothing in its place when there is no link;
- **I've uploaded it**, which marks the Form 13615 sent through `vitally_mark_upload_sent` (capability `volunteer-clearance`) and then reads the profile again.

Once the Form 13615 has a sent date, I've uploaded it SHALL be replaced by "Waiting for review · sent <date>", and Upload, when there is a link, SHALL stay. When the Form 13615 has no sent date and has a review reason, the section SHALL show the setup screen's line for it:
- "Your site coordinator says this is already on file. You don't need to send it again." for exactly "Already on file";
- otherwise, "Your site coordinator looked at this: <reason>. Please send it again or ask them."

Upload and I've uploaded it SHALL still be offered. A refused or failed send SHALL be said on the screen.

#### Scenario: Sending a new 13615
- **WHEN** a cleared Preparer opens My profile, presses Upload, and then presses I've uploaded it
- **THEN** Upload opened the upload link in a new tab, the section shows "Waiting for review · sent <today>", and the Volunteers link of an admin counts one upload to review

#### Scenario: Sent back
- **WHEN** an admin then sends it back with "Wrong form", and the Preparer opens My profile
- **THEN** the section shows "Your site coordinator looked at this: Wrong form. Please send it again or ask them." with Upload and I've uploaded it

#### Scenario: Already on file
- **WHEN** an admin sends the Preparer's new 13615 back with "Already on file"
- **THEN** the section shows "Your site coordinator says this is already on file. You don't need to send it again.", with Upload and I've uploaded it still offered

#### Scenario: Recorded by the office
- **WHEN** an admin ticks the new certificate for the Preparer and saves, and the Preparer opens My profile
- **THEN** the section shows no sent date and no reason, and the new certificate is listed under "Managed by the office"
