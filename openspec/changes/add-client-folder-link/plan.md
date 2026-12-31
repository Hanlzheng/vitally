# Client folder link: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An Admin keeps a client's OneDrive folder link on the case, and the case's preparer and reviewer open it from there until the case is finished.

**Architecture:** Migration 079 adds one table that nobody reads directly, one function that decides who gets the address, and two functions that change it. The site reads the link with the rest of the case and draws one panel at the top of Documents. A case history row tells open pages to read again.

**Tech Stack:** PostgreSQL/PL/pgSQL (hand-written Supabase migrations), vanilla ES modules, Node `node:test`, Playwright, GitHub Actions.

**Spec:** `openspec/changes/add-client-folder-link/`: `design.md` (D1–D9) and `specs/`, first `specs/client-folder-link/spec.md`.

## Global Constraints

- **The hosted database is at 078** (Hailey, 2026-12-30), so the CI steps for the 077 state go (design D9).
- **The migration number comes from `main`.** The plan uses 079: `main` ended at 078 on 2026-12-30. Recheck before the PR with `git fetch`, `git ls-tree --name-only origin/main supabase/migrations/ | tail -3` and the open PRs' files. If it is taken, use the next one everywhere (file, tests, docs) and say so.
- **079 only adds.** It replaces no function, policy, trigger or table that exists.
- **The address is only in `case_client_folders.url`.** Never put it in a history detail, a receipt, an error, a toast, a log line, a page address, browser storage or a test's failure message about another table.
- **No check constraint on `url`** (design D1).
- **Exact screen text** is in `specs/client-folder-link/spec.md`. Staff screens stay English. No client text changes.
- **Fictional data only:** hosts `pcdc-example.sharepoint.com`, `pcdc-example-my.sharepoint.com`. A test asserts only on its own workspace's rows.
- **Never start Docker or a local Supabase stack.** Database tests run with `gh workflow run database-quick.yml --ref add-client-folder-link -f files="<files>"` on the pushed branch.
- **Every command has a timeout.** Watch a run with `timeout 1800 gh run watch <id> --exit-status`. On a failure, read `gh run view <id> --log-failed` before changing or re-running anything. A command that needs approval: stop and report BLOCKED.
- **Removing a test** needs the code it covered to be gone; otherwise convert it.
- Never touch the hosted database, `D:/dev/vitally-case-visibility`, or another worktree. Never merge a PR.

## Review Focus

1. **An Admin saves the link while the preparer is typing a hand-off form:** the button appears, the text stays, and the form still sends. Tasks 1 (revision) and 4 (browser).
2. **The case is Accepted while the reviewer's tab is open or asleep:** the link leaves the page, on waking too. Tasks 2 and 4.
3. **Someone has two parts in a case** (the former preparer who holds its help request; an Admin who is also its preparer; a site coordinator who is its reviewer): the first fitting row of D2 decides. Task 1.
4. **A real SharePoint address is pasted:** 600 characters, `%20`, `:f:`, `?e=`, a line break at the end. It is saved without the line break. Task 1.
5. **The link is cleared or changed while the exception is on:** the exception stays, and with no link the volunteer reads "No client folder link yet". Tasks 1 and 3.

## File structure

| File | Responsibility |
|---|---|
| `supabase/migrations/079_client_folder_link.sql` (new) | The table, the address check, the read, the writes |
| `src/client-folder.mjs` (new) | The panel's HTML and its words. No store, no state |
| `src/supabase-store.mjs`, `src/controller.mjs`, `src/app.mjs` | The read with the case; the two writes; the form |
| `src/staff-views.mjs`, `src/admin-views.mjs` | The panel in both Documents tabs; the history sentences |
| `tests/database-client-folder.mjs` (new) | Who gets the link, the writes, the addresses, the leak search |
| `tests/client-folder.test.mjs` (new) | The panel |
| `tests/database-screens-by-role.mjs` | `tests/rollout-case-visibility.mjs`, renamed |

---

### Task 1: The migration

**Files:**
- Create: `supabase/migrations/079_client_folder_link.sql`, `tests/database-client-folder.mjs`
- Modify: `tests/support/case-visibility.mjs`, `tests/support/rpc-signatures.mjs`, `tests/support/database-fixture.mjs` (`STATE_TABLES`; helpers), `tests/database-catalog.mjs`, `tests/database-clearance.mjs`, `tests/database-case-visibility.mjs`, `tests/database-case-visibility-actions.mjs`, `tests/database-past-season.mjs`, `tests/database-pause-service.mjs` if it lists RPCs by name

**Interfaces:**
- Produces, SQL, execute to `authenticated` only:
  - `public.vitally_client_folder(p_case_id uuid) returns jsonb`: always `{access, url, revision, shownWhenFinished}`; `access` is `manage`, `view`, `work`, `finished` or `none` (table in design D2). `revision` is 0 for `manage` when there is no row.
  - `public.vitally_set_client_folder(p_action_id uuid, p_case_id uuid, p_expected_revision bigint, p_url text) returns jsonb`: `{actionId, caseId, revision, set}`.
  - `public.vitally_show_client_folder(p_action_id uuid, p_case_id uuid, p_expected_revision bigint, p_shown boolean) returns jsonb`: `{actionId, caseId, revision, shown}`.
- Produces, SQL, no grant:
  - `vitally_private.client_folder_hosts() returns text[]`
  - `vitally_private.client_folder_url(p_url text) returns text`
  - `vitally_private.save_client_folder(p_case public.cases, p_person public.people, p_user_id uuid, p_url text) returns bigint` (the revision after it)
- Produces, tests: `NO_DIRECT_READ_CASE_TABLES = Object.freeze(["case_client_folders"])` in `tests/support/case-visibility.mjs`; `f.clientFolder(client, caseId)`, `f.setClientFolder(client, caseId, url, { expectedRevision, actionId })`, `f.showClientFolder(client, caseId, shown, { expectedRevision, actionId })` in the fixture, each resolving to the raw `{data, error}`; without `expectedRevision` they read the current one over the privileged connection.

- [ ] **Step 1: Who gets it.** In `tests/database-client-folder.mjs`, one table-driven test. The link is set once at Preparing. At each step every person calls `vitally_client_folder`:

| Step | Preparer | Reviewer | Intaker with the help request | Admin | Site coordinator, Preparer role only |
|---|---|---|---|---|---|
| Preparing | `work` | `NOT_FOUND` | `none` | `manage` | `view` |
| Reviewing; corrections; resubmitted | `work` | `work` | `none` | `manage` | `view` |
| Preparer reassigned | new `work`, old `NOT_FOUND` | `work` | `none` | `manage` | `view` |
| The old preparer claims a help request | old `none` | `work` | `none` | `manage` | `view` |
| Accepted; a second case Closed | `finished` | `finished` | `none` | `manage` | `view` |
| Exception on | `work` | `work` | `none` | `manage` | `view` |
| Exception off | `finished` | `finished` | `none` | `manage` | `view` |

  Every answer has exactly the four keys. `url` is the address for `manage`, `view` and `work`, else null. Also: another volunteer, another workspace's staff and an unknown id give `NOT_FOUND` with one message and detail; a Greeter `NOT_FOUND`; a client `FORBIDDEN`; an uncleared preparer of the case `NOT_CLEARED`; a paused workspace `PAUSED`; a null id `VALIDATION`. An Admin who is the preparer gets `manage`; a site coordinator who is the reviewer gets `view`, at Accepted too. With no link, `work` has a null `url`.

- [ ] **Step 2: The writes.**
  - Set, change and clear give revisions 1, 2, 3, and history actions `SET_CLIENT_FOLDER`, `CHANGE_CLIENT_FOLDER`, `CLEAR_CLIENT_FOLDER` with detail `{}` and the Admin's person. `SHOW_CLIENT_FOLDER` and `HIDE_CLIENT_FOLDER` raise the revision too.
  - The same address again, clearing with none set, showing when shown: the revision stays, no history row. `cases.revision` and `cases.updated_at` never change.
  - A `SUBMIT_REVIEW` sent with the revision read before the link was saved is accepted.
  - A stale revision is `CONFLICT`. The same action id returns the same result with one history row; with another address it is `VALIDATION`. A repeat by an Admin who lost the role is `FORBIDDEN`.
  - Preparer, reviewer, help request holder and the site coordinator without Admin: `FORBIDDEN`. An unseen case: `NOT_FOUND`. An uncleared Admin: `NOT_CLEARED`. A client: `FORBIDDEN`. Each leaves `f.stateSnapshot()` as it was, and `f.receiptsFor(actionId)` is 0.
  - Allowed on an office draft, Accepted and Closed. A past season is `INVALID_TRANSITION`, detail `PAST_SEASON`.
  - Showing is `INVALID_TRANSITION` when the case is not finished, and when it has no link. Hiding works at both. With the exception on: clearing gives the preparer `work` with a null `url`; a new link then shows at once.
  - Two Admins at the same revision at the same time: one succeeds, one gets `CONFLICT`.

- [ ] **Step 3: The addresses and the search.**
  - Every address in the spec's Accepted and Refused scenarios. Also accepted: `HTTPS://PCDC-Example.SharePoint.com/:f:/s/x`, a 600-character link with `%20`, and one with spaces and a line break around it, stored trimmed. Also refused: `https://.sharepoint.com/x`, `https://a..sharepoint.com/x`, `https://a.sharepoint.com./x`, `https://1drv.ms.example.com/x`, `https://x.1drv.ms/f`, a space or `<` in the path. Each refusal has detail `CLIENT_FOLDER_LINK`, and the refused text is not in `JSON.stringify(error)`.
  - The search. The address holds a marker, `fictional-folder-marker`. Set, change, show and accept the case. Then, over the privileged connection, `to_jsonb(t)::text` of every `public` and `vitally_private` table except `case_client_folders` lacks the marker, for this workspace's rows. So do the answers of `vitally_waiting_cases`, `vitally_documents_waiting`, `vitally_client_documents`, `vitally_find_client` and `vitally_export_season`, and the client's own `cases` and `client_events` rows.
  - Deleting the case deletes the row.

- [ ] **Step 4: The guards.**
  - `database-catalog.mjs`: 55 RPCs become 58. `vitally_client_folder` joins `READ_ONLY_RPCS` and a new `RPC_CASE_DATA` class, `sees`: its source calls `cleared_staff_person()` and `vitally_private.can_see_case(`. The two writes join `locks`. The table names searched by `reaches` include `NO_DIRECT_READ_CASE_TABLES`.
  - A new catalog test: the `public` tables with a `case_id` column are exactly `CASE_TABLES` without `cases`, `assistance_items` and `NO_DIRECT_READ_CASE_TABLES`. Each table in the last list has row security on, no policy, no privilege for `anon`, `authenticated` or `service_role`, and no row in `pg_publication_tables`.
  - `database-clearance.mjs`: an uncleared volunteer, a cleared Admin, a client and an anonymous caller each get `42501` from `from("case_client_folders").select("*")`. Its list of refused RPCs gets the three functions.
  - `database-case-visibility-actions.mjs`: the two writes join the "every action on an unseen case" list. `database-past-season.mjs`: the two writes. `rpc-signatures.mjs`: three entries; the show entry's `context` sets a link on `exitCaseId` after closing or accepting it through the fixture's own actions.
  - Push and run the changed files with the quick workflow. Expected: FAIL, the function does not exist.

- [ ] **Step 5: Write migration 079.**

```sql
create table public.case_client_folders (
 case_id uuid primary key,
 workspace_id uuid not null,
 url text,
 shown_when_finished boolean not null default false,
 revision bigint not null default 1,
 foreign key(workspace_id,case_id) references public.cases(workspace_id,id) on delete cascade
);
alter table public.case_client_folders enable row level security;
revoke all on public.case_client_folders from public,anon,authenticated,service_role;
```

  The comment above it says why `url` has no check constraint. The address check, the one place where the exact text matters:

```sql
create function vitally_private.client_folder_url(p_url text)
returns text language plpgsql immutable security definer set search_path='' as $$
declare v_url text=regexp_replace(coalesce(p_url,''),'^\s+|\s+$','','g');
 v_host text;
begin
 if v_url='' then
  return null;
 end if;
 v_host=lower(substring(v_url from '^[Hh][Tt][Tt][Pp][Ss]://([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/[A-Za-z0-9._~:/?#\[\]@!$&''()*+,;=%-]+$'));
 if v_host is null or length(v_url)>2000
  or not exists(select 1 from unnest(vitally_private.client_folder_hosts()) h(host)
   where v_host=h.host or (left(h.host,2)='*.' and right(v_host,length(h.host)-1)=substr(h.host,2))) then
  raise sqlstate 'VT007' using message='VALIDATION',detail='CLIENT_FOLDER_LINK';
 end if;
 return v_url;
end;
$$;
```

  - The read: `cleared_staff_person()`, a null id is `VALIDATION`, then one `select` from `cases` left join the folder, with `can_see_case(c, v_person)` in its `where` and a `case` for `access` in the order of D2. No row: `NOT_FOUND`. It takes no lock.
  - The writes: the order in design D3, modelled on `vitally_set_case_label` (051). The digest holds the operation, case, revision, the value and `'personId',v_person.id`. The repeat path asks for effective `admin` before it returns.
  - `save_client_folder` runs `client_folder_url` before it reads or writes the row, writes only a real change, and inserts the history row with the change.

- [ ] **Step 6:** Run the same files with the quick workflow, then `npm test`. Expected: PASS. Commit `feat: a client folder link on a case (079)`.

### Task 2: The store, the controller and CI

**Files:**
- Modify: `src/supabase-store.mjs` (`getCase`, two methods), `src/controller.mjs`, `tests/store.test.mjs`, `tests/controller.test.mjs`, `.github/workflows/ci.yml`
- Rename: `tests/rollout-case-visibility.mjs` to `tests/database-screens-by-role.mjs`

**Interfaces:**
- Consumes: Task 1's three RPCs.
- Produces, store: `getCase` for staff adds `clientFolder: {access, url, revision, shownWhenFinished}`; `setClientFolder({actionId, caseId, expectedRevision, url})`; `showClientFolder({actionId, caseId, expectedRevision, shown})`.
- Produces, controller: `beginClientFolderEdit()`; `saveClientFolder(url)` and `showClientFolder(shown)` for the open case, each resolving to `true` when it landed and `null` when the person signed out; state `clientFolderError: string|null`.

- [ ] **Step 1: Failing store tests.** A staff `getCase` calls `vitally_client_folder` once with `{p_case_id}` and puts the answer on `clientFolder`; a client's `getCase` never calls it; it runs beside the other sections, after the case check; its failure is `getCase`'s failure. The two methods send exactly the arguments above.
- [ ] **Step 2: Failing controller tests.**
  - `saveClientFolder` sends the revision held when `beginClientFolderEdit` ran, although a live change has since brought a newer one. Without an edit begun (Clear, Show, Stop) it sends the revision on screen.
  - `VALIDATION` with `cause.details` `CLIENT_FOLDER_LINK` sets `clientFolderError` to "Paste a OneDrive or SharePoint folder link that starts with https://." and no page error.
  - `CONFLICT` reads the case again, then shows "Someone else changed this link. The newest one is shown now.", and forgets the pinned revision.
  - After `OFFLINE`, the same press sends the same action id. After a landed save, the case is read again, and a failed re-read is a stale view, not a failed save.
  - `NOT_FOUND` and `FORBIDDEN` go through the paths a label write uses.
  - Opening another case, and signing out, forget the pin, the error and the kept request.
  - A `case_events` change for the open case reads it again, and `clientFolder` follows although the case's revision did not move. A `cases` change to `accepted` does the same.
  - `JSON.stringify` of everything written to the fake `sessionStorage` lacks the address.
- [ ] **Step 3:** Run `node --test tests/store.test.mjs tests/controller.test.mjs`. Expected: FAIL.
- [ ] **Step 4: Implement.** Use the pattern of `beginSettingsLinksEdit` for the pin, and of `runLabelWrite` for the write and the kept request. The key of a kept request is the case, the action, the pinned revision and the value, in memory only.
- [ ] **Step 5: CI.** Rename the rollout file, change its header comment (it now checks each role's screens at the latest migration), and keep every assertion. In `ci.yml`, the `database` job uses the test stack without `migrate-through`, and "Case visibility before the second migration", "Apply the second migration" and "Case visibility after the second migration" go. `--through` stays in the migration tool.
- [ ] **Step 6:** Run `npm test`, and the quick workflow for `tests/database-screens-by-role.mjs tests/database-store.mjs`. Expected: PASS. Commit `feat: read and save the client folder link`.

### Task 3: The case pages

**Files:**
- Create: `src/client-folder.mjs`, `tests/client-folder.test.mjs`
- Modify: `src/staff-views.mjs` (`renderStaffCase`, `EVENT_SENTENCES`), `src/admin-views.mjs` (`renderAdminCase`), `src/views.mjs` (`clientFolderError` into `ui`), `src/app.mjs`, `src/styles.css`, `tests/staff-views.test.mjs`, `tests/admin-views.test.mjs`

**Interfaces:**
- Consumes: `record.clientFolder`, `ui.clientFolderError`, `ui.busy`, and Task 2's controller functions.
- Produces: `clientFolderPanel(record, { office = false, busy = false, error = null } = {})` returns HTML, or `""` for access `none` or a record without `clientFolder`. The field's id is `field-client-folder-url`, the form's id `client-folder-form`. Button actions: `clear-client-folder`, `show-client-folder` with `data-shown="true"` or `"false"`.

- [ ] **Step 1: Failing view tests.**
  - `work`, `view` and `manage` with a link, `office: false`: one `<a>` reading "Open client folder" with `target="_blank"` and `rel="noopener noreferrer"`; no form, no button.
  - No link: "No client folder link yet. Ask the office." `finished`: the spec's sentence and no `href`. `none`, and a client's record: `""`.
  - `manage` with `office: true`: the form with the saved address in the field; Clear link only with a link; the two exception lines only at `accepted` and `closed` with a link. `view` with `office: true`: the link and no form.
  - `error` stands beside the field, which has `aria-invalid="true"` and `aria-describedby`. `busy` disables the buttons.
  - An address with `"` or `&` is escaped; one that isn't `https` gives no `<a>`.
  - The panel comes before the checklist in both pages' Documents tab.
  - `historySentence` gives the five sentences of the spec with an actor's name.
- [ ] **Step 2:** Run `node --test tests/client-folder.test.mjs tests/staff-views.test.mjs tests/admin-views.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement the views.** Reuse `uploadUrl` from `src/document-upload.mjs` for the `https` check, and the existing field, button and note helpers. At 360 px the field and the buttons stack, and every target is 44 px.
- [ ] **Step 4: Wire `app.mjs`.** The first `input` in the field calls `beginClientFolderEdit()`. Submit calls `saveClientFolder(value)`. A blank field on Save is a Clear when there is a link, and does nothing when there is none. On success and on `CONFLICT`, the field's draft goes. A refused address keeps the draft and moves the keyboard to the field. Toasts: "The client folder link is saved.", "The client folder link is cleared.", "The preparer and reviewer can see the link again.", "The preparer and reviewer can't see the link any more."
- [ ] **Step 5:** Run `npm test`. Expected: PASS. Commit `feat: the client folder on the case pages`.

### Task 4: The browser test and the guide

**Files:**
- Modify: `tests/browser.mjs`, `docs/developer/database.md`, `docs/developer/frontend.md`, `docs/roadmap.md`

- [ ] **Step 1: One new top-level test in `tests/browser.mjs`,** "client folder link: the office sets it, the preparer opens it, and it goes when the case is finished", built like the case visibility test: its own fixture, cases through the database helpers, and the same screenshot helper at both widths. No existing phase gets longer.
  1. The preparer's Documents tab reads "No client folder link yet. Ask the office." They type half a request in "What the client should send".
  2. In the office window, the Admin saves `http://example.com/x` and reads the refusal beside the field, then saves a fictional SharePoint link.
  3. The link appears in the preparer's window without a reload, with the typed text and the keyboard where they were. The request then sends.
  4. Pressing the link opens a new tab at that address. The test answers `https://pcdc-example.sharepoint.com/**` itself, so nothing leaves the machine, and the request carries no `Referer`.
  5. The Admin types a new link and presses the way back: the page asks first, and Keep editing keeps the text.
  6. The case is Accepted through the database helpers. The link leaves the preparer's open page. The Admin presses Show it to them again, and it is back; then Stop showing it, and it is gone.
  7. On a second case in preparation, reassigning closes the old preparer's page.
  8. History names the Admin in each line and holds no address.
- [ ] **Step 2: Docs.** `database.md`: the migration, the table ("nobody reads it directly"), the access table of D2, the three functions, the history actions, the check that has no constraint and why, how to narrow the hosts, and the renamed test. `frontend.md`: the panel, the pinned revision, and that hiding the link in ViTally doesn't revoke a copied OneDrive link: PCDC stops sharing the folder to do that. `roadmap.md`: a line for #343 in the style of the lines around it.
- [ ] **Step 3:** Commit `test: the client folder link in the browser`, then `docs: the client folder link`.

### Task 5: The final checks

- [ ] **Step 1:** Run `npm test`, `npm run build:hant -- --check` and `npx openspec validate --all`. Expected: PASS.
- [ ] **Step 2:** Recheck the migration number (Global Constraints). Merge `main` if it moved.
- [ ] **Step 3:** Push, run `gh workflow run ci.yml --ref add-client-folder-link`, and wait for `checks`, `database`, `sign-in` and both `story` legs on the final commit. Expected: every job passes. Compare the number of tests with `main`'s last run and report both.
- [ ] **Step 4:** Download the story's screenshots and look at the new ones at both widths.
- [ ] **Step 5:** Tick `tasks.md`. Verify, retrospective, archive and the PR are lifecycle steps 6 to 9 in `CLAUDE.md`. The PR says: apply 079 to the hosted database first (Hailey), then merge.
