## 1. Database and the watched-table list

- [x] 1.1 Extend `tests/database-posted-updates.mjs` first (failing): the new transitions, what a delete leaves behind, who reads the delete record, replays, two admins, totals, a read that meets a delete, and the paused workspace in `tests/database-pause-service.mjs` (design D1 to D7); replace the old "never deleted, never re-posted" cases
- [x] 1.2 Write the migration (074, or the next free number): `update_deletions` with its policy, pause gate and publication entry, and the three functions re-created (D1, D2, D3, D4, D5, D7)
- [x] 1.3 Add `update_deletions` to `STAFF_TABLES` in `src/supabase-store.mjs`, and update the lists in the store, catalog, staff-identity and clearance tests
- [x] 1.4 Run the changed database files through `database-quick.yml`

## 2. Controller

- [x] 2.1 A change on `update_deletions` re-reads the feed, and the admin's table when it is on screen (D4); unit tests, with the panel open and closed
- [x] 2.2 The conflict state says when an unpublished update has been published again (D6); unit tests, with Publish again's request, replay and refusals

## 3. The table and the confirmations

- [ ] 3.1 Row actions for each status, the Publish again and Delete confirmations, the changed and editing bodies, the conflict sentence and the toasts (D6, D7); view and dialog tests
- [ ] 3.2 Wire the actions in `src/app.mjs`: open, confirm, refresh the counts on Delete, focus after closing
- [ ] 3.3 Button spacing in the wide table and wrapping in the short-line layout (D8)

## 4. Browser test

- [ ] 4.1 Extend "An admin posts an update and volunteers read and confirm it": publish again and delete, each seen live in the Preparer's window, the delete with the panel open; no sideways scroll at 390 px and 1440 px with all three statuses in the table; screenshots of the table and both dialogs at 390 and 1280 px

## 5. Documentation

- [ ] 5.1 `docs/developer/database.md`, `frontend.md`, and the count of Realtime tables in `architecture.md` and `production-roadmap.md`

## 6. Checks

- [ ] 6.1 `npm test` and `npx openspec validate --all` locally
- [ ] 6.2 Merge `main`, confirm the migration number, and run full CI on the final commit; review the screenshots; link the run in `verify.md`
- [ ] 6.3 At archive: update the Purpose line of `openspec/specs/posted-updates/spec.md`, which still says only drafts are deleted (a delta can't change it)
