## Context

Workspace admins post updates, and every staff member reads the ones addressed to them (migration 049, spec `posted-updates`). Today only drafts can be deleted, and an unpublished update can only be edited. [brainstorm.md](brainstorm.md) records Hailey's decisions and the options compared.

Three facts shape the design:
- Realtime publishes INSERT and UPDATE only, and checks row security when it sends a change. A deleted row is never announced.
- `vitally_mark_updates` doesn't lock the update it records a read for.
- If a window subscribes to a table that isn't published, Realtime drops that window's whole subscription without an error.

## Goals / Non-Goals

**Goals:**
- Delete for posted and unpublished updates, and Publish again for unpublished ones, under the existing admin check, revision check and receipts.
- Open windows of cleared staff drop a deleted update without a reload.
- After a delete, no copy of the update's text remains in ViTally's tables.

**Non-Goals:**
- #211 (updates by season) and any change to the season export.
- A screen that lists deleted updates, or an undo.
- Any change to drafts, or to how an unpublished update is edited.

## Decisions

### D1: The two actions extend `vitally_update_action`

| Type | Draft | Posted | Unpublished |
|---|---|---|---|
| `POST` | posted (as today) | `INVALID_TRANSITION` | **posted again** |
| `UNPUBLISH` | `INVALID_TRANSITION` | unpublished (as today) | `INVALID_TRANSITION` |
| `DELETE` | deleted (as today) | **deleted** | **deleted** |

- **Why:** the admin check, receipt, row lock and revision check are already there and apply unchanged. Every change of status raises the revision, so a `POST` meant for a draft can't land on an unpublished update.
- **Considered:** a separate `REPUBLISH` type. It would do the same thing under a second name.
- `vitally_save_update` doesn't change. `post` in a save of an unpublished update still does nothing, so Edit can't publish.

### D2: Publish again makes it newly posted

In one transaction, `POST` on an unpublished update:
- sets `posted_at` to now and `posted_by_person_id` to the caller;
- clears `unpublished_at` and `edited_at`;
- raises the revision;
- deletes every `update_reads` row of the update.

`keep_top_until` is left as it is. The feed already works out pinning from today's date in New York, so a past date means "not pinned" with no extra rule. Clearing the date was considered and rejected: the action would change a field the admin wasn't shown.

### D3: Delete removes the row and leaves a record without text

`DELETE` on a posted or unpublished update inserts one row in a new table, then deletes the update. The existing foreign key removes its reads and confirmations.

`public.update_deletions`:

| Column | Why |
|---|---|
| `update_id` (primary key) | which update |
| `workspace_id` | whose; removed with the workspace |
| `audience`, `audience_roles` | who may hear of it (D4) |
| `deleted_by_person_id`, `deleted_at` | who and when |

- Receipts carry no time and are not readable by browsers, so this is the record of who deleted what. It holds no title, message, link or counts.
- The other traces are the receipts of earlier saves and actions: ids, revision, status, and a one-way digest of each request. No receipt stores the text.
- Deleting a draft writes no record, as today: nobody but admins has seen it.
- Rows are kept. No screen reads them.
- **Considered:** blanking the row and marking it deleted; publishing DELETE events; unpublishing and deleting in one transaction. [brainstorm.md](brainstorm.md) Q2 says why each was rejected.

### D4: Open windows hear of a delete through that record

- `update_deletions` joins the Realtime publication and the staff list of watched tables. It is never on the client list.
- One SELECT policy: for `vitally_policy.unpublished_read_window()` (10 minutes) after `deleted_at`, the row is readable by workspace admins and by the update's audience. Realtime needs that to send it. After that no browser reads it. The table also gets the pause gate (`paused_gate`), like every table staff can read, so nothing in it can be read while the workspace is paused. The three functions keep their pause check, which sits in the membership helper 072 re-created, so Delete and Publish again answer `PAUSED`.
- The controller treats the change exactly like a `posted_updates` change: it re-reads the feed, and the admin's table when it is on screen.
- An uncleared window has no live channel. It drops the update with its next clearance check, as with Unpublish.
- A window that was offline re-reads its feed when it reconnects, as today.

### D5: A read never fails because of a delete

A volunteer may press "I've read this", or open the panel, while the update is being deleted. Without a lock the insert would fail with a foreign key error. `vitally_mark_updates` now takes `FOR KEY SHARE` on the updates it marks, in id order. It waits for a delete in progress, then skips the row, so the answer is "0 marked". The feed is read again and the item is gone. When the pressed button disappears, the panel keeps the keyboard focus, as it already does for any control that goes.

### D6: Two admins and repeated presses

| Situation | Result |
|---|---|
| The same delete or publish sent twice | The first result again. The receipt is found before the row is looked for |
| Two admins act on the same revision | The first wins. The second gets `CONFLICT`, or `NOT_FOUND` after a delete |
| A saved edit, then a delete from an older table | `CONFLICT`, and the table is read again |
| Editing an update another admin deletes | The save is refused with "This update is no longer in the table.", and the typed text stays in the form |

Two additions on the screen:
- **The confirmations for Delete and Publish again remember the revision they opened with.** If the update changes while one is open, it says so and offers only Close. Otherwise "Delete the draft?" could turn into deleting a posted update under the admin's cursor.
- **The conflict note says when saving would go live.** If the update was unpublished when the edit began and has been published again since, the note adds that saving shows the changes to volunteers.

### D7: What the confirmations say

**Publish again** ("Publish this update again?"):
- "It goes to <audience> as a new update, with today's date and your name. Its reads and confirmations are cleared, which can't be undone."
- When the date has passed: "Its “keep at the top until” date (<Mon D>) has passed, so it won't be pinned. To pin it, choose Not now and change the date with Edit."
- Buttons: "Publish again" and "Not now".
- When the update is open in the form: "You're editing this update. Save your changes or press Cancel in the form, then publish it again.", with Close only.

**Delete** ("Delete this update?"), for posted and unpublished updates:
- The counts: "<N> people have read it and <M> have confirmed it. This includes people who have left the roster, so it can be higher than the table's count." The second sentence is left out when nobody has read it.
- "Deleting removes it for good, with every read and confirmation. This can't be undone."
- Posted: "If PCDC should keep a record of it, use Unpublish instead: volunteers no longer see it, and it stays in your table."
- Unpublished: "If PCDC should keep a record of it, keep it unpublished: volunteers don't see it, and it stays in your table."
- Buttons: "Delete update" and "Keep it".

The counts are of everyone who read or confirmed it, because Delete removes all of those records. The table counts only the current audience, so the numbers can differ after people leave the roster. `vitally_posted_updates` gains `readTotal` and `confirmedTotal`. Opening Delete reads the table again, so the counts are current.

### D8: The table keeps its layout

Measured on the current styles with long example rows:

| Window | Space | Needed with the new buttons |
|---|---|---|
| 390 px | 326 px | 231 px: one line, 44 px high |
| 320 px | 256 px | 231 px: one line |
| 1440 px | 1068 px | 1079 px, so it would scroll sideways |

In the wide table the action buttons get 5 px of side padding instead of 10. The table then needs 1049 px, under the 1060 px where the wide layout starts. In the short-line layout the buttons may wrap, which only matters below 320 px or with larger text.

### D9: The season export doesn't change

It holds no updates today. This change adds neither updates nor delete records to it. The spec now says so.

## Risks / Trade-offs

- **[Risk] The site is deployed before the migration, and staff windows lose all live updates.** → The migration goes to the hosted database first. The database suite checks that the published tables and the watched tables are the same list.
- **[Risk] Another change takes the migration number.** → The number is taken from `main` when the PR opens and checked again before merge.
- **[Trade-off] For 10 minutes, a volunteer in the audience could read a delete record directly.** → It holds ids, the audience and a time. No text.
- **[Trade-off] A volunteer whose window was asleep could confirm an update that was unpublished, edited and published again meanwhile, without seeing the new text.** → The window reads the feed again on focus, so the gap is one read. "Ask everyone to read it again" has the same gap today.
- **[Trade-off] Windows already open when the site is deployed don't watch the new table until they are reloaded.** → They drop a deleted update at the next focus or reconnect.
- **[Trade-off] A deleted update's text may remain in database backups until they expire.** → As for any deleted row.

## Migration Plan

1. Merge `main`, take the next free number, and run full CI on the final commit.
2. After approval, on merge day: apply the migration to the hosted database, then merge and deploy the site. Hailey does both. Between the two, the site as it is on `main` runs on the new database, so the migration only adds: no signature, returned key or table changes in a way that site relies on.
3. The old site works with the new migration: it offers neither action, and the three functions keep their signatures.
4. **Rollback:** deploy the previous site. The table, the publication entry and the functions can stay.

The migration changes no existing row, so it needs no rehearsal on a stack with data.

## Open Questions

None block the work. The choices marked "decided here" in [brainstorm.md](brainstorm.md) are open to Hailey's correction in this review.
