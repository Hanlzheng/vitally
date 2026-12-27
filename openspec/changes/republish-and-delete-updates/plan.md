# Republish and delete updates: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Workspace admins can delete a posted or unpublished update, and publish an unpublished one again.

**Architecture:** One migration extends `vitally_update_action` and adds `update_deletions`, a small table without text that Realtime publishes so open windows hear of a delete. The controller treats a change on it like a `posted_updates` change. The screen gets new row actions and two confirmations.

**Tech Stack:** Postgres (plpgsql) on Supabase, plain ES modules, `node:test`, Playwright.

**Spec:** [design.md](design.md), [specs/posted-updates/spec.md](specs/posted-updates/spec.md), [specs/volunteer-roster/spec.md](specs/volunteer-roster/spec.md)

## Global Constraints

- **Never start Docker or the local Supabase stack.** No `supabase start`, `db:migrate:test`, `test:database` or `test:browser` locally. Database tests run with `gh workflow run database-quick.yml --ref republish-and-delete-updates -f files="…"`, and the full suites in `ci.yml`.
- Give every command a timeout. Never run a server in the foreground. Poll CI with a fixed limit (30 minutes for a quick run, 90 for full CI). If something needs an approval, report BLOCKED.
- Never merge, deploy, or touch the hosted database.
- The migration is `074_republish_and_delete_updates.sql` unless `main` has taken 074. Never edit migrations 001 to 073.
- The migration must work with the site as it is on `main`: it goes to the hosted database before the merge. It only adds; the current site's calls and the keys it reads stay as they are.
- Signatures don't change: `vitally_update_action(uuid,uuid,bigint,text)`, `vitally_mark_updates(uuid[],boolean)`, `vitally_posted_updates()`. There is no new RPC.
- The code in `vitally_save_update` and `vitally_my_updates` is not touched.
- Staff screens are English only. Fictional data only.
- Every value from the database is escaped with `esc` before it goes into HTML.
- Database tests assert only on their own workspace. A test that waits on a lock ties the waiter to its own blocker with `pg_blocking_pids`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **A dialog that changes meaning under the cursor:** "Delete draft" is open and another admin posts the draft. No delete may be offered (Task 3).
2. **Publish again with unsaved edits in the form:** nothing is published (Task 3).
3. **A volunteer confirms an update as it is deleted:** no error (Task 1).
4. **A keep-at-the-top date shown a day early:** a plain date read as UTC midnight is the day before in New York (Task 3).
5. **A lost answer after a publish that landed:** the retry must not clear reads made since (Task 1).

---

### Task 1: The migration and the watched-table list

**Files:**
- Create: `supabase/migrations/074_republish_and_delete_updates.sql`
- Modify: `src/supabase-store.mjs` (`STAFF_TABLES`)
- Test: `tests/database-posted-updates.mjs`, `tests/database-pause-service.mjs`, `tests/database-catalog.mjs`, `tests/database-staff-identity.mjs`, `tests/database-clearance.mjs`, `tests/store.test.mjs`

**Interfaces:**
- Produces: `vitally_update_action` accepts `POST` on unpublished and `DELETE` on any status, and answers `{actionId, updateId, revision, status}` as before. Each entry of `vitally_posted_updates()` gains integers `readTotal` and `confirmedTotal`. The table `public.update_deletions` is published and in `SUBSCRIBED_TABLES.staff`, right after `posted_updates`.

- [ ] **Step 1: Write the failing database tests** in `tests/database-posted-updates.mjs`

Copy `holdAs` and `seenWaiting` from `tests/database-work-roster-lock.mjs`. Add this helper:

```js
const deletionOf = (f, id) => one(f, "select * from public.update_deletions where update_id=$1", [id]);
const deletionIds = async (client, ids) => {
  const { data, error } = await client.from("update_deletions").select("update_id").in("update_id", ids);
  assert.equal(error, null, "update_deletions read");
  return data.map((row) => row.update_id).sort();
};
```

In "lifecycle: DELETE removes a draft; refused transitions give INVALID_TRANSITION", keep the draft part and add `assert.equal(await deletionOf(f, removed.updateId), undefined)`. Keep the refusals of `POST` on posted, and of `UNPUBLISH` on unpublished and on a draft. Remove the three refusals that are now allowed: `DELETE` on posted, and `DELETE` and `POST` on unpublished. In "unpublished: an admin edits it …", replace the last `DELETE` refusal with a successful delete.

Add these tests:

| Test name | Assertions |
|---|---|
| `delete: a posted update goes with its reads and leaves a record without text` | Post with a unique title and message and `askConfirm`; `mark(f.preparer, [id], true)`; `DELETE` at revision 1 answers `{actionId, updateId, revision: 2, status: "deleted"}`. `rowOf` is undefined, `readsOf` is `[]`, the id is not in `feedIds(f.preparer)`, and `listed(admin, id)` is undefined. `deletionOf` has this workspace, `audience: "everyone"`, `audience_roles: []`, `deleted_by_person_id: f.siteCoordinatorId` and a `deleted_at`. Its columns are exactly `audience, audience_roles, deleted_at, deleted_by_person_id, update_id, workspace_id`. No `action_receipts` row of this workspace has the title or the message in `to_jsonb(r)::text` |
| `delete: an unpublished update` | Post, unpublish, `DELETE` at revision 2: the row is gone and the record is there |
| `publish again: counts as newly posted` | The Site Coordinator posts with `askConfirm` and `keepTopUntil` yesterday, the Preparer confirms, then an edit, then `UNPUBLISH`. Set `posted_at` back one day with `f.sql`. A second admin (`f.staff({ …, siteCoordinator: true })`, as in "write: a site coordinator with no roles can post") sends `POST` at revision 3: `{revision: 4, status: "posted"}`. The row's `posted_by_person_id` is the second admin, `posted` is later than before, and `unpublished_at` and `edited_at` are null. Title, message, audience, `keep_top_until` and `created_by_person_id` are unchanged. `readsOf` is `[]`. The Preparer's item has `readAt` and `confirmedAt` null, `edited` false, `pinned` false, the second admin's name, and comes before an unpinned update posted earlier in the test |
| `publish again: a date still to come pins it` | `keepTopUntil` tomorrow: the item is `pinned` after `POST` |
| `two admins: the second delete or publish is refused` | Same revision twice: `POST` then `POST` gives `CONFLICT`; `DELETE` then `POST`, `DELETE` and a `SAVE` give `NOT_FOUND`; each through `refusedWith` |
| `receipts: a replayed delete and a replayed publish again return the first result` | The delete twice with one action id: deep-equal answers and one `update_deletions` row. Publish again, then `mark(f.preparer, …)`, then the same action id: the same answer, and the Preparer's read is still there |
| `write: a preparer and a client can't delete or publish again` | `refusedWith(… FORBIDDEN)` for `DELETE` and `POST`, on a posted and an unpublished update; rows unchanged |
| `rls: who reads a delete record` | A Reviewers-only update deleted now: `deletionIds` returns it for `f.reviewer` and `admin`, and `[]` for `f.preparer`, `f.applicantA` and `f.foreignStaff`. After `deleted_at` is moved back past `unpublished_read_window()`: `[]` for everyone, and `deletionOf` still finds it. `insert`, `update` and `delete` by `admin` through the client all return an error |
| `posted list: the totals count people who left the roster` | The Preparer confirms and a newcomer reads; `removeEntry` for the newcomer: `readCount` 1, `readTotal` 2, `confirmedCount` 1, `confirmedTotal` 1. Add `confirmedTotal` and `readTotal` to the expected key list |
| `race: a read that meets a delete is ignored` | `holdAs(f.siteCoordinatorUserId, …)` runs `select public.vitally_update_action($1,$2,$3,$4) as answer` with `DELETE` and stays open. Start `f.preparer.rpc("vitally_mark_updates", …)` with `p_confirm: true`, assert `seenWaiting(f, "vitally_mark_updates", held.pid)`, then commit. The call returns `{ marked: 0 }` and no error |

- [ ] **Step 2: Cover the pause, and update the lists in the other tests**

- `tests/database-pause-service.mjs`: in "pause service: the gate and the read policies", before the pause, an admin posts two updates to everyone and deletes a third, and unpublishes the second. While paused, test `paused: deleting and publishing an update again are refused`: `DELETE` on the posted one, and `DELETE` and `POST` on the unpublished one, each answer `PAUSED`; the rows, their reads and the workspace's `update_deletions` rows are unchanged. And `paused: the record of a deleted update can't be read`: a select on `update_deletions` by the site coordinator and by the preparer answers `PAUSED`, and after the unpause both read the row. The completeness test finds the table by itself; don't add it to `UNGATED_TABLES`.
- `tests/store.test.mjs`: `"update_deletions"` after `"posted_updates"` in the staff list, and a test like "posted_updates is watched for staff and never for applicants".
- `tests/database-catalog.mjs`: `"update_deletions"` in `PAUSED_GATE_TABLES`, and `["update_deletions", "recent_update_deletions"]` in `POLICIES`.
- `tests/database-staff-identity.mjs`: leave `update_deletions` out of `STAFF_READ_TABLES` too, for the same reason as `posted_updates`.
- `tests/database-clearance.mjs`: in "every case-data policy is gated …", assert that `recent_update_deletions` doesn't call `cleared_workspace_id`.

- [ ] **Step 3: See the unit test fail**

Run: `node --test tests/store.test.mjs`
Expected: FAIL, the staff list lacks `update_deletions`.

- [ ] **Step 4: Write the migration**

Start with a header comment like 049's: the change name, what it adds, and that no existing row changes. Then:

```sql
create table public.update_deletions (
 update_id uuid primary key,
 workspace_id uuid not null references public.workspaces(id) on delete cascade,
 audience text not null check (audience in ('everyone','roles')),
 audience_roles text[] not null,
 deleted_by_person_id uuid not null,
 deleted_at timestamptz not null default now()
);
create index update_deletions_workspace on public.update_deletions(workspace_id);
alter table public.update_deletions enable row level security;
revoke all on public.update_deletions from public,anon,authenticated,service_role;
grant select on public.update_deletions to authenticated;

create policy recent_update_deletions on public.update_deletions for select to authenticated
 using (deleted_at>now()-vitally_policy.unpublished_read_window()
  and (vitally_policy.is_workspace_admin(workspace_id)
   or vitally_policy.in_update_audience(workspace_id,audience,audience_roles)));
create policy paused_gate on public.update_deletions as restrictive for select to authenticated
 using (vitally_policy.workspace_open(workspace_id));
```

Add the table to `supabase_realtime` with 049's guarded `do` block.

Re-create the three functions with `create or replace`, copied from 049 (their newest definition), with each changed line marked `-- 074`. Repeat each function's `revoke` and `grant`. The changes:

**`vitally_update_action`:** the branches become

```sql
 if p_type='POST' and v_row.status in ('draft','unpublished') then
  v_status='posted';
  update public.posted_updates set status=v_status,posted_at=now(),posted_by_person_id=v_person.id,
    unpublished_at=null,edited_at=null,revision=v_revision
   where id=v_row.id;
  delete from public.update_reads where workspace_id=v_member.workspace_id and update_id=v_row.id;
 elsif p_type='UNPUBLISH' and v_row.status='posted' then
  -- unchanged
 elsif p_type='DELETE' then
  v_status='deleted';
  if v_row.status<>'draft' then
   insert into public.update_deletions(update_id,workspace_id,audience,audience_roles,deleted_by_person_id)
    values(v_row.id,v_row.workspace_id,v_row.audience,v_row.audience_roles,v_person.id);
  end if;
  delete from public.posted_updates where id=v_row.id;
 else
```

**`vitally_mark_updates`:** the `select` inside the insert ends with `order by u.id for key share of u`, before `on conflict`. A comment says why: a delete in progress is waited for, and then the row is skipped.

**`vitally_posted_updates`:** one more lateral join, counting every `update_reads` row of the update, gives `'readTotal'` (`count(*)`) and `'confirmedTotal'` (`count(confirmed_at)`), both `::integer`.

- [ ] **Step 5: Add `"update_deletions"` to `STAFF_TABLES`** after `"posted_updates"`, and update the comment above `WATCHED_EVENTS`: a deleted update is announced by its `update_deletions` row.

- [ ] **Step 6: Run the tests**

Run: `node --test tests/store.test.mjs`. Expected: PASS.
Commit and push, then run:
`gh workflow run database-quick.yml --ref republish-and-delete-updates -f files="tests/database-posted-updates.mjs tests/database-catalog.mjs tests/database-staff-identity.mjs tests/database-clearance.mjs tests/database-store.mjs tests/database-pause-service.mjs"`
Expected: every file passes. If one fails, read the recorded error before you run it again.

- [ ] **Step 7: Commit** `Updates can be deleted and published again in the database`

---

### Task 2: The controller

**Files:**
- Modify: `src/controller.mjs` (`handleChange`, `takeUpdateConflict`)
- Test: `tests/controller.test.mjs`

**Interfaces:**
- Consumes: changes with `table: "update_deletions"`.
- Produces: `state.updateEditing.conflict` is `{title, message}`, plus `nowPosted: true` when the edit began on an unpublished update that is posted now. `updateAction(id, "POST")` and `updateAction(id, "DELETE")` already work for every status and are not changed.

- [ ] **Step 1: Write the failing tests**, beside the other "posted updates:" tests

```js
test("posted updates: a deleted update leaves the open panel and the badge, and the table only on its screen", async () => {
  const { store, controller } = await onUpdatesScreen({ feed: [feedItem("f-1"), feedItem("f-2")] });
  controller.openDialog("notifications");
  await controller.openNotifications();
  const listReads = callCount(store, "listPostedUpdates");
  store.feed = store.feed.filter((item) => item.id !== "f-1");
  await store.handlers.onChange({ table: "update_deletions" });
  let state = controller.getState();
  assert.deepEqual(state.updates.map((item) => item.id), ["f-2"]);
  assert.equal(state.dialog, "notifications", "the panel stays open");
  assert.equal(state.notificationsOpen, true);
  assert.equal(state.error, null);
  assert.equal(callCount(store, "listPostedUpdates"), listReads + 1);
  controller.closeDialog();
  controller.navigate("staff");
  await store.handlers.onChange({ table: "update_deletions" });
  assert.equal(callCount(store, "listPostedUpdates"), listReads + 1);
  controller.stop();
});
```

Also add:
- `posted updates: confirming an update that was just deleted drops it without an error`: the feed no longer holds `f-1` when `confirmUpdate("f-1")` runs. The panel stays open, `updates` lacks it, and `error` is null.
- `posted updates: Publish again sends POST with the row's revision, and a lost answer is resent unchanged`: a row `unpublished` at revision 4. The request is `{type: "POST", expectedRevision: 4}`. After `OFFLINE`, the second press sends the same request object.
- `posted updates: a CONFLICT on an edit of an update published again meanwhile says it is posted now`: edit an `unpublished` row at revision 3; the row becomes `posted` at revision 4; the save fails with `CONFLICT`. `updateEditing` is `{id, revision: 4, status: "posted", conflict: {title, message, nowPosted: true}}` and the typed text stays. A second `CONFLICT` at revision 5, still `posted`, keeps `nowPosted: true`.

- [ ] **Step 2: Run them**

Run: `node --test --test-name-pattern="posted updates" tests/controller.test.mjs`
Expected: the first test and the CONFLICT test FAIL. The other two may already pass: they pin behaviour the new buttons rely on.

- [ ] **Step 3: Implement**

- `touchesUpdates` is also true for `change.table === "update_deletions"`.
- `takeUpdateConflict` adds `nowPosted: true` when the row is `posted` and either `updateEditing.status` is `"unpublished"` or `updateEditing.conflict?.nowPosted` is true. Otherwise the key is absent, so the existing `deepEqual` tests still hold.

- [ ] **Step 4: Run `node --test tests/controller.test.mjs`.** Expected: PASS.

- [ ] **Step 5: Commit** `Open windows drop a deleted update`

---

### Task 3: The table, the confirmations and the wiring

**Files:**
- Modify: `src/update-views.mjs`, `src/views.mjs` (the update dialogs and the `"OFFICE · ADMIN"` overline list), `src/app.mjs` (the posted-update cases), `src/styles.css` (`.update-row-actions`)
- Test: `tests/update-views.test.mjs`, `tests/confirm-dialogs.states.mjs`, `tests/fixtures/confirm-dialogs.json`

**Interfaces:**
- Consumes: `readTotal`, `confirmedTotal` (Task 1); `conflict.nowPosted` (Task 2).
- Produces, from `update-views.mjs`:
  - `publishAgainConfirm(update, { busy = false, editing = false } = {}) -> string`
  - `deleteUpdateConfirm(update, { busy = false } = {}) -> string` (posted and unpublished; `deleteDraftConfirm` stays for drafts)
  - `updateChangedBody() -> string`
  - `actionToast(type, receipt, from = null) -> string | null`, where `from` is the row's status before the action
  - `UPDATE_TOASTS` gains `postedAgain: "Update published again."` and `removed: "Update deleted."`
- Dialog names: `"publish-update"` (new) and `"delete-update"`. Both open with `{ updateId, revision }`.
- Actions: `open-publish-update` and `confirm-publish-update` (new); `open-delete-update` and `confirm-delete-update` (existing).

**Exact copy** (typographic quotes as shown; titles through `quoted`):

| Where | Text |
|---|---|
| Publish title | Publish this update again? |
| Publish lead | Publish “TITLE” again? |
| Publish note | It goes to AUDIENCE as a new update, with today's date and your name. Its reads and confirmations are cleared, which can't be undone. |
| Added when the date has passed | Its “keep at the top until” date (Dec 2) has passed, so it won't be pinned. To pin it, choose Not now and change the date with Edit. |
| Publish buttons | Publish again / Not now |
| While it is being edited | You're editing this update. Save your changes or press Cancel in the form, then publish it again. |
| Delete title | Delete this update? (a draft keeps "Delete this draft?") |
| Delete lead | Delete “TITLE”? |
| Delete note | COUNTS Deleting removes it for good, with every read and confirmation. This can't be undone. RECORD |
| RECORD, posted | If PCDC should keep a record of it, use Unpublish instead: volunteers no longer see it, and it stays in your table. |
| RECORD, unpublished | If PCDC should keep a record of it, keep it unpublished: volunteers don't see it, and it stays in your table. |
| Delete buttons | Delete update / Keep it |
| Changed while open | This update changed while this was open. Close this and check the table. |
| Conflict note, added for `nowPosted` | It is posted now, so saving shows your changes to volunteers. |
| `UNPUBLISHED_EDIT_NOTE`, added at its end | To send it out, use Publish again in the table. |

- AUDIENCE is "all volunteers", or `audienceLabel` for chosen roles ("Preparers and Reviewers").
- COUNTS: "Nobody has read it yet.", "1 person has read it.", "7 people have read it.". When confirmation is asked, or `confirmedTotal` is above 0, and somebody has read it: "7 people have read it and 6 have confirmed it.", "… and 1 has confirmed it.", "… and nobody has confirmed it.". Unless nobody has read it, this sentence follows: "This includes people who have left the roster, so it can be higher than the table's count."

- [ ] **Step 1: Write the failing view tests**

- `each status has its own actions`: posted `["edit-update", "open-unpublish-update", "open-delete-update"]`, draft unchanged, unpublished `["edit-update", "open-publish-update", "open-delete-update"]`. The row of "gone" matches `/>Publish again<\/button>/`.
- `Delete says how many read and confirmed, everyone counted`: `row({ readCount: 2, readTotal: 7, confirmedCount: 1, confirmedTotal: 6 })` gives "7 people have read it and 6 have confirmed it." It also says "This includes people who have left the roster, so it can be higher than the table&#39;s count." (as `esc` or the template writes the apostrophe), and a row nobody has read doesn't. One case for each other COUNTS sentence. Posted and unpublished rows give their own RECORD sentence. The confirm button is `confirm-delete-update` with the text "Delete update".
- `Publish again says who gets it and what is cleared`: both audiences. With `keepTopUntil: "2025-12-02"` it says "(Dec 2) has passed". With a date in 2099, or none, `/won&#39;t be pinned/` doesn't match.
- `Publish again waits for an open edit`: `dialog(adminState({ dialog: "publish-update", dialogContext: { updateId: "r-1", revision: 2 }, postedUpdates: [row({ status: "unpublished" })], updateEditing: { id: "r-1", revision: 2, status: "unpublished" } }))` has the editing sentence and no `confirm-publish-update`. With another update in `updateEditing` it has the button.
- `a confirmation whose update changed offers nothing`: for `publish-update` and `delete-update`, a row at revision 3 with `dialogContext.revision` 2 shows the changed sentence and matches neither `/confirm-(publish|delete)-update/`. The case that matters most: `delete-update` opened on a draft at revision 1, now posted at revision 2.
- Add `"publish-update"` to "a confirm or who dialog for an update no longer in the table says so", and both new confirmations to the escaping test (the NASTY title).
- The toasts: `actionToast("POST", r, "unpublished")` is "Update published again.", `actionToast("POST", r, "draft")` "Update posted.", `actionToast("DELETE", r, "posted")` and `"unpublished"` "Update deleted.", `actionToast("DELETE", r, "draft")` "Draft deleted.". With no third argument, today's answers stay.
- The conflict note shows the `nowPosted` sentence only when it is set.
- Add `"open-publish-update"` and `"confirm-publish-update"` to "app.mjs handles every posted-update action".

In `confirm-dialogs.states.mjs` add `publishUpdate` and `deletePostedUpdate` (fixed `readTotal` and `confirmedTotal`, no date, no `revision` in the context). The fixture's existing entries must stay byte for byte: add only the two new keys to the JSON.

- [ ] **Step 2: Run them**

Run: `node --test tests/update-views.test.mjs tests/confirm-dialogs.test.mjs`
Expected: FAIL, `publishAgainConfirm` is not exported.

- [ ] **Step 3: Implement the views**

- The date in the publish note is a plain `YYYY-MM-DD`. Format it as `shortDay(date + "T12:00:00Z")`. Read as it is, it would show the day before. It has passed when it is set and `isPinned(date, today())` is false.
- In `views.mjs`, for `publish-update` and `delete-update`, in this order: no row gives `updateGoneBody()`; a `dialogContext.revision` that differs from the row's gives `updateChangedBody()`; then the confirmation. A missing `revision` means no check.
- `updateChangedBody()` and the editing body offer only Close (`close-dialog`), like `updateGoneBody()`.
- Add `"publish-update"` to the list that gives the `"OFFICE · ADMIN"` overline.
- Remove the comments that say an unpublished update is never re-posted or deleted.

- [ ] **Step 4: Wire `app.mjs`**

- `open-publish-update` joins the `open-unpublish-update` / `open-delete-update` case. The context gets `revision`: the row's revision in `controller.getState().postedUpdates` at that moment.
- After opening `delete-update`, call `void controller.loadPostedUpdates()`, so the counts are current. A failed read shows in the dialog with Try again.
- `confirm-publish-update` joins the confirm case with type `POST`. Read the row's status before calling `updateAction`, and pass it to `actionToast` as `from`.
- Success closes the dialog to `#posted-updates-title` and shows the toast, as today.

- [ ] **Step 5: The styles**

```css
/* Three buttons a row: the wide table needs 1049 px of its 1060 (measured). */
@container updates-table (min-width: 1060px) {
  .update-row-actions .btn.text {
    padding: 8px 5px;
  }
}
```

In the existing `max-width: 1059px` block, `.updates-table .update-row-actions` also gets `flex-wrap: wrap`.

- [ ] **Step 6: Run `npm test`.** Expected: PASS, apart from the known Windows-only failure in `tests/write-test-env.test.mjs`, which also fails on `main`.

- [ ] **Step 7: Commit** `Delete and Publish again in the Posted updates table`

---

### Task 4: The browser test

**Files:**
- Modify: `tests/browser.mjs`, the test "An admin posts an update and volunteers read and confirm it"

**Interfaces:**
- Consumes: the actions, dialogs and copy of Task 3.

Add these steps after step 8b, with the test's own helpers. Don't cut existing steps to save time. If the test nears its 300 s limit, stop and report the step timings.

- [ ] **Step 1: `8c. Published again`**
  - The table shows all three statuses: `DRAFT_TITLE` (draft), the Reviewers notice (posted) and `FIXED_TITLE` (unpublished).
  - At 1440 px, `.posted-updates .board-table-wrap` has `scrollWidth` equal to `clientWidth`. Close the sidebar and `shoot(admin, "posted-updates-actions")`, which also checks for sideways scroll at 390 px. At 390 px, assert that the unpublished row's three buttons are inside the window and at least 44 px high.
  - Press Publish again on `FIXED_TITLE`, wait for "Its reads and confirmations are cleared", and confirm. The toast is "Update published again.".
  - The Preparer's bell goes to "Notifications, 1 unread" without a reload. The panel shows `FIXED_TITLE` with no `.feed-edited` and with the "I've read this" button. The Preparer presses it, and the bell goes out.
- [ ] **Step 2: `8d. Deleted with the panel open`**
  - The Preparer's panel stays open. The admin presses Delete on `FIXED_TITLE` and waits for "1 person has read it and 1 has confirmed it.". `shoot(admin, "posted-updates-delete")`.
  - Press "Delete update". The toast is "Update deleted." and the row is gone.
  - The item leaves the Preparer's panel without a reload. The panel is still open, says "No updates yet.", and holds the keyboard focus (`document.activeElement.closest(".modal")`). The bell is "none".
  - In the database: no `posted_updates` row and no `update_reads` row for that id, and one `update_deletions` row.
  - Close the panel. Step 9 then runs as before.
- [ ] **Step 2b: Pictures at 1280 px.** `shoot` saves 720 and 390 px. For the table with all three statuses, the Publish again dialog and the Delete dialog, also save a full-page picture at the `DESKTOP` size with `keepPicture` (as `staff-remarks-preview-…` does), named `posted-updates-actions`, `posted-updates-publish-again` and `posted-updates-delete` with the width at the end. All three also go through `shoot`.
- [ ] **Step 3: Check the file parses:** `node --check tests/browser.mjs`. The run itself is in Task 6.
- [ ] **Step 4: Commit** `Browser test: publish again and delete, seen live`

---

### Task 5: Documentation

**Files:**
- Modify: `docs/developer/database.md`, `docs/developer/frontend.md`, `docs/developer/architecture.md`, `docs/developer/production-roadmap.md`

- [ ] **Step 1: `database.md`**
  - The migrations table: a row for this migration. The newest-definition table: the three functions and `update_deletions`.
  - The tables list and the row-security list: `update_deletions` (what it holds, who reads it for 10 minutes).
  - The RPC table: `vitally_update_action`, `vitally_mark_updates`, `vitally_posted_updates`.
  - "Posted updates": replace "Only a draft can be deleted, and nothing re-posts an unpublished update" with how Delete and Publish again work, what a delete leaves behind, and that the season export holds no updates.
  - "Realtime": twenty-seven tables, and why a delete is announced by a record. The number is given twice there, twice in `architecture.md` and once in `production-roadmap.md`: correct all five.
- [ ] **Step 2: `frontend.md`**: the `update_deletions` event beside `posted_updates`, the two confirmations with their revision check, and the refusal to publish while the update is in the form.
- [ ] **Step 3:** Search `docs/` and `src/` for "only drafts", "Only a draft", "never re-posted" and "re-posts", and correct what is left. Leave `docs/superpowers/`, the archived changes and migration 049 alone.
- [ ] **Step 4: Commit** `Docs: deleting updates and publishing them again`

---

### Task 6: Checks

- [ ] **Step 1:** Merge `origin/main`. If 074 is taken, rename the migration to the next free number and update its header, its `-- 074` marks and the docs.
- [ ] **Step 2:** Run `npm test`, `npm run build:hant -- --check` and `npx openspec validate --all`. Expected: all pass, apart from the known Windows-only failure.
- [ ] **Step 3:** Push, then `gh workflow run ci.yml --ref republish-and-delete-updates`. Expected: `checks`, `database`, `sign-in` and both `story` legs pass on the final commit.
- [ ] **Step 4:** Download the run's screenshots. Look at `posted-updates-actions`, `posted-updates-publish-again` and `posted-updates-delete` at 390 and 1280 px. They go into the PR body.
