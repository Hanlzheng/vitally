# posted-updates Specification

## Purpose
Notifications and Post an update: short updates a ceiling admin writes for staff on the current season's roster (everyone, or chosen roles), with the audience resolved live. It covers who may write them and how they are validated, the draft, posted and unpublished states (all three can be deleted, an unpublished update can be edited and published again, and its audience can still read it for 10 minutes), the record a deleted update leaves, the feed and its read state, which staff can read the rows, live delivery to open staff windows, the Post an update screen with its preview and table, the confirmations for Unpublish, Publish again and Delete, and the Notifications entry with its unread badge in every staff sidebar.

## Requirements

### Requirement: An update's audience is resolved live from the current season's roster
An update SHALL have the audience `everyone` ("All volunteers") or `roles`, with a non-empty subset of `greeter`, `intaker`, `preparer`, `reviewer` and `admin`. A person SHALL be in an update's audience when all of these hold:
- their person has an active account in the update's workspace (`accounts.status = 'active'`, capability `sign-in-accounts`), on an active `staff` membership: an invitation not yet used, or a deactivated account, does not count;
- they have a `roster_entries` row for the workspace's current season;
- the audience is `everyone`, or that entry's roles include at least one of the update's roles.

Clearance SHALL NOT matter. The audience SHALL be evaluated whenever it is read, never stored per person, so people added to the roster later are in it, and people who leave it are not. The audience check SHALL live in one function.

#### Scenario: An uncleared volunteer is in All volunteers
- **WHEN** a staff member has a current-season roster entry with no roles, and an update to All volunteers is posted
- **THEN** that staff member is in its audience

#### Scenario: Added to the roster later
- **WHEN** an update to All volunteers was posted yesterday, and a staff member gets a current-season roster entry today
- **THEN** that staff member is in its audience and sees it in their feed

#### Scenario: No current-season entry
- **WHEN** a staff member has a roster entry for an earlier season only
- **THEN** they are in no update's audience

#### Scenario: Inactive membership
- **WHEN** a person with a current-season roster entry has only an inactive staff membership
- **THEN** they are in no update's audience

#### Scenario: An invitation not yet used
- **WHEN** a volunteer with a current-season roster entry has been invited and has not signed in yet, so their account is `invited`
- **THEN** they are in no update's audience, and the admin's audience counts leave them out

#### Scenario: A deactivated account
- **WHEN** an admin deactivates a volunteer's account
- **THEN** that volunteer is in no update's audience and reads no update row

#### Scenario: A role audience
- **WHEN** an update's audience is Reviewer, and one staff member's entry has Reviewer and another's has only Preparer
- **THEN** only the first is in its audience

### Requirement: Only a ceiling admin writes updates
`vitally_save_update` and `vitally_update_action` SHALL be allowed only for a `staff` caller who is a workspace admin in that workspace (`is_workspace_admin`: a site coordinator, or holding the Admin role this season; capability `volunteer-roster`), cleared or not. In this capability, "ceiling admin" SHALL mean such a workspace admin. Any other caller SHALL be refused with `FORBIDDEN`, and nothing SHALL be written. Every write to `posted_updates` and `update_reads` SHALL go through the public RPCs, because signed-in users have no insert, update or delete grant on either table.

#### Scenario: An uncleared site coordinator posts
- **WHEN** a site coordinator who has no roles posts an update
- **THEN** it is posted

#### Scenario: An uncleared admin posts
- **WHEN** a staff member with the Admin role who is not cleared, and is not a site coordinator, posts an update
- **THEN** it is posted

#### Scenario: A preparer tries to post
- **WHEN** a cleared staff member with only the Preparer role, who is not a site coordinator, calls `vitally_save_update`
- **THEN** it is refused with `FORBIDDEN`, and nothing is stored

#### Scenario: A client tries to post
- **WHEN** a client calls `vitally_save_update`
- **THEN** it is refused with `FORBIDDEN`

#### Scenario: No direct writes
- **WHEN** a signed-in admin tries to insert into `posted_updates` or `update_reads` directly
- **THEN** the insert is refused

### Requirement: An update is validated
An update SHALL have:
- a kind, `irs_policy` ("IRS policy update") or `office_notice` ("Office notice");
- a title of 1 to 120 characters and a message of 1 to 2000 characters, both after trimming;
- an audience as above;
- an optional "keep at the top until" date;
- an "ask to confirm" flag.

An IRS link SHALL be optional, allowed only on an `irs_policy` update, at most 500 characters, and an `https` URL whose host is `irs.gov` or ends in `.irs.gov`. An invalid update SHALL be refused with `VALIDATION`, naming the field, and nothing SHALL be stored. The browser SHALL show the same checks in the form before sending.

#### Scenario: A link that is not irs.gov
- **WHEN** an admin saves an IRS policy update with the link `https://example.org/irs`
- **THEN** it is refused with `VALIDATION` naming the link, and the form shows the problem

#### Scenario: A link on an office notice
- **WHEN** an admin saves an office notice with an IRS link
- **THEN** it is refused with `VALIDATION`

#### Scenario: An empty title or message
- **WHEN** an admin saves an update whose title or message is only spaces, tabs or line breaks
- **THEN** it is refused with `VALIDATION` naming that field, and nothing is stored

#### Scenario: A role audience with no roles
- **WHEN** an admin saves an update with audience `roles` and no roles chosen
- **THEN** it is refused with `VALIDATION` naming the roles

### Requirement: Editing a posted update keeps reads unless the admin asks everyone to read it again
Saving changes to a posted update SHALL keep it posted and record that it was edited. By default, its reads and confirmations SHALL be kept. When the admin ticks "Ask everyone to read it again", every read and confirmation of that update SHALL be removed in the same save, so it is unread for everyone. The checkbox SHALL be offered only when editing a posted update. Saving changes to a draft SHALL NOT touch any read.

#### Scenario: A typo fix keeps confirmations
- **WHEN** an update has 6 confirmations, and an admin fixes a typo without ticking the checkbox
- **THEN** it still has 6 confirmations, and the panel marks it "Edited"

#### Scenario: Ask everyone to read it again
- **WHEN** an admin edits a posted update with "Ask everyone to read it again" ticked
- **THEN** it has no reads or confirmations, and it is unread in every audience member's feed

### Requirement: An admin can edit an unpublished update, and it stays unpublished
A ceiling admin SHALL be able to save changes to an unpublished update, with the same fields as a posted one, so a mistake (for example a client's name) can be fixed after Unpublish. The save SHALL record the edit, keep the update unpublished and keep its unpublished time, its posted time and every read and confirmation. `post` SHALL change nothing, and "Ask everyone to read it again" (`askAgain`) SHALL be refused with `VALIDATION` naming `askAgain`. The revision check and the receipt replay SHALL apply as for any write. The edited update SHALL stay out of every feed until an admin publishes it again.

#### Scenario: A client's name fixed after Unpublish
- **WHEN** an admin unpublishes an update that named a client, then edits it to remove the name
- **THEN** it is still unpublished, with the new text, its reads kept and "Edited" recorded, and it is in no feed

#### Scenario: Asking everyone to read an unpublished update again
- **WHEN** an admin saves changes to an unpublished update with `askAgain`
- **THEN** it is refused with `VALIDATION` naming `askAgain`, and nothing changes

#### Scenario: A non-admin edit
- **WHEN** a preparer saves changes to an unpublished update
- **THEN** it is refused with `FORBIDDEN`

#### Scenario: A stale or replayed edit of an unpublished update
- **WHEN** an admin saves an unpublished update with a stale revision, and then replays a successful save's action id
- **THEN** the stale save is refused with `CONFLICT`, and the replay returns the first result without a second change

### Requirement: The feed returns the caller's posted updates in one item shape
`vitally_my_updates()` SHALL return, for a `staff` caller (cleared or not), the posted updates whose audience includes the caller, and the badge count. A client SHALL be refused with `FORBIDDEN`; an anonymous caller SHALL have no execute grant.

Each item SHALL have exactly these fields, so later system notifications can join the same feed with their own `source`:
- `source` (`posted_update`), `id`, `kind`, `title`, `message`, `irsLink`;
- `postedAt`, `postedByName`, `edited`, `pinned`;
- `askConfirm`, `readAt`, `confirmedAt`.

The order SHALL be:
- pinned items first;
- then the rest;
- within each group, newest `postedAt` first.

An item SHALL be pinned while its "keep at the top until" date is today or later in New York time. A past date only stops pinning; it SHALL NOT hide the item.

The badge count SHALL be the number of items that are unread, or that ask for confirmation and are not confirmed.

#### Scenario: Pinned first
- **WHEN** an older update is kept at the top until a future date, and a newer one is not pinned
- **THEN** the older one comes first

#### Scenario: A past pin date
- **WHEN** an update's keep-at-the-top date was yesterday
- **THEN** it is in the feed, not pinned, ordered by when it was posted

#### Scenario: Drafts and unpublished updates are not in the feed
- **WHEN** the workspace has a draft, a posted and an unpublished update to All volunteers
- **THEN** a volunteer's feed holds only the posted one

#### Scenario: Unconfirmed keeps the badge
- **WHEN** a volunteer has read an update that asks for confirmation but has not confirmed it
- **THEN** the badge count includes it

### Requirement: Opening the panel marks its updates read, and "I've read this" confirms
`vitally_mark_updates(p_update_ids, p_confirm)` SHALL record, for the signed-in staff caller and each given id in their feed, that they read it. It SHALL keep the first read time. With `p_confirm` true, for an update that asks for confirmation, it SHALL also record the first confirmation time. Ids not in the caller's feed SHALL be ignored without saying why. More than 200 ids SHALL be refused with `VALIDATION`. It SHALL store no receipt. An update deleted while the call runs SHALL be ignored in the same way: the call SHALL NOT fail.

The browser SHALL:
- mark every unread item shown when the Notifications panel opens;
- show an "I've read this" button on each item that asks for confirmation and is not confirmed;
- show the confirmation date once confirmed;
- when an item leaves the open panel, keep the panel open and the keyboard focus inside it.

#### Scenario: Opening the panel
- **WHEN** a volunteer with two unread updates, neither asking for confirmation, opens the panel
- **THEN** both are recorded as read, and the badge goes to 0

#### Scenario: Confirming
- **WHEN** the volunteer presses "I've read this" on an update that asks for confirmation
- **THEN** the confirmation is recorded, the button is replaced by the confirmation date, and the badge drops by one

#### Scenario: Someone else's update
- **WHEN** a volunteer marks the id of an update addressed only to Reviewers, and they are not a Reviewer
- **THEN** nothing is recorded, and the call reports 0 marked

#### Scenario: Marking again keeps the first time
- **WHEN** a volunteer opens the panel twice
- **THEN** each update's read time is the first one

#### Scenario: Confirming an update that has just been deleted
- **WHEN** an admin deletes an update while a volunteer presses "I've read this" on it
- **THEN** the call reports 0 marked and shows no error, the item leaves the panel, and the panel stays open

### Requirement: Read state is reachable only through the RPCs
`update_reads` SHALL have row security on, with no grant to `anon` or `authenticated`. No signed-in user SHALL read or write it directly. It SHALL NOT be in the realtime publication.

#### Scenario: A direct read
- **WHEN** a signed-in admin selects from `update_reads`
- **THEN** the read is refused

### Requirement: Staff read posted-update rows only as admins or as their audience
`posted_updates` SHALL be readable by signed-in users only through two policies:
- a ceiling admin reads every row in their workspace;
- any staff member reads the posted rows whose audience includes them, and the unpublished ones for 10 minutes after they were unpublished.

The 10 minutes SHALL be written in one place (`vitally_policy.unpublished_read_window()`). They let realtime, which checks the policy when it sends a change, tell an open window that an update was unpublished or edited after that. After them only ceiling admins SHALL read an unpublished row. The feed SHALL leave unpublished updates out, and `vitally_mark_updates` SHALL ignore them, inside the 10 minutes and after. A client SHALL read no rows. The audience policy SHALL NOT depend on clearance.

#### Scenario: Just unpublished
- **WHEN** a preparer in an update's audience selects from `posted_updates` within 10 minutes of its Unpublish
- **THEN** they get the row, and it is not in their feed

#### Scenario: Unpublished more than 10 minutes ago
- **WHEN** a preparer in an update's audience selects from `posted_updates` more than 10 minutes after its Unpublish
- **THEN** they do not get it, and an admin still does

#### Scenario: A draft is hidden
- **WHEN** a cleared preparer selects from `posted_updates` while a draft exists
- **THEN** they do not get the draft

#### Scenario: Another role's update is hidden
- **WHEN** a preparer selects from `posted_updates` while a posted update addressed only to Reviewers exists
- **THEN** they do not get it

#### Scenario: A client reads nothing
- **WHEN** a client selects from `posted_updates`
- **THEN** they get no rows

### Requirement: Posted-update changes reach open staff windows without publishing reads
`posted_updates` and `update_deletions` SHALL be in the realtime publication, among the tables a staff window watches, and SHALL NOT be among the tables a client window watches. A cleared staff window SHALL re-read its feed when it is told of a `posted_updates` or `update_deletions` change, and SHALL also re-read the admin table if the Post an update screen is open. An uncleared window SHALL re-read its feed whenever it re-checks its clearance. The admin table SHALL re-read when the screen opens, when the window regains focus or comes back online, and after each of the admin's own saves and actions.

#### Scenario: A post reaches a volunteer live
- **WHEN** a cleared volunteer's window is open, and an admin posts an update to All volunteers
- **THEN** the volunteer's badge shows the new update without reloading

#### Scenario: Unpublish reaches a volunteer live
- **WHEN** a cleared volunteer's window is open, and an admin unpublishes an update in their feed
- **THEN** the update leaves their panel without reloading

#### Scenario: An edit after Unpublish brings nothing back
- **WHEN** a cleared volunteer's panel is open, and an admin edits an update they unpublished a moment ago
- **THEN** the panel stays without it, and the badge stays out

#### Scenario: A window that missed the change catches up
- **WHEN** a cleared volunteer's window was offline while an update was unpublished, and its connection comes back
- **THEN** it re-reads its feed, and the update is not in it

#### Scenario: An uncleared window catches up on focus
- **WHEN** an uncleared volunteer's window is in the background, an update is posted, and the window regains focus
- **THEN** the badge shows the update

#### Scenario: Delete reaches a volunteer live
- **WHEN** a cleared volunteer has the Notifications panel open, and an admin deletes a posted update in it
- **THEN** the update leaves the panel and the badge without reloading, and the rest of the panel stays as it was

#### Scenario: Publish again reaches a volunteer live
- **WHEN** a cleared volunteer's window is open, and an admin publishes an unpublished update again
- **THEN** the volunteer's badge shows it as unread without reloading

#### Scenario: Delete reaches an uncleared window at its next check
- **WHEN** an uncleared volunteer's window shows an update, an admin deletes it, and the window regains focus
- **THEN** the update is gone from its panel and badge

### Requirement: The Post an update screen writes updates and shows a live preview
A ceiling admin, cleared or not, SHALL have a "Post an update" link in the sidebar and a screen titled "Post an update". Its New update form SHALL have:
- Type (IRS policy update or Office notice), Title and Message, with a note that web addresses starting with https:// become links;
- "Link to the IRS source (optional)", shown for IRS policy updates only;
- "Who sees it": All volunteers or Chosen roles, with a checkbox for each of the five roles when Chosen roles is picked;
- "Keep at the top until", a date that cannot be before today;
- "Ask volunteers to confirm they have read it";
- Save draft and Post update.

Where there is room, the form and the Preview SHALL be side by side; otherwise the Preview SHALL be under the form. The Posted updates table SHALL show every column and action without scrolling sideways, as short lines where it doesn't fit. A Preview SHALL show the update as volunteers will see it, updated as the admin types, with a line naming the audience and whether confirmation is asked. When an existing update is edited, the form SHALL be filled with it and SHALL offer Cancel. A posted update's form SHALL also offer "Ask everyone to read it again". A successful save SHALL clear the form and show a confirmation message. A failed save SHALL keep what was typed. When an edit is refused with `CONFLICT` because another admin saved the update first, the screen SHALL read the update again, keep what was typed, take the update's current revision and status for the next save, and say "Another admin changed this update" with their current title and message. Saving again SHALL replace their version with the typed one; Cancel SHALL leave theirs. When the update was unpublished as the edit began and is posted now, the screen SHALL also say that saving shows the changes to volunteers. When another admin deleted the update, the save SHALL be refused with a message that it is no longer in the table, and the typed text SHALL stay in the form. This SHALL hold for draft, posted and unpublished edits.

#### Scenario: Enter in the title
- **WHEN** an admin presses Enter in the Title box
- **THEN** the update is saved as a draft, and nothing is posted

#### Scenario: Post an update
- **WHEN** an admin fills in an IRS policy update to All volunteers that asks for confirmation, and presses Post update
- **THEN** it is posted, the form is cleared, a message says it was posted, and it appears at the top of the Posted updates table

#### Scenario: Another admin saved first
- **WHEN** two admins edit the same posted or unpublished update, the first saves, and then the second saves
- **THEN** the second save is refused, the second admin's text stays in the form beside the first admin's title and message, and saving again replaces the first admin's version

#### Scenario: The preview follows the form
- **WHEN** an admin types a title
- **THEN** the preview shows that title without a save

#### Scenario: A volunteer has no link
- **WHEN** a staff member without `admin` in `people.capabilities` looks at the sidebar
- **THEN** there is no Post an update link, and the screen is not available to them

#### Scenario: Published again during an edit
- **WHEN** an admin is editing an unpublished update, another admin publishes it again, and the first admin saves
- **THEN** the save is refused, the typed text stays, and the note says that the update is posted now and that saving shows the changes to volunteers

#### Scenario: Deleted during an edit
- **WHEN** an admin is editing an update, another admin deletes it, and the first admin saves
- **THEN** the save is refused, a message says the update is no longer in the table, and the typed text stays in the form

### Requirement: The Posted updates table shows every update with live counts
`vitally_posted_updates()` SHALL return to a ceiling admin every update in the workspace, newest first. Each update SHALL come with:
- its fields and status;
- its live audience size;
- how many of the current audience have read it and have confirmed it;
- each audience member's name, read time and confirmation time;
- how many people in all have read it and have confirmed it, in the audience now or not.

Reads by people no longer in the audience SHALL count only in those totals, which the table does not show. Any other caller SHALL be refused with `FORBIDDEN`.

The table SHALL show, for each update:
- title, type, posted date or "Draft", and audience;
- read count, as "read/audience size" with a bar;
- confirmed count with a bar, or "Not asked";
- its actions:
  - for posted updates: Edit, Unpublish and Delete;
  - for drafts: Edit, Post and Delete;
  - for unpublished updates: Edit, Publish again and Delete, with a status of "Unpublished". Editing one SHALL say that saving keeps it unpublished, SHALL offer "Save changes" and "Cancel", and SHALL NOT offer "Ask everyone to read it again".

At 390 px wide, each update's actions SHALL all be visible without scrolling sideways, and each SHALL be at least 44 px high.

Pressing a read or confirmed count SHALL open a list of the audience with each person's read and confirmed state.

#### Scenario: Counts follow the roster
- **WHEN** an update to All volunteers has 7 of 8 read, and a ninth volunteer is added to the roster
- **THEN** the table shows 7/9

#### Scenario: Who has confirmed
- **WHEN** an admin presses an update's confirmed count
- **THEN** a list shows every audience member's name, with read and confirmed dates or "Not yet"

#### Scenario: A non-admin
- **WHEN** a staff member without `admin` in `people.capabilities` calls `vitally_posted_updates`
- **THEN** it is refused with `FORBIDDEN`

#### Scenario: The actions of each status
- **WHEN** the table holds a posted update, an unpublished one and a draft
- **THEN** the posted one offers Edit, Unpublish and Delete, the unpublished one Edit, Publish again and Delete, and the draft Edit, Post and Delete

#### Scenario: A narrow window
- **WHEN** an admin opens the table at 390 px wide with an unpublished update in it
- **THEN** Edit, Publish again and Delete are all visible, and the page does not scroll sideways

### Requirement: Unpublish, Publish again and Delete need a confirmation
Nothing SHALL change until the admin confirms. Each confirmation SHALL name the update.

**Unpublish** SHALL say that volunteers will no longer see it, that some may already have read it, and that a mistake (such as a client's name) is fixed with Edit, before or after unpublishing, with "Unpublish" and "Keep it" buttons.

**Publish again** SHALL say who the update goes to, that it goes out as a new update with today's date and the admin's name, and that its reads and confirmations are cleared for good. When its keep-at-the-top date has passed, it SHALL say that the update won't be pinned. Its buttons SHALL be "Publish again" and "Not now". While that update is open in the edit form, the dialog SHALL instead ask the admin to save or cancel the edit first, and SHALL NOT offer "Publish again".

**Delete** on a draft SHALL say the draft will be deleted, with "Delete draft" and "Keep it" buttons. **Delete** on a posted or unpublished update SHALL:
- say how many people have read it and how many have confirmed it, counting everyone, in the audience now or not, and, when anybody has read it, that this count includes anyone who has left the roster and so can be higher than the table's;
- say that deleting removes the update and every read and confirmation for good;
- suggest unpublishing a posted update, or keeping an unpublished one unpublished, when PCDC should keep a record of it;
- have "Delete update" and "Keep it" buttons.

When the update changes while its Unpublish, Publish again or Delete confirmation is open, the dialog SHALL say so, SHALL NOT offer the action, and SHALL send nothing when it is pressed before the dialog says so. The table's Post SHALL send nothing in the same case: when the row has changed since it was drawn, it SHALL say that someone changed the update.

#### Scenario: Keep it
- **WHEN** an admin presses Unpublish and then Keep it
- **THEN** the update stays posted

#### Scenario: Confirm unpublish
- **WHEN** an admin presses Unpublish and then confirms
- **THEN** the update is unpublished, and a message says so

#### Scenario: Delete says what is lost
- **WHEN** 7 people have read a posted update and 6 have confirmed it, one of them no longer on the roster, and an admin presses Delete
- **THEN** the dialog says 7 people have read it and 6 have confirmed it, that this count includes anyone who has left the roster and can be higher than the table's, that this can't be undone, and that Unpublish keeps a record

#### Scenario: Confirm delete
- **WHEN** an admin presses Delete on a posted update and then "Delete update"
- **THEN** it is gone from the table, and a message says it was deleted

#### Scenario: Publish again with a past date
- **WHEN** an admin presses Publish again on an update whose keep-at-the-top date has passed
- **THEN** the dialog says it won't be pinned, and confirming publishes it unpinned

#### Scenario: Publish again while editing it
- **WHEN** an unpublished update is open in the edit form with unsaved changes, and the admin presses Publish again on it
- **THEN** the dialog asks them to save or cancel first, and nothing is published

#### Scenario: A draft posted and unpublished by another admin
- **WHEN** an admin's table still shows a draft that another admin has just posted and unpublished, and they press Post
- **THEN** nothing is sent, a message says someone changed the update, and it stays unpublished

#### Scenario: Another admin posts the draft first
- **WHEN** an admin has "Delete draft" open, and another admin posts that draft
- **THEN** the dialog says the update changed and offers no delete, and the update stays posted

### Requirement: Every staff sidebar has Notifications with an unread badge
Every staff window, cleared or not, SHALL have a "Notifications" entry with a bell in its sidebar. When the badge count is above 0, the entry SHALL show it, and its accessible name SHALL be "Notifications, N unread". It SHALL open the Notifications panel. Client windows SHALL NOT have it.

The panel SHALL:
- list the feed;
- show each item's poster name, type, title, message, the IRS link if any, and when it was posted;
- show "Edited" when edited, and a pinned marker while pinned;
- highlight items that are unread or waiting for confirmation;
- end with "Office admins relay IRS policy updates here. Replies are turned off.";
- show "No updates yet." when the feed is empty.

There SHALL be no reply, reaction or message control.

#### Scenario: The badge
- **WHEN** a volunteer has three unread updates
- **THEN** the sidebar shows Notifications with a badge of 3, named "Notifications, 3 unread"

#### Scenario: No replies
- **WHEN** a volunteer opens the panel
- **THEN** there is no way to reply

#### Scenario: Empty
- **WHEN** a volunteer with no updates opens the panel
- **THEN** it says "No updates yet."

#### Scenario: A client
- **WHEN** a client is signed in
- **THEN** there is no Notifications entry

### Requirement: Web addresses in an update's message are links
In the Notifications panel and in the preview, each `https://` address in an update's message SHALL be a link, for both types. The link SHALL show the whole address, open it in a new tab, and carry `rel="noopener noreferrer"`. An address SHALL end at a space or at the first character that cannot be in a web address. Closing punctuation, English or Chinese, SHALL stay outside the link, and so SHALL a closing bracket the address did not open. Everything else in the message SHALL be shown as the text that was typed, and no other kind of address SHALL become a link. A long address SHALL wrap rather than widen the page.

#### Scenario: An address in a sentence
- **WHEN** an office notice says "Sign up at https://example.org/shifts."
- **THEN** the panel shows a link reading "https://example.org/shifts", with the full stop after it as text

#### Scenario: Chinese text around an address
- **WHEN** a message says "请看https://example.org/a。谢谢"
- **THEN** the link is "https://example.org/a", and "。谢谢" is text

#### Scenario: Something that isn't https
- **WHEN** a message holds "javascript:alert(1)", "http://example.org" and "<b>now</b>"
- **THEN** none of them is a link or markup, and each shows as typed

### Requirement: Updates move between draft, posted and unpublished, and can be deleted
An update SHALL be a draft, posted or unpublished.
- **Draft:**
  - Save draft creates or edits a draft.
  - Post update creates a posted update, or posts a draft. Posting records who posted it and when.
  - A draft SHALL be visible only to ceiling admins.
- **Unpublish:** `vitally_update_action` type `UNPUBLISH` SHALL turn a posted update into an unpublished one, which leaves every feed. Unpublishing a draft or an unpublished update SHALL be refused with `INVALID_TRANSITION`. A ceiling admin MAY still edit an unpublished update, and it stays unpublished (see "An admin can edit an unpublished update, and it stays unpublished").
- **Post and Publish again:** type `POST` SHALL post a draft, and SHALL post an unpublished update again. A posted update SHALL be refused with `INVALID_TRANSITION`. An update posted again SHALL count as newly posted: its posted time SHALL be now and its poster the caller, every read and confirmation of it SHALL be removed, it SHALL no longer be marked edited, and it SHALL be unread for its whole audience. Its other fields SHALL NOT change.
- **Delete:** type `DELETE` SHALL permanently delete a draft, a posted update or an unpublished one, with every read and confirmation of it.
- **Revision and replay:** each write SHALL take the update's current revision and SHALL be refused with `CONFLICT` when it is stale. A write to an update that no longer exists SHALL be refused with `NOT_FOUND`. Each write SHALL store a receipt, so a repeated action id returns the first result without a second change, also after the update was deleted.

#### Scenario: Save a draft, then post it
- **WHEN** an admin saves a draft and then posts it from the table
- **THEN** it is posted, with the admin as poster and the time it was posted, and it appears in its audience's feeds

#### Scenario: Delete a draft
- **WHEN** an admin deletes a draft
- **THEN** it no longer exists

#### Scenario: Delete a posted or unpublished update
- **WHEN** an admin calls `DELETE` on a posted update that 3 people have read, and on an unpublished one
- **THEN** neither update nor any read or confirmation of them exists any more, and both are gone from every feed and from the admin table

#### Scenario: Unpublish
- **WHEN** an admin unpublishes a posted update
- **THEN** it is unpublished, it leaves every feed, and it stays in the admin table with its counts

#### Scenario: Publish an unpublished update again
- **WHEN** one admin posted, edited and unpublished an update that 6 people had confirmed, and another admin calls `POST` on it
- **THEN** it is posted with the second admin as poster and the current time, it has no reads or confirmations, it is not marked edited, and it is unread in every audience member's feed

#### Scenario: Published again after its keep-at-the-top date
- **WHEN** an unpublished update's keep-at-the-top date was yesterday, and an admin publishes it again
- **THEN** it is posted and not pinned, it comes before the older updates that are not pinned, and its keep-at-the-top date is unchanged

#### Scenario: A posted update is not posted twice
- **WHEN** an admin calls `POST` on a posted update
- **THEN** it is refused with `INVALID_TRANSITION`, and the update and its reads are unchanged

#### Scenario: A stale edit
- **WHEN** two admins open the same update, and the second saves after the first
- **THEN** the second save is refused with `CONFLICT`

#### Scenario: Two admins delete and publish again
- **WHEN** two admins see the same unpublished update, one deletes it, and then the other publishes it again
- **THEN** the second is refused with `NOT_FOUND`, and nothing is posted

#### Scenario: Two admins publish the same update again
- **WHEN** two admins publish the same unpublished update again from the same revision
- **THEN** the first posts it, and the second is refused with `CONFLICT`

#### Scenario: A non-admin deletes or publishes again
- **WHEN** a cleared staff member with only the Preparer role, who is not a site coordinator, calls `DELETE` or `POST` on an update
- **THEN** it is refused with `FORBIDDEN`, and nothing changes

#### Scenario: Delete and Publish again while the service is paused
- **WHEN** the workspace is paused, and an admin calls `DELETE` or `POST` on an unpublished update, or `DELETE` on a posted one
- **THEN** each is refused with `PAUSED`, and the updates, their reads and `update_deletions` are unchanged

#### Scenario: A replayed post
- **WHEN** an admin's post is sent twice with the same action id
- **THEN** one update is posted, and both calls return the same result

#### Scenario: A replayed delete
- **WHEN** an admin's delete of a posted update is sent twice with the same action id
- **THEN** both calls return the same result, with the status `deleted`

#### Scenario: A replayed publish again
- **WHEN** an admin publishes an update again, a volunteer reads it, and the same action id is sent once more
- **THEN** the first result is returned, and the volunteer's read is kept

### Requirement: A deleted update leaves a record without its text
Deleting a posted or unpublished update SHALL record, in the same transaction, the update's id, its audience, who deleted it and when, in `update_deletions`. The record SHALL NOT hold the title, message, link, reads or confirmations. Deleting a draft SHALL write no record. After any delete, no receipt SHALL hold the update's title, message or link.

`update_deletions` SHALL have row security on. No signed-in user SHALL write it directly. For 10 minutes after the delete (`vitally_policy.unpublished_read_window()`), a ceiling admin and staff in the deleted update's audience SHALL be able to read the record, cleared or not, so that realtime can tell their open windows. After that, no signed-in user SHALL read it. A client SHALL never read it. While the workspace's service is paused, no signed-in user SHALL read it.

The season export (capability `season-export`) SHALL hold neither updates nor these records.

#### Scenario: What remains
- **WHEN** an admin deletes a posted update
- **THEN** `update_deletions` has one row naming the update, the admin and the time, and neither that row nor any receipt contains the update's title or message

#### Scenario: A deleted draft
- **WHEN** an admin deletes a draft
- **THEN** `update_deletions` has no row for it

#### Scenario: Who reads the record
- **WHEN** an update addressed only to Reviewers was deleted a moment ago
- **THEN** a reviewer and an admin can read its record, and a preparer, a client and another workspace's admin cannot

#### Scenario: After 10 minutes
- **WHEN** an update was deleted more than 10 minutes ago
- **THEN** no signed-in user reads its record, and the record still exists

#### Scenario: While the service is paused
- **WHEN** an update was deleted a moment ago and the workspace is then paused
- **THEN** an admin's and an audience member's read of `update_deletions` is refused with `PAUSED`, like their reads of the other tables

#### Scenario: No direct writes
- **WHEN** a signed-in admin tries to insert, change or delete a row in `update_deletions` directly
- **THEN** it is refused

#### Scenario: The season export
- **WHEN** a site coordinator exports a season in which updates were posted and deleted
- **THEN** the export holds the same files as before, with no updates in them
