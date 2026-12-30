## Context

Every case-data policy has a staff branch that lets any cleared staff member read any case except a client's private draft. `lock_case` applies the same rule to every write. Each child table's policy repeats the rule through a join to `cases`.

Three facts shape the design:
- Row security works on whole rows, and the taxpayer's name is in `cases.answers`, next to every other answer. A list that shows a name needs a function.
- Realtime sends a row's change only to people who can read the row. Someone who loses a case, or a case that someone else takes from the waiting list, gives the screen no event.
- Every case RPC returns a stored receipt before it looks at the case. That order makes retries safe, and it must stay.

After `keep-reviewer-through-corrections`, `cases.reviewer_id` names the reviewer from the claim to the end, corrections included, and `vitally_private.reads_only` decides who may only read.

## Goals / Non-Goals

**Goals:**
- One rule for who reads a case, used by every policy and every RPC, with a test that fails when a new table or function skips it.
- No answer, list or live message tells a person about a case they can't see.
- Admins, site coordinators, clients, the Workload, Reassign and the season export work as today.
- The site works against the database before and after the second migration.

**Non-Goals:**
- Client profiles (#146), an access log (#160), paging (#165), a "My cases" tab (#110).
- Changing clearance, or what anyone sees of staff names.
- Clearing what an open window already holds when a role is taken away. It reads its clearance again as today, and new reads follow the new rule.

## Who can read a case

| Person (cleared) | Whole case | Short list | By name search |
|---|---|---|---|
| Admin; site coordinator, with or without Admin | Every case, past seasons included, as today | not needed | not needed |
| Current preparer or reviewer | That case, this season, at every stage | | |
| Person helping with a claimed help request | That case, this season, until resolved | | |
| Preparer role | | Waiting for a preparer | |
| Reviewer role | | Waiting for a preparer, and for a reviewer unless they took part in preparing it | |
| Intaker role | | Open help requests; clients waiting for documents, with the phone, best time and note, the last contact and their own entries | Status, open document requests, received documents; no phone |
| Greeter only | | | |

A person with several roles gets the sum. A client's private draft stays private to everyone else.

## What each person can still do at each stage

"Edit" means contact details, materials, document cards and groups, and labels. "Log" means logging a contact and correcting one's own entry. Each stage's own actions (claim, send to review, approve and so on) keep their checks.

| Stage | Preparer | Reviewer | Admin | Site coordinator without Admin |
|---|---|---|---|---|
| Waiting for a preparer | Claim from the list | Claim from the list | Edit, log, assign | Read, log |
| Filing in progress | Edit, log; documents, shaded section, send to review | | Edit, log, reassign | Read, log |
| Pending review | Edit, log | Claim from the list | Edit, log, assign | Read, log |
| Review in progress | Edit, log | Edit, log; ask for corrections, approve | Edit, log, reassign | Read, log |
| Corrections in progress | Edit, log; documents, shaded section, resubmit | Read | Edit, log, reassign | Read, log |
| Ready to exit, Hold, Ready to e-file, E-filed, Rejected | Edit, log | Edit, log; record the review call | Edit, log; the office's moves | Read, log |
| **Accepted** | **Read** | **Read** | Edit, log | Read, log |
| **Closed** | **Read** | **Read** | Contact details, materials and log; labels and document cards refused, as today | Read, log |
| Season over | Nothing: `NOT_FOUND` | Nothing: `NOT_FOUND` | Read; writes refused with `PAST_SEASON`, as today | the same |

A site coordinator without Admin who is also a case's preparer or reviewer follows that column for that case.

**Someone helping with a claimed help request** can read the case, log a contact and correct the entries they logged themselves, until they resolve it. They can't correct anyone else's entry, edit anything else or move the case. If they are also its preparer or reviewer, they keep what that gives them, and that role's read-only stages still apply to them.

**An Intaker** never opens a case through these two ways in:

| | Client waiting for documents (in the list) | Client found only by name |
|---|---|---|
| Which cases | This season, at Waiting for documents, with an open request; with or without a client account | Any submitted case of this season |
| See the phone, best time and note | Yes, phone masked until revealed | No |
| See the last contact | When, direction and method, outcome, by whom | No |
| Log a contact | Yes | `NOT_FOUND` |
| Correct a contact | Their own; anyone else's is `FORBIDDEN` | `NOT_FOUND` |
| Record a document | Only without a client account | Only without a client account, at the stages that allow it today: preparing, corrections, waiting for documents, or a Hold that came from it |
| Contact details, labels, materials, document cards | `NOT_FOUND` | `NOT_FOUND` |
| Ends | When the case leaves the list | When the season ends |

A case leaves the list when it moves to another stage, goes on Hold, is closed, or its last open request is received.

## What an Intaker gets

| Step | They send | They get |
|---|---|---|
| Open Follow-ups | Nothing | Each client waiting for documents: client number, name, languages, whether they have an account, the missing documents' titles, since when, phone, best time and note, the last contact, and the Intaker's own entries in full |
| Log or correct a contact | The entry | The list again, with the new last contact |
| Find a client | Two or more characters of a name | Up to 20 of this season's submitted cases: client number, name, status. "Keep typing" when there are more. |
| Open the documents | One case from that list | Client number, name, status, whether the client has an account; each **open** request's title and message; each received document's name, its request's title, and when it arrived |
| Record a document | The request | The list again, with the request gone from the open ones and the document among the received |

They never get the answers, history, labels, preparer, reviewer, closing reason or the document checklist. Only the first list has a phone or contacts. It leaves out the spouse's phone and the notes of other people's contacts. The status is the plain stage name. The checklist is left out because its items come from the answers.

## Decisions

### D1: One helper pair decides, in the policies and in the RPCs
- **Choice:** `vitally_policy.sees_all_cases()` (a cleared admin or site coordinator) and `vitally_policy.my_case_ids()` (this season's cases the caller prepares, reviews or is helping with). Both take no arguments and run once per statement. Each case policy's staff branch becomes: the draft rule, `cleared_workspace_id()` as today, and `(select sees_all_cases()) or case_id in (select my_case_ids())`.
- **RPC side:** `vitally_private.can_see_case(case, person)` reads the same private function that `my_case_ids()` wraps.
- **Reason:** the rule is written once. The person's own cases are few, so the check is a small lookup.
- **Alternatives:** repeat the conditions in each of the 23 policies. Rejected: they would drift, and each copy would read `assistance_items` through its own policy.

### D2: The lock decides visibility, after the lock and after the receipt
- **Choice:** `lock_case` gets the action's type. It locks the row by today's rule, then checks the locked row with `can_see_case`. Five actions have one more way in:
  - `CLAIM_PREPARATION`: the case waits for a preparer and the caller can prepare;
  - `CLAIM_REVIEW`: the case waits for a reviewer, the caller can review, and they never took part in preparing it;
  - `LOG_CONTACT` and `EDIT_CONTACT`: `can_chase_documents(case, person)` holds: the caller has effective `receive_documents`, and the case is of this season, at Waiting for documents, with an open request;
  - `RECORD_DOCUMENT_RESPONSE`: the caller holds `receive_documents` and the case is submitted and of this season.
- Anything else is `NOT_FOUND`, before the season, revision, payload or stage is looked at. `lock_assistance_item` does the same: the caller holds the item, sees all cases, or the item is open and they can claim it.
- **Reason:** checking the locked row makes a lost claim race and a reassignment that lands first give the right answer.
- **A repeat of an action that succeeded never reaches this check,** because the stored receipt is returned first. Resolving a help request and sending it again returns the result, although the person no longer sees the case. So does a contact an Intaker logged or corrected just before the last document arrived. The checks that already apply to a repeat stay: the person is still cleared and still holds the capability.

### D3: Five read functions return only the allowed fields
- `vitally_waiting_cases()`, `vitally_documents_waiting()`, `vitally_find_client(p_name)`, `vitally_client_documents(p_case_id)` and `vitally_open_help_requests()`. Each builds its answer from a named list of keys, never from a row.
- Each refuses a paused workspace, an uncleared caller, a client, and a caller without the capability, in the order other RPCs use.
- Waiting time is counted from the event that put the case in the queue: the intake check or the last verified document for preparation, the hand-off for review. `updated_at` would move with every reminder. For missing documents it is counted from the oldest request still open, so a call, a Hold or another received document does not restart it.
- The Application ID is not in any of them. Nor is it in `vitally_apply_action`'s answer, the first or a repeat, to a staff member who can't open the case when the answer is given. The stored receipt keeps it.
- `vitally_documents_waiting()` and the lock use the same `can_chase_documents`, so the list and what the Intaker may do can't differ. The contact tables' policies do not change for this: the Intaker reads no row of them.
- An open help request leaves out the client's contact preference, because it is free text and often holds a phone number. The person who claims it sees it.
- The name search follows the board's rules (`nameMatches`). One fixture of names and queries tests both.

### D4: A signal table tells screens to read again
- **Choice:** `case_access_signals` with an id, the workspace, an optional person and a time. Triggers add a row for everyone when a case enters, leaves or changes while in a waiting list, when a help request becomes open or stops being open, and when a case at Waiting for documents, its requests, its contact details or its contact log change; and a row for one person when they stop being a case's preparer, reviewer or helper.
- Cleared staff can read rows for everyone and rows for themselves. No row names a case, a client or an action.
- Each insert deletes at most 50 rows older than a day, skipping locked ones.
- **Reason:** inserts never wait for each other, and it uses the Realtime path the site already has.

### D5: The site reads narrowly on its own
- **Choice:** for a person who does not see all cases, the store asks only for cases they prepare, review or are helping with, and adds the waiting list from its function. It never relies on the policy to narrow the answer.
- **Reason:** the site then shows the same thing before and after the second migration.
- Waiting rows are drawn from the function's fields only: no link, no phone, no Open, only Claim.

### D6: Losing a case closes its page
- **Choice:** when the open case is gone for a person who does not see all cases, the page closes, the list they came from shows, and it says "You can't open this case any more. It may have been given to someone else." Text typed on the page is dropped, because it can't be sent. The same goes for an Intaker's panel for a client who left the list, with its own message.
- When the person's own action ended their access, the list shows that action's normal confirmation and no error. This also holds when the confirmation came from a repeat.
- A claim refused with `NOT_FOUND` says "Someone else may have taken this case. The list is up to date now."

### D7: Finished cases are read-only for their volunteers
- **Choice:** `reads_only` also covers the preparer and the reviewer at Accepted and Closed.
- **Reason:** the function already guards every edit, so no RPC needs its own check.

### D8: The help request holder reads, logs, and corrects their own entries
- `works_on_case` does not include them, so other edits are refused with `FORBIDDEN`. Logging a contact is open to anyone who sees the case and is not read-only on it. Correcting follows today's rule, the logger or an admin, so it needs no check of its own. Both end with the request, because the lock then answers `NOT_FOUND`.

### D9: The migration tool can stop at a file
- **Choice:** `migrate.mjs --through <file>` applies pending files up to and including that one, and refuses a name that does not exist or comes before one already applied. Without it, nothing changes.
- **Reason:** both migrations are in the same pull request, and the hosted database must stop between them.

### D10: The board's tabs are "Preparation" and "Review" at every width
- **Choice:** the desktop tabs take the short names the phone layout already shows. Screen readers hear the same names.
- **Reason:** a volunteer reported that "Waiting for preparation" lists cases at Filing in progress. That is what the tab holds: Filing in progress and Corrections in progress, which are claimed. Cases that wait for a preparer are under Unclaimed. The name was wrong, not the list (Hailey, 2026-12-28).
- **Not changed:** which cases each tab holds, and the phase names in the office's All cases menu.

## Risks / Trade-offs

- [Risk] A table or function added later forgets the rule → Mitigation: a catalog test lists every policy on a table with case data and every function signed-in users can call, and fails for one that is not classified.
- [Risk] A list is slow with the new checks → Mitigation: indexes on the preparer, the reviewer and the help request's holder; a test asserts both helpers run once per statement.
- [Risk] A signal is missed while a window is offline → Mitigation: windows already read everything again when they reconnect or regain focus.
- [Trade-off] An Intaker who records or is told of the last missing document can no longer correct a contact on that client. An admin can. Accepted: the access is for chasing documents.
- [Trade-off] A person can see that something changed in the waiting lists, and when. Accepted: they can see the lists themselves.
- [Trade-off] Someone who guesses that a refused claim was a lost race may be wrong. Accepted: a clearer answer would confirm the case exists.
- [Trade-off] A page someone loaded before the second migration keeps its old code. It shows only their own cases and an empty Unclaimed tab until it is reloaded. Accepted: deploy outside site hours.

## Migration Plan

1. `keep-reviewer-through-corrections` is merged, and its migration is on the hosted database.
2. The migrations are 077 and 078: `main` ended at 076 on 2026-12-28. Check the numbers against `main` again when the PR opens.
3. **CI, in the database job:** start the stack with migrations through 077, run `tests/rollout-case-visibility.mjs`, apply the rest, run the same file again, then the full database suite. The file signs in as each role, reads through the site's own store and expects the same answers both times. The browser story runs with every migration applied.
4. **Hosted, outside site hours, in this order:**
   1. `migrate.mjs --target classroom --through 077_case_visibility_reads.sql`. The old site does not use what it adds.
   2. Merge and deploy the site. It works, and the database still allows the old reads.
   3. `migrate.mjs --target classroom` applies 078. Reads narrow from this moment.
   4. Check with a Preparer, an Intaker and a Greeter account: own cases, waiting list, client search, empty board.
5. **Rollback:** before step 3, redeploy the old site. After it, add a migration that restores the earlier policies and functions; the new site keeps working against them. No data changes in either direction.

Accept when `checks`, `database` (with the two-state step), `sign-in` and both `story` legs pass on the PR's commit.

## Open Questions

None. The step that tests both states is removed in a follow-up once 078 is on the hosted database.
