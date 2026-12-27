# Brainstorm: republish and delete updates

Date: 2026-12-27. Hailey's request settled what the change does. The questions left were how, and Hailey asked for them to be settled in the proposal. This log records both. Items marked **(decided here)** are for Hailey's review.

## Request

- Posted updates: Edit, Unpublish, Delete.
- Unpublished updates: Edit, Publish again, Delete. Edit keeps the update unpublished. Publish again sends it out.
- Drafts work as today.
- Publish again counts as newly posted: new posted time and poster, reads and confirmations cleared, unread for the whole audience.
- Delete is permanent and removes the reads and confirmations. It asks first, says how many people read and confirmed the update, and suggests Unpublish for anything PCDC should keep a record of.
- This replaces "only drafts are deleted" and "an unpublished update shall not be posted again" (049, design D7 of `add-posted-updates`).
- Out of scope: #211 (the feed shows only the current season's updates).

## What the code does today

- `vitally_update_action` takes `POST` (drafts), `UNPUBLISH` (posted) and `DELETE` (drafts). It checks the workspace admin, reserves a receipt, locks the row, then checks the revision.
- Realtime publishes INSERT and UPDATE only. A deleted row is never announced, because it can't be checked against row security any more. **So a plain delete would leave the update on every open volunteer window until that window's next read.**
- `vitally_mark_updates` inserts reads without locking the update. Only drafts could be deleted, and drafts have no readers, so a read never met a delete. Now it can: the insert would wait on the delete and then fail with a foreign key error.
- `vitally_posted_updates` counts reads by the current audience only. A volunteer who read an update and has since left the roster is not counted.
- The season export holds cases, answers, messages, follow-ups, calls and help requests. It holds no updates.

## Q1. Who may do it?

The same check as posting: `is_workspace_admin` in `vitally_update_action`, cleared or not. Both actions go through that RPC, so there is no second rule to keep in step.

## Q2. How does an open window hear of a delete?

1. **A small published record of each delete (chosen).** The update row is really deleted. The same transaction inserts a row in a new table, `update_deletions`, holding no text. Staff windows watch it, and an insert is a "something changed" hint like any other. The record also says who deleted what, and when.
2. **Keep the row, blank its text, mark it deleted** (as shifts do with `removed_at`). No new published table. But "permanent" would mean a leftover row, the checks on title and message would have to be loosened, and every query, now and later, would have to leave the blank rows out.
3. **Publish DELETE events.** This changes the publication for every table. Row security doesn't apply to deletes, so ids would reach windows that may not see them.
4. **Unpublish, then delete in the same transaction.** Realtime checks row security after the commit. The row is gone by then, so nothing is sent.

## Q3. What stays after a delete?

- The `update_deletions` row: workspace, update id, audience, who, when. No title, message or link.
- The receipts of earlier saves and actions: ids, revision, status, and a one-way digest of the request. No text.
- Nothing for a deleted draft beyond its receipt, as today. **(decided here)**

## Q4. Two admins, repeated presses

The existing order covers it: receipt first, then row lock, then revision. A replayed delete finds its receipt before it looks for the row, so it returns `deleted` again. A second admin's action on a deleted update gets `NOT_FOUND`, and on a changed one `CONFLICT`.

Two gaps in the screen, both new with this change:
- **A confirmation open while another admin changes the update.** Example: "Delete the draft?" is open, another admin posts the draft, and the dialog would quietly become "Delete this update?". The dialog now remembers the revision it opened with. If the update has moved, it says so and offers no confirm button. **(decided here)**
- **An edit conflict that would go live.** An admin edits an unpublished update while another publishes it again. After the conflict, saving again would change a posted update. The conflict note now says so. **(decided here)**

## Q5. A "keep at the top until" date that has passed

The update is published and not pinned. It comes first among the updates that aren't pinned, because its posted time is new. The stored date is left alone. The confirmation says the date has passed and how to pin it. A date still to come pins it, as for any update. **(decided here)**

## Q6. Does Publish again ask first?

Hailey's request doesn't say. **(decided here)** Yes, with one confirmation, because it clears the reads and confirmations for good and reaches every volunteer in the audience at once. If the update is open in the edit form, the dialog asks the admin to save or cancel first. Otherwise Publish again would send the saved text, for example with a client's name the admin has just typed over but not saved.

## Q7. "Edited" after Publish again

It is cleared. The mark means "changed since it was posted", and the update has just been posted. **(decided here)**

## Q8. Which counts does Delete show?

Everyone who read or confirmed it, including people no longer in the audience, because Delete removes their records too. The table keeps counting the current audience. After a season change the two can differ. Two totals are added to `vitally_posted_updates`. **(decided here)**

## Q9. The season export

It has never included updates, and that doesn't change. A deleted update, and the record of its delete, are not in it either. This is one more reason for Delete to point to Unpublish.

## Q10. Narrow screens

Measured with the current styles and longer example rows. At 390 px and at 320 px the three buttons fit on one line at 44 px high. At 1440 px the table needed 1079 px of 1068, so it would have scrolled sideways. Slightly narrower button padding in the wide table brings it to 1049 px, and the layout keeps its current breakpoint.

## Promotion criteria

1. **Scope:** Delete for posted and unpublished updates, and Publish again for unpublished ones. No season filter (#211), no export change.
2. **Choices:** Q1 to Q10. Those marked "decided here" go to Hailey with this proposal.
3. **Dependencies:** none outside this repository. The migration number depends on which open change merges first.
4. **Acceptance:** the scenarios in the delta specs, a full CI run, and the screenshots at 390 px.
5. **Converged:** Hailey gave the decisions and asked for the proposal.
