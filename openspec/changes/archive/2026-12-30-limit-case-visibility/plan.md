# Limit case visibility: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Volunteers read only the cases they work on, a short list of cases to take, and what an Intaker needs to chase and receive a document; the database enforces it.

**Architecture:** Migration 077 adds read functions, helpers, indexes and a signal table without changing any answer. The site then reads through them and narrows its own queries. Migration 078 narrows 23 policies, `lock_case`, `lock_assistance_item`, `reads_only` and the contact rules through one shared helper pair.

**Tech Stack:** Postgres/PL/pgSQL (hand-written Supabase migrations), Supabase Realtime `postgres_changes`, vanilla ES modules, Node `node:test`, Playwright, GitHub Actions.

**Spec:** `openspec/changes/limit-case-visibility/`: `design.md` (D1–D9 and its three tables) and `specs/`, first of all `specs/case-visibility/spec.md`.

## Global Constraints

- **`keep-reviewer-through-corrections` is merged first.** Check that `main` has its migration and `vitally_private.reads_only`. If not, stop and report BLOCKED. Then compare this change's MODIFIED requirements with `openspec/specs/`: they were written on top of the earlier change's planned text, so if that text changed before it merged, update them first.
- **Migration numbers come from `main`.** The plan uses 077 and 078: `main` ended at 076 on 2026-12-28. Before the PR, run `git fetch`, `git ls-tree --name-only origin/main supabase/migrations/ | tail -3` and `gh pr list --state open`; use the next two free numbers everywhere (file names, line marks, CI, docs) and say so. Never edit an applied migration.
- **Start each re-created function from its latest definition** and mark every added or changed line `-- 077` or `-- 078`.
- **Migration 077 changes no existing answer.** Existing tests pass unchanged after it.
- **Clients, admins and site coordinators read what they read today,** past seasons included. Do not change what admins can read without asking Hailey. Clearance rules do not change.
- **Keep** `cleared_workspace_id()` once per statement, the client branches, the `paused_gate` policies, and the order of every RPC: caller, clearance, envelope, stored receipt, then the case.
- **No refusal, list or signal may tell a person about a case they can't see.** `NOT_FOUND` has the same message and detail as for an unknown id.
- **Exact text** is in the specs. Staff screens stay English. No client text changes.
- **Fictional data only.** A test asserts only on rows of its own workspace.
- **Never start Docker or a local Supabase stack.** Database tests run with `gh workflow run database-quick.yml --ref limit-case-visibility -f files="<files>"` on the pushed branch.
- **No hanging commands.** Give every command a timeout. Watch a run with `timeout 1800 gh run watch <id> --exit-status`. On failure read `gh run view <id> --log-failed` before changing or re-running anything. Waits for a blocked connection use `pg_blocking_pids` of the test's own blocker. If a command needs approval, stop and report BLOCKED.
- **Removing a test** needs the code it covered to be gone. Otherwise convert it.
- Commit on the change branch. Never merge, and never touch the hosted database.

## Review Focus

1. **A reply is lost for an action that ended the person's access** (resolving a help request, or logging a contact just before the last document arrived): the retry shows the normal confirmation, not "not found". Tasks 2 and 3.
2. **A case is reassigned while the volunteer is typing on it:** the page closes with the message, and nothing typed is sent to the wrong case. Tasks 3 and 6.
3. **A person has several roles** (Preparer and Intaker, or Reviewer who also holds a help request): they get the sum of what each gives, and nothing disappears. Tasks 1, 2 and 5.
4. **The site runs against the database between the two migrations:** the same lists, no doubled rows. Task 3.
5. **A name search with `%`, `_`, an accent, or a Chinese name without a space:** only real matches, as on the Work board. Task 1.

## File structure

| File | Responsibility |
|---|---|
| `supabase/migrations/077_case_visibility_reads.sql` | Helpers, five read functions, indexes, signal table, triggers, publication |
| `supabase/migrations/078_limit_case_visibility.sql` | Policies, locks, read-only rule, contact rules |
| `src/case-visibility.mjs` (new) | `seesAllCases`, `waitingRecord`, the messages. No store, no HTML |
| `src/find-client-views.mjs` (new) | The Find a client box, results, the documents row and the client drawer |
| `src/supabase-store.mjs`, `src/controller.mjs` | Reads, subscription, leaving a lost case |
| `src/staff-views.mjs`, `src/office-views.mjs`, `src/intake-catalogue.mjs` | Board, Follow-ups, read-only case page |
| `tests/database-case-visibility.mjs` (new) | Reads: roles × tables × a case's life |
| `tests/database-case-visibility-actions.mjs` (new) | `NOT_FOUND`, retries, races, read-only, help requests |
| `tests/rollout-case-visibility.mjs` (new) | The store's answers at both migrations. Not matched by `tests/database*.mjs` |
| `tests/fixtures/name-search.json` (new) | Names and queries for the browser's and the database's search |

---

### Task 1: Stop at a migration, and the additive migration

**Files:**
- Modify: `tools/admin/migrate.mjs`, `tests/targets.test.mjs`, `tests/case-names.test.mjs`, `tests/database-catalog.mjs` (RPC list and count, `READ_ONLY_RPCS`, `vitally_policy` list, `POLICIES`), `tests/support/rpc-signatures.mjs`, `tests/database-pause-service.mjs` if it lists tables by name
- Create: `supabase/migrations/077_case_visibility_reads.sql`, `tests/database-case-visibility.mjs`, `tests/fixtures/name-search.json`

**Interfaces:**
- Produces, tool: `parseMigrateArgs(argv)` returns `{ kind, through? }`; `migrate({ target, through })`; `npm run db:migrate:test -- --through 077_case_visibility_reads.sql`.
- Produces, SQL:
  - `vitally_private.person_sees_all(p_workspace_id uuid, p_person_id uuid) returns boolean`: cleared, and effective `admin` or `is_site_coordinator`.
  - `vitally_private.person_case_ids(p_workspace_id uuid, p_person_id uuid) returns setof uuid`: cleared; current season; preparer, reviewer, or an `assigned` help request held by them; never a client's draft.
  - `vitally_policy.sees_all_cases() returns boolean`, `vitally_policy.my_case_ids() returns setof uuid`, `vitally_policy.my_person_id() returns uuid`: no arguments, `stable security definer`, execute to `authenticated` only.
  - `vitally_private.waits_for(p_case public.cases, p_person public.people) returns text`: `'preparation'`, `'review'` or null.
  - `public.vitally_waiting_cases() returns jsonb`: an array of `{caseId, revision, queue, clientNumber, answers:{tp_first_name, tp_last_name, language, language_other, language_also, language_also_other, service}, labelIds, waitingSince, preparerName}`. `answers` holds exactly those keys, so `caseName`, `clientLanguages` and the filters work unchanged. `preparerName` is present only for `queue:'review'`.
  - `public.vitally_find_client(p_name text) returns jsonb`: `{clients:[{caseId, clientNumber, firstName, lastName, stage}], more}`.
  - `public.vitally_client_documents(p_case_id uuid) returns jsonb`: `{caseId, revision, clientNumber, firstName, lastName, stage, holdOrigin, hasAccount, requests:[{id, title, message}], received:[{name, requestTitle, receivedAt}]}`.
  - `vitally_private.can_chase_documents(p_case public.cases, p_person public.people) returns boolean`: effective `receive_documents`; the case is of the current season, at `awaiting_documents`, with a `document_requests` row at `open`.
  - `public.vitally_documents_waiting() returns jsonb`: an array, longest wait first, of `{caseId, revision, clientNumber, answers:{tp_first_name, tp_last_name, language, language_other, language_also, language_also_other}, hasAccount, missing:[title], waitingSince, contact:{phone, bestContactTime, bestContactNote}, lastContact:{contactedAt, direction, method, outcome, loggedByName}|null, myContacts:[{id, revision, direction, contactedAt, withWhom, otherName, method, purpose, outcome, note, editedAt}]}`. `missing` is ordered by request time. `waitingSince` is the oldest open request's `created_at`. The last contact is by contact time, then logged-at, then id, as the Contacts tab sorts.
  - `public.vitally_open_help_requests() returns jsonb`: an array of `{id, revision, title, language, waitingSince, clientNumber, firstName, lastName}`.
  - `public.case_access_signals(id bigint generated always as identity primary key, workspace_id uuid not null, person_id uuid, created_at timestamptz not null default now())`, SELECT only.

- [ ] **Step 1: The migrator.** In `tests/targets.test.mjs`:

```js
test("parseMigrateArgs: --through names one migration file", () => {
  assert.deepEqual(parseMigrateArgs(["--through", "077_case_visibility_reads.sql"]), { kind: "test", through: "077_case_visibility_reads.sql" });
  assert.deepEqual(parseMigrateArgs(["--target", "classroom", "--through", "077_case_visibility_reads.sql"]), { kind: "classroom", through: "077_case_visibility_reads.sql" });
  assert.deepEqual(parseMigrateArgs(["--target", "classroom"]), { kind: "classroom" });
  for (const bad of [["--through"], ["--through", "75"], ["--through", "../x.sql"], ["--through", "a.sql", "--through", "b.sql"]])
    assert.throws(() => parseMigrateArgs(bad), { code: "MIGRATE_USAGE" });
});
```

  Move the choice of files into a pure, exported `filesThrough(names, applied, through)` and test it: it returns the sorted names up to and including `through`; throws `MIGRATE_THROUGH` when the file does not exist, or when an applied file sorts after it; returns every name when `through` is absent. Run `npm test` (FAIL), implement, run again (PASS), commit `feat: migrate.mjs --through`.

- [ ] **Step 2: The name fixture.** `name-search.json` is an array of `{first, last, query, matches}`. It covers: part of a name; accents (`José García` / `garcia jose`); either order; two words both needed; `华`/`李` with `李华` and `华李`; `Hua 华` / `Li 李` with `李华`; `%%`, `__`, `o'n` against `O'Neil`; no match. `tests/case-names.test.mjs` runs every row through `nameMatches`. Set `matches` from what `nameMatches` returns today; do not change it.

- [ ] **Step 3: Write the failing database tests** in `tests/database-case-visibility.mjs`, one fixture, staff from `f.staff`: a Preparer, two Reviewers, an Intaker, a Greeter, a site coordinator whose only role is Preparer, an uncleared Preparer; a client; a second workspace.
  - Waiting list: `Object.keys(entry).sort()` equals the list above for each queue, and `JSON.stringify(list)` contains none of the case's phone, address, SSN-like filler, household name or reference. Preparer: preparation only. Reviewer: both, with `preparerName` on review only. A past participant does not get the case. Greeter, Intaker and client: `FORBIDDEN`. Uncleared: `NOT_CLEARED`. Paused: `PAUSED`. The other workspace's case is absent.
  - `waitingSince` equals the `VERIFY_INTAKE` event's time; unchanged after `REMIND`; for a case whose last document was verified, the `VERIFY_DOCUMENT` event's time; for review, the `SUBMIT_REVIEW` or `RESUBMIT_REVIEW` event's.
  - `vitally_find_client`: every fixture row gives the same verdict as `matches`; one character, or two with a space between nothing, is `VALIDATION`; 21 matches give 20 and `more: true`; drafts, past seasons and other workspaces are absent; exact keys.
  - `vitally_client_documents`: exact keys; only `open` requests; received documents from the client and from staff; `NOT_FOUND` for a draft, a past-season case, another workspace's case and an unknown id, all with the same message.
  - `vitally_documents_waiting`: exact keys at every level. It lists an office-entered case and a client-account case; not one on Hold from Waiting for documents, one whose requests are all received, one in preparation with an open request, a past-season one or another workspace's. `JSON.stringify` has no spouse phone, other answer, or note of another person's contact. `myContacts` has only the caller's. The wait is unchanged after a contact, and after another request is received. Preparer, Reviewer, Greeter and client: `FORBIDDEN`; uncleared: `NOT_CLEARED`; paused: `PAUSED`.
  - `vitally_open_help_requests`: exact keys, no `contact_preference`; only `open` items; one with no case has null client fields.
  - Signals: claim, assign, reassign preparer and reviewer, resubmit to Pending review, a label change on a waiting case, and claiming and resolving a help request each add the rows design D4 names. So do, at Waiting for documents: entering and leaving the stage, a request added or received, a changed phone, a contact logged and a contact corrected. A contact logged on a case in preparation adds none. A row's columns are exactly the four. The Greeter reads the rows for everyone, not another person's; the client and the uncleared Preparer read none.
  - `sees_all_cases` and `my_case_ids` for each person, over: claimed, reassigned, corrections, help request claimed and resolved, Accepted, Closed, next season.

- [ ] **Step 4: Update the catalog lists.** Fifty RPCs become fifty-five; the five new ones are read-only; three new `vitally_policy` functions; `case_access_signals` and its policy. Push and run `tests/database-case-visibility.mjs tests/database-catalog.mjs tests/database-pause-service.mjs`. Expected: FAIL, function does not exist.

- [ ] **Step 5: Write migration 077.**
  - Read functions: `require_membership()` (which refuses a paused workspace), `acting_person`, staff only, `require_cleared`, then the effective capability, then a `jsonb_build_object` with named keys. They take no row locks.
  - Name matching in `vitally_private.name_matches(p_first text, p_last text, p_query text) returns boolean`: the rules of `nameMatches`, folding with `normalize(…, NFKD)`, removing combining marks, `lower`, and comparing with `position()`, never `like`.
  - Triggers are `after insert or update` on `cases`, `case_label_links`, `assistance_items`, and, only for a case at `awaiting_documents`, `document_requests`, `case_contacts` and `contact_log`, calling one `vitally_private.signal_access(p_workspace_id uuid, p_person_id uuid)`, which inserts and then deletes up to 50 rows older than one day with `for update skip locked`.
  - Policy on the signal table: `workspace_id=(select vitally_policy.cleared_workspace_id()) and (person_id is null or person_id=(select vitally_policy.my_person_id()))`, plus its `paused_gate`. Add it to `supabase_realtime` as 060 does, with the same check that the publication exists.
  - Indexes: `cases(workspace_id, preparer_id)`, `cases(workspace_id, reviewer_id)`, `assistance_items(workspace_id, assignee_person_id)`.

- [ ] **Step 6: Run** the same files with the quick workflow, then `npm test`. Expected: PASS. Commit `feat: read functions and signals for case visibility (077)`.

### Task 2: The narrowing migration

**Files:**
- Create: `supabase/migrations/078_limit_case_visibility.sql`, `tests/database-case-visibility-actions.mjs`
- Modify: `tests/database-case-visibility.mjs`, `tests/database-catalog.mjs`, `tests/database.mjs` (the shared-rule check, about 1235–1290), `tests/support/database-fixture.mjs` (`f.act` and the assistance helper read the revision with the privileged connection, because a claimer can't read the row), and the database tests that act as a volunteer on someone else's case

**Interfaces:**
- Consumes: Task 1's helpers and `reads_only` from the earlier change.
- Produces:
  - `vitally_private.lock_case(p_member public.memberships, p_case_id uuid, p_type text default null)`, replacing the two-argument one. `vitally_apply_action` passes `p_type`, `vitally_log_contact` passes `'LOG_CONTACT'` and `vitally_edit_contact` passes `'EDIT_CONTACT'`; the other callers do not change.
  - `vitally_private.can_see_case(p_case public.cases, p_person public.people) returns boolean`.
  - `reads_only` also true for the preparer or reviewer at `accepted` and `closed`.

- [ ] **Step 1: The failing read test.** In `tests/database-case-visibility.mjs` add a table-driven test. `CASE_TABLES` is the clearance spec's 24 without `case_labels`. A case is built with at least one row in each table (use `f.sql` where no action writes one). For each step of its life and each person, the readable tables are all or none:

| Step | Preparer | Reviewer | Other volunteer | Intaker | Greeter | Admin, site coordinator | Uncleared, client B, other workspace |
|---|---|---|---|---|---|---|---|
| Waiting for a preparer | none | none | none | none | none | all | none |
| Waiting for documents, with an open request | none | none | none | none | none | all | none |
| Preparing | all | none | none | none | none | all | none |
| Pending review | all | none | none | none | none | all | none |
| Reviewing, corrections, resubmitted | all | all | none | none | none | all | none |
| Preparer reassigned | new: all, old: none | all | none | none | none | all | none |
| Help request claimed by the Intaker | all | all | none | all | none | all | none |
| Help request resolved | all | all | none | none | none | all | none |
| Accepted; Closed | all | all | none | none | none | all | none |
| Next season | none | none | none | none | none | all | none |

  The client who owns the case reads the client tables as before at every step. `assistance_items`: only the holder, and people who see all cases. `case_labels`: every cleared person. Realtime: in `tests/database-realtime.mjs`, a volunteer gets no `cases` event for another's case and gets the signal.

- [ ] **Step 2: The failing action tests** in `tests/database-case-visibility-actions.mjs`:
  - "every action on an unseen case answers as an unknown id": for each action type in `contracts.mjs` and for `vitally_log_contact`, `vitally_edit_contact`, `vitally_set_case_label` and `vitally_assistance_action`, compare `{code, message, detail}` for a hidden case with an unknown id, sent by a Preparer, a Reviewer and a Greeter. Also with a wrong revision, for an Accepted case, and for a past-season case. No receipt is stored. A type refused by capability before the case is read must be refused the same for both ids.
  - "claims work from the list": a Preparer and a Reviewer claim with the list's `caseId` and `revision`; a Preparer claiming a review and a former participant claiming one get `NOT_FOUND`; the current preparer gets `SELF_REVIEW`.
  - "two claims at once": two connections; the second is waited for with `pg_blocking_pids`; it gets `NOT_FOUND`. The same for a help request.
  - "a reassignment that lands first": an action by the old preparer waiting on the case lock gets `NOT_FOUND`.
  - "a repeat after access ended": resolving a help request, logging a contact then being reassigned, claiming then being reassigned, and an Intaker logging and correcting a contact on a client whose last document then arrives, each return the first receipt when sent again; row counts are unchanged; a new action id gets `NOT_FOUND`; the same action id with another payload is refused as today.
  - "finished cases are read-only": the seven changes, by preparer and reviewer, at `accepted` and `closed`, are `FORBIDDEN` with nothing written; an admin's log succeeds.
  - "the help request holder": reads, logs, and corrects their own entry, also one they logged before they claimed the request; correcting another person's entry, labels, contact details, materials and cards are `FORBIDDEN`; after resolving, a new correction is `NOT_FOUND`.
  - "an Intaker chases documents": for an office-entered and a client-account case at Waiting for documents with an open request, logging succeeds and correcting their own entry succeeds and keeps version 1; correcting another person's entry, and linking to an office task without `followup`, are `FORBIDDEN`; labels, contact details, materials and cards are `NOT_FOUND`; no case-data table returns a row. After each of these, a new log and a new correction are `NOT_FOUND` and the case is out of the list: the last request received, the last request verified, put on Hold, closed, the next season started. Losing the Intaker role is refused too. A case found by name in preparation: `NOT_FOUND`. A Preparer without the Intaker role: `NOT_FOUND`.
  - "the last document arrives first": on two connections, a contact waiting on the case lock held by the recording gets `NOT_FOUND`; nothing is written.
  - "an Intaker records a document": accepted for an ownerless case with an open request at `preparing`, `corrections_required`, `awaiting_documents` and a documents Hold; `FORBIDDEN` with a client account; `NOT_FOUND` for a draft and a past season; `INVALID_TRANSITION` when already recorded; the Intaker still reads no row.
  - "admins and site coordinators": `PAST_SEASON` as before; ASSIGN_CASE, the Workload's reads and `vitally_export_season` unchanged.

- [ ] **Step 3: The guards.** In `tests/database-catalog.mjs`: every permissive SELECT policy on `cases` or on a table with a `case_id` column has `vitally_policy.sees_all_cases()` and `vitally_policy.my_case_ids()` each inside a `SELECT`; the exceptions are named: `assistance_items`. A second list classifies all fifty-five RPCs as `none`, `locks` (its body calls `lock_case` or `lock_assistance_item`), `fields` or `admin`, and fails for one not listed. `explain` as a Preparer on `cases` shows each helper once. Update `tests/database.mjs` so every copy of the rule still agrees with `visible_cases`.

- [ ] **Step 4: Push and run the four files.** Expected: FAIL, the other volunteer reads rows.

- [ ] **Step 5: Write migration 078.**
  - 22 policies: today's expression, with `and ((select vitally_policy.sees_all_cases()) or <case id> in (select vitally_policy.my_case_ids()))` added to the staff branch, and nothing else changed. Alter each from its latest definition: 045, 051 for `case_label_links`, 054 for `return_to_signing_exit_forms`.
  - `staff_assistance_items`: today's rule when `sees_all_cases()`; otherwise `status='assigned' and assignee_person_id=(select vitally_policy.my_person_id())`, with `cleared_workspace_id()` in both.
  - `lock_case`: select by today's rule `for update`; for staff, `NOT_FOUND` unless `can_see_case`, or `waits_for` matches the claim, or it is `LOG_CONTACT` or `EDIT_CONTACT` and `can_chase_documents` holds for the locked row, or it is `RECORD_DOCUMENT_RESPONSE` with effective `receive_documents` on a current-season, non-draft case; then `PAST_SEASON`. Read the person's effective capabilities here; the caller's later checks stay.
  - `lock_assistance_item`: the same, with "holds it", "sees all" or "open, and effective `assist`".
  - `vitally_log_contact` and `vitally_edit_contact`: only the type passed to `lock_case` changes. "The logger or an admin" and `reads_only` already decide the rest.
  - Update the comments that say "every staff member".

- [ ] **Step 6: Convert the older tests.** Run the full suite once with `gh workflow run ci.yml --ref limit-case-visibility` and read the database job's failures. For each: where a volunteer read or acted on someone else's case to set something up, use the site coordinator or `f.sql`; where the old answer was the point, assert the spec's new one. List every changed assertion in the task report.

- [ ] **Step 7: Run** the database job again. Expected: PASS. Commit `feat: volunteers read only the cases they work on (078)`.

### Task 3: The store, live updates and the two-state test

**Files:**
- Create: `src/case-visibility.mjs`, `tests/case-visibility.test.mjs`, `tests/rollout-case-visibility.mjs`
- Modify: `src/supabase-store.mjs` (`STAFF_TABLES`, `listCases`, `listAssistance`), `src/controller.mjs` (`loadList`, `handleChange`, `forgetGoneCase`, `leaveGoneCase`, the end of an action), `src/errors.mjs` or `src/app.mjs` where messages live, `tests/store.test.mjs`, `tests/database-store.mjs`, `tests/controller.test.mjs`, `tests/case-opening.test.mjs`, `.github/actions/test-stack/action.yml`, `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: Task 1's functions.
- Produces:
  - `seesAllCases(principal): boolean`: effective `admin`, or `siteCoordinator(principal)` from `src/clearance.mjs`.
  - `waitingRecord(entry): object`: `{id, revision, stage, clientNumber, season: null, answers, labels, updatedAt: waitingSince, waitingSince, preparerId: null, preparerName, reviewerId: null, waitingOnly: true}`, with `stage` from `queue`.
  - `CASE_LOST`, `CLAIM_LOST`, `CHASE_LOST`, `FINISHED_READ_ONLY`: the specs' sentences.
  - `documentsRecord(entry): object`: `{id, revision, stage: "awaiting_documents", clientNumber, answers, phone, contact, contacts: myContacts, lastContact, missing, hasAccount, updatedAt: waitingSince, chasing: true}`, kept in `state.documentsWaiting`, never in `state.cases`.
  - Store: `listCases({ person })`, `listWaiting()`, `listDocumentsWaiting()`, `listOpenHelp()`, `findClient(name)`, `clientDocuments(caseId)`.

- [ ] **Step 1: Write the failing unit tests.**
  - Store: for a Preparer, the `cases` query carries `preparer_id.eq.<me>,reviewer_id.eq.<me>` and the ids of their assigned help requests; for an admin and a site coordinator it is today's query; for a Greeter no `cases` request is made. `listAssistance` asks a person who does not see all cases only for items assigned to them. The subscribed tables include `case_access_signals` for staff and not for clients.
  - Controller: a signal reads the lists again, and ten together read them at most twice. With a case open and gone, the page closes to its list with `CASE_LOST`, no Try again, and the held case, dialog and typed text are cleared; an admin's deleted case keeps today's message. After `RESOLVE` succeeds and the case is gone, the confirmation shows and there is no error; the same when the first reply was lost and the retry succeeded. A claim refused with `NOT_FOUND` shows `CLAIM_LOST`, reads the list and the clearance again. `listDocumentsWaiting` is asked only for a person with effective `receive_documents` who does not see all cases. Logging or correcting a contact on a `chasing` record reads that list again and never calls `getCase`; when the client has left it, a success or a repeat shows the normal confirmation, and a `NOT_FOUND` shows `CHASE_LOST`. When a client leaves the list while their panel is open, the panel closes with `CHASE_LOST` and no phone stays in the state. An `assistance_items` change for the person reads the case list too.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** `state.cases` holds the person's cases and then the `waitingRecord`s, without one whose id is already there. A `waitingOnly` record is never opened: `selectCase` ignores it.
- [ ] **Step 4: The rollout test.** `tests/rollout-case-visibility.mjs` signs in as a Preparer, a Reviewer, an Intaker, a Greeter, an admin and the site coordinator, and compares each role's lists, waiting list, clients waiting for documents, open help, client search and documents, by client number, with one expected object written in the file. It also claims a case, records a document, and has the Intaker log and correct a contact on a client waiting for documents. It passes unchanged at 077 and at 078.
- [ ] **Step 5: CI.** `test-stack` gets an optional input `migrate-through`, passed to `npm run db:migrate:test` as `-- --through <file>`. The `database` job uses it with 077, then runs: "Case visibility before the second migration" (`node --env-file=.env.test --test tests/rollout-case-visibility.mjs`), "Apply the second migration" (`npm run db:migrate:test`), the rollout file again, then the suite. Other jobs do not set the input.
- [ ] **Step 6: Run** `npm test`, push, run `ci.yml`. Expected: `checks` and `database` PASS, both rollout steps included. Commit `feat: the site reads only what a volunteer may see`.

### Task 4: The Work board and the case page

**Files:**
- Modify: `src/staff-views.mjs` (board about 460–760, `staffEligibility`, `contactsPanel`, `nextStep`), `src/intake-catalogue.mjs` (`canSeeContact`, `readsOnly`), `src/case-names.mjs` (a name without a link), `src/app.mjs` (claim messages), `src/styles.css` if a waiting row needs it
- Test: `tests/staff-views.test.mjs`, `tests/intake-catalogue.test.mjs`, `tests/case-labels.test.mjs`, `tests/case-names.test.mjs`, `tests/fixtures/empty-states.json`

**Interfaces:**
- Consumes: `seesAllCases`, `waitingRecord`, `FINISHED_READ_ONLY` (Task 3).
- Produces: `canSeeContact(record, person)` also true when `record.helpingPersonId === person.id` or `record.chasing`; the controller sets `helpingPersonId` on an opened case from the person's assigned help requests. `readsOnly` also true at `accepted` and `closed`.

- [ ] **Step 1: Write the failing tests.**
  - A waiting row has the number, name, language, service, labels, "Waiting 4 days", the preparer's name in the review queue, and Claim with `data-case-id` and the row's revision; no `open-case`, no phone mask, no reference.
  - For a Preparer: no "Whose cases" menu; the finished-cases line; counts of own and waiting rows only. For an admin who prepares, and for a site coordinator who prepares: the board is byte-for-byte today's for the same records.
  - Search finds the person's own Accepted and Closed cases by name, number and Application ID, and a waiting case by name or number.
  - A Greeter's page has the note from `staff-workspaces`, and no tabs, search or filters.
  - The board's tabs (design D10) read "Unclaimed", "Preparation" and "Review" at every width, for everyone, with no hidden "Waiting for". `BOARD_TABS` holds the short names; `tabName`, its `tab-lead` / `tab-name` spans and their CSS go, and `tests/shell.test.mjs` and `tests/domain.test.mjs` follow. Which cases a tab holds does not change. `POOL_TABS`, the office's All cases menu, keeps its phase names.
  - The case page at `accepted` and `closed`, for its preparer and its reviewer: `FINISHED_READ_ONLY`, no button that changes the case, the phone can be revealed, contacts listed without Edit. For an admin: as today.
  - The help request holder: the phone, answers, Log contact, and Edit on their own entries only; no label menu, no card menus.
- [ ] **Step 2: Run** `npm test` (FAIL), **implement**, run again (PASS). Change the board's note: it no longer says that closed cases of other volunteers can be found. **Commit** `feat: work board and case page follow case visibility`.

### Task 5: Follow-ups for Intakers

**Files:**
- Create: `src/find-client-views.mjs`, `tests/find-client-views.test.mjs`
- Modify: `src/office-views.mjs` (`intakerKinds`, `intakerRows`, about 190–215), `src/controller.mjs`, `src/app.mjs`, `src/views.mjs` (dialog title and `DRAWERS`), `src/leave-exits.mjs` if it lists dialogs, `src/styles.css`
- Test: `tests/office-views.test.mjs`, `tests/controller.test.mjs`, `tests/confirm-dialogs.test.mjs`

**Interfaces:**
- Consumes: `documentsRecord`, `logContactForm`, `phoneMask`, `store.findClient`, `store.clientDocuments`, `store.listOpenHelp`, and the existing `RECORD_DOCUMENT_RESPONSE` dispatch.
- Produces: `findClientBox({ query, results, status })`, `documentsRow(record, person, ui)`, `clientDocumentsBody({ documents, chase, person, ui, error })` where `chase` is the client's `documentsRecord` or null; controller `findClient(name)`, `openClientDocuments(caseId)`, `recordClientDocument(caseId, requestId, revision)`; dialog name `client-documents`.

- [ ] **Step 1: Write the failing tests.**
  - The box shows for effective `receive_documents` without `seesAllCases`, and not for an admin. One character asks for two and sends nothing. Results show number, name and plain stage name. "More clients match. Keep typing the name." when `more`. Nothing found: "No client this season matches that name."
  - The name is not in `location`, nor in what `persistSession` writes.
  - A late answer to an older search does not replace a newer one.
  - The drawer: each open request with Record document received; for a client with an account, the sentence; at a stage that does not allow it, "Documents can't be recorded while the case is at this stage."; received documents with name, request and date.
  - Recording sends `RECORD_DOCUMENT_RESPONSE` with the drawer's revision, reads the documents again, keeps the drawer open and never calls `getCase`. `CONFLICT` and `INVALID_TRANSITION` read again and say "This case changed. Check the list and try again." A lost reply is retried with the same action id.
  - Follow-ups: open requests from `listOpenHelp` with Claim and no case link; assigned ones open the case. The kind filter offers "Waiting for documents" and "Help requests" to an Intaker with both capabilities.
  - A documents row, for a client with and without an account: number, name as text, language, each missing document, the phone mask with its id, best time and note, "Waiting 6 days", the last contact's time, method, outcome and name, or "No contact yet"; **Log contact** and **Documents**; no `open-case`; the full phone in no attribute.
  - The drawer for a listed client, opened from its row or from the search: the documents, then the phone, best time and note, the Log contact form, and the Intaker's own entries with Edit and no earlier versions. Record document received is absent for a client with an account. For a client who is not in the list: no phone, form or entry.
  - An admin's and a site coordinator's Follow-ups for the same records are byte-for-byte today's.
- [ ] **Step 2: Run** `npm test` (FAIL), **implement**, run again (PASS). The drawer uses the shared drawer frame, focus rules and 44 px buttons. **Commit** `feat: Intakers chase, find and record documents`.

### Task 6: Browser tests, documentation and the full run

**Files:**
- Modify: `tests/browser.mjs`, `docs/developer/database.md`, `docs/developer/frontend.md`, `docs/developer/backend.md` (183), `docs/developer/production-roadmap.md` (40), `docs/setup.md` (about 978–998), `docs/demo-script.md`

- [ ] **Step 1: The story.** Convert the steps where a volunteer reads a case that is not theirs: reviewers claim from the list. Add one phase, "case visibility":
  - Two Preparer windows are on Unclaimed; one claims; the row leaves the other without a reload.
  - A Preparer has a case open with a half-typed contact; the admin reassigns it; the page shows the Work board with `CASE_LOST`; the client's name and phone are not on the page.
  - An Intaker sees two clients waiting for documents, one with an account; reveals a phone, logs "No answer", corrects it to "Left voicemail", and the row shows it; an admin verifies or receives the last document in another window, and the row, the phone and the open panel go without a reload.
  - An Intaker finds an ownerless client by part of the name, records the document, and has no link to the case.
  - The Intaker claims a help request, reads the case, logs a contact, corrects it and resolves the request; Follow-ups shows the confirmation and no error.
  - A Greeter sees the note.

  Take a screenshot at each. If a story leg passes 900 seconds, stop and report the time of each phase; do not trim tests.
- [ ] **Step 2: Documentation.** `database.md`: the two migrations, the read rule and the three tables from `design.md`, the policy table (298–312), the five functions, the signal table, `NOT_FOUND` and retries, the new test files. `setup.md`: the hosted order with `--through`, exactly as in `design.md`. `backend.md`: the new option. The roadmap's visibility line and the on-screen notes about names say who sees what. The demo script: the Reviewer claims from the list, and the Intaker's search.
- [ ] **Step 3: Run** `npm test`, `npm run build:hant -- --check`, `npx openspec validate --all`. Expected: PASS.
- [ ] **Step 4: Push and run** `ci.yml` on the final commit. Expected: `checks`, `database` with both states, `sign-in` and both `story` legs PASS. Report a job that passed only on a re-run. Open the screenshots and look at them.
- [ ] **Step 5: Commit** `docs: who sees which case`. In the PR body, list the follow-ups: "My cases" in #110, and removing the two-state CI step after 078 is on the hosted database.
