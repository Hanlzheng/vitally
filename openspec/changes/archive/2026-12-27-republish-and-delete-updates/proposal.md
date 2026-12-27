## Why

An admin who posts an update by mistake can only unpublish it. The row then stays in the table for good, and an update that should go out again, such as a yearly reminder, has to be typed from scratch. Hailey decided on 2026-12-27 that admins can delete posted and unpublished updates and publish an unpublished one again. This replaces two rules from `add-posted-updates`: "only drafts are deleted" and "an unpublished update shall not be posted again".

## What Changes

**Posted updates**
- From: Edit, Unpublish
- To: Edit, Unpublish, Delete

**Unpublished updates**
- From: Edit
- To: Edit (it stays unpublished), Publish again, Delete

**Publish again**
- The update counts as newly posted: new posted time and poster, no reads or confirmations, no "Edited" mark, unread for its whole audience.
- It asks first, because it clears the reads for good and reaches everyone at once.
- If its "keep at the top until" date has passed, it is published without being pinned, and the confirmation says so.
- While the update is open in the edit form, the admin saves or cancels first, so unsaved text is never left behind.

**Delete**
- It is permanent and removes the update with its reads and confirmations.
- It asks first, says how many people read and confirmed the update, and suggests Unpublish for anything PCDC should keep a record of.
- Open windows of cleared volunteers drop the update at once, with their Notifications panel open or closed. A window still on Finish your setup drops it at its next check, as with Unpublish.
- A record stays of which update was deleted, by whom and when, with no title, message or link.

**Unchanged**
- Drafts.
- Who may act: the workspace admins who can post today, checked in the database.
- The revision check, and the stored result for a repeated press.
- The season export: it has never included updates.
- Which season's updates the feed shows (#211).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `posted-updates`: which updates can be deleted or published again, what remains after a delete, how open windows hear of it, the table's actions and the confirmations
- `volunteer-roster`: one line on what the 10-minute read window covers
- `volunteer-clearance`: the record of a deleted update is not gated by clearance, like the updates themselves, and the new confirmations are among the dialogs that keep their buttons

## Impact

- **Database:** one migration, numbered when the PR opens (074 today; the #162 changes also plan 074 to 076). It adds the table `update_deletions` to Realtime and re-creates `vitally_update_action`, `vitally_mark_updates` and `vitally_posted_updates` with the same signatures. It changes no existing row.
- **Browser:** `src/update-views.mjs`, `views.mjs`, `controller.mjs`, `app.mjs`, `supabase-store.mjs`, `styles.css`. Staff screens only, in English.
- **Tests and docs:** the posted-updates database, unit and browser tests; `docs/developer/database.md` and `frontend.md`.
- **Release:** the migration must be on the hosted database before the site is deployed. A window that watches a table the database doesn't publish loses all of its live updates.
