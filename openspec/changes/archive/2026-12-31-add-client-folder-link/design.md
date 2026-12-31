## Context

`main` ends at migration 078. Since 078, a volunteer reads a case only as its current preparer or reviewer, or while holding a help request on it. `vitally_private.can_see_case(case, person)` is that rule for functions. Row policies give or refuse whole rows, and `cases` rows are broadcast to open pages.

There are two case pages: the office's (`renderAdminCase`) and the volunteers' (`renderStaffCase`). Both have a Documents tab. An open page reads its case again when a row with its case id arrives from a watched table, and `case_events` is one.

## Goals / Non-Goals

**Goals:** the preparer and reviewer reach the client's folder from the case; the database decides who gets the address; the address is in one table and nowhere else.

**Non-Goals:** the link in Add a case (#351); entry by Intakers; reading, checking or revoking anything in OneDrive; the upload link in Season settings.

## Decisions

### D1: Its own table, with no direct access

`public.case_client_folders`: `case_id` (primary key), `workspace_id`, `url` (null when cleared), `shown_when_finished` (default false), `revision` (starts at 1). It references `cases(workspace_id,id)` with `on delete cascade`. Row security is on, with no policy and no grant to any API role, and it is not in the realtime publication.

- The row stays when the link is cleared, so the revision keeps counting and the exception keeps its state.
- **No check constraint on `url`.** When one fails, PostgreSQL logs the whole failing row, address included. The write function checks the address before any insert.
- Rejected: a column on `cases`, and a table with a row policy (see `brainstorm.md`).

### D2: Who gets what

`vitally_client_folder(p_case_id)` always answers with the same four keys: `access`, `url`, `revision`, `shownWhenFinished`. The first row that fits decides:

| Caller, cleared | `access` | Other keys |
|---|---|---|
| Can't see the case (`can_see_case`) | refused, `NOT_FOUND` | |
| Has effective `admin` | `manage` | all three |
| Site coordinator without `admin` | `view` | `url`, `shownWhenFinished` |
| Current preparer or reviewer, case not finished | `work` | `url` |
| The same, finished, exception on | `work` | `url` |
| The same, finished, exception off | `finished` | none |
| Anyone else who can see it (holds its help request) | `none` | none |

Keys not listed are null. Finished means `accepted` or `closed`. The case, the row and the rule are read in **one statement**, so an answer can't mix the case before Accepted with the link after it. Order of refusals: no membership or paused, a client (`FORBIDDEN`), not cleared, `VALIDATION`, `NOT_FOUND`.

A site coordinator without the Admin role can't change the link: the `site-coordinators` spec gives them no case capability, and every office action on a case asks for `admin`. They read every case, so they see it (Q1).

### D3: Two writes of their own

- `vitally_set_client_folder(p_action_id, p_case_id, p_expected_revision, p_url)`: sets or changes; a blank `p_url` clears.
- `vitally_show_client_folder(p_action_id, p_case_id, p_expected_revision, p_shown)`: the exception.

Both follow `vitally_set_case_label`: membership, person, clearance, arguments, staff only, stored receipt, `lock_case`, then the effective `admin` capability (`FORBIDDEN`), the revision (`CONFLICT`; 0 when there is no row), then the content. A repeat asks for `admin` again before it returns the receipt. `lock_case` gives `NOT_FOUND` for an unseen case and refuses a past season.

- They don't touch `cases.revision`, so an Admin's save never refuses what a preparer is about to send. Rejected: new types in `vitally_apply_action`, which raises it.
- The link can be set at every stage, Accepted and Closed included: that is when the exception is needed.
- Turning the exception on needs a finished case and a link, else `INVALID_TRANSITION`. Turning it off always works. It stays on when the link changes or is cleared.
- Saving what is already saved writes nothing and answers with the current revision.

### D4: Which links are accepted

`vitally_private.client_folder_hosts()` is the only list: `*.sharepoint.com`, `1drv.ms`, `onedrive.live.com`. The browser has no copy; it shows the database's refusal. Narrowing it is one small migration that replaces this function. Links already saved are not checked again, so that migration must also look at them.

`vitally_private.client_folder_url(text)` trims, and refuses with `VALIDATION`, detail `CLIENT_FOLDER_LINK`, never the address:
- over 2000 characters (SharePoint's own links pass the 500 that Season settings allows);
- anything but `https://`, a host, `/` and a path, in the characters a web address may hold. A user name, a port, a backslash, a space or a bare host is refused, so `https://pcdc.sharepoint.com@example.com/x` and `https://example.com\.sharepoint.com/x` don't pass;
- a host that isn't on the list. `*.` needs at least one name before it: `sharepoint.com` and `evilsharepoint.com` are refused.

### D5: The address stays in one place

It is not in the history detail, the receipt, an error, a toast, a page address, the browser's storage or a broadcast. The receipt's request digest covers it as a SHA-256 hash, so a repeat with another address is refused. History actions: `SET_`, `CHANGE_`, `CLEAR_`, `SHOW_` and `HIDE_CLIENT_FOLDER`, each with an empty detail.

### D6: Open pages follow by the history row

Each write that changes something adds one `case_events` row. That row reaches every open page of the case, and the page reads the case again, link included. A page that was asleep reads again when it wakes. No new broadcast table is needed. When a case is Accepted, its own row does the same, and the link goes from the page. On a reassignment, 078's signal closes the previous holder's page.

Hiding the link in ViTally doesn't revoke a copied OneDrive link, or close a OneDrive tab that is already open. To do that, PCDC stops sharing the folder. The developer guide says both.

### D7: The screens

`src/client-folder.mjs` draws one panel, first in the Documents tab of both pages. Access `none` draws nothing. The link is an `<a>` with `target="_blank" rel="noopener noreferrer"`, drawn only for an `https` address. Staff screens stay English.

The volunteers' page, for `work`, and for `manage` and `view`:

```
Client folder
[ Open client folder ]
```

With no link: "No client folder link yet. Ask the office." With `finished`: "This case is finished, so the client folder link isn't shown any more. Ask the office if you need it."

The office's page, for `manage`:

```
Client folder
[ Open client folder ]
OneDrive folder link  [ https://…                         ]
The case's preparer and reviewer can open this link.      (not on a finished case)
[ Save link ]  [ Clear link ]
--- only when the case is finished ---
The preparer and reviewer can't see this link any more.   [ Show it to them again ]
The preparer and reviewer can see this link again.        [ Stop showing it ]
The preparer and reviewer will see a link you save here.  [ Stop showing it ]   (no link, still shown)
```

- The form is only on the office page (`staff-case-work`: a page shows its own side's actions). An Admin on the Cases side gets the link alone.
- On a finished case the first line is left out: the line below says who can see the link.
- Showing the link again stays on when the link is cleared, so the page still says so and can stop it. Otherwise a link saved later would reach both volunteers with no warning. With no link and nothing shown again, there is no line.
- **Save link** on an empty field with no saved link gets the sentence a refused address gets, and sends nothing. With a saved link, an empty field clears it.
- The first keystroke pins the revision, as Season settings does, and the pin lasts as long as the typed text. Without typed text, a button sends the revision it was drawn with. Showing or hiding the link keeps an unsent one. If someone else changed the link meanwhile, Save is refused, the newest link is shown, and the typed text goes.
- Typed text counts as unsaved input, so leaving the page asks first, with no new code.
- A save whose answer never came is sent again unchanged when the button is pressed again.

### D8: Room for Add a case (#351)

The insert or update, and its history row, are in `vitally_private.save_client_folder(case, person, user, url)`. It checks the address and takes a case already locked. `vitally_create_case` can call it later. An office draft can already hold a link in the database.

### D9: CI stops testing the 077 state

CI runs `tests/rollout-case-visibility.mjs` with the database stopped at 077. The new `getCase` calls a function that isn't there. The file becomes `tests/database-screens-by-role.mjs`, with its checks unchanged, and runs in the database suite at the latest migration. The three CI steps for the two states go. The hosted database is at 078 (Hailey, Dec 30), so nothing needs the 077 state any more.

## Risks / Trade-offs

- [A link works for anyone who has it, after Accepted too] → ViTally stops showing it. PCDC stops sharing the folder when that matters. Written in the guide.
- [`*.sharepoint.com` accepts another organization's SharePoint] → Only Admins enter links. Narrow the list when PCDC confirms its host.
- [A database log setting could record function arguments] → The code logs none. PostgreSQL's defaults leave parameters out of the log, but nobody has checked the hosted project's settings. Hailey can check them in the Supabase dashboard; nothing here touches the hosted database.
- [One more read each time a staff member opens a case] → It runs beside the other sections, under the same limit of six.
- [If that read fails, the case doesn't open] → The same as for every other section, with the same Try again. It is why 079 goes first.
- [The exception ends with the season] → Volunteers read no past-season case. Changing that is outside this change.

## Migration Plan

1. Before the PR: fetch `main`, list its migrations and the open PRs' migrations, and take the next free number. 079 is free on 2026-12-30 (main 001–078; the only open PR, #364, has no migration).
2. CI green on the final commit; review approved.
3. Hailey applies 079 to the hosted database. The old site ignores it. Its history would show the new lines in plain words.
4. Hailey merges, and the site deploys.
5. To go back: revert the site. The table and functions can stay.

## Open Questions

- PCDC's exact SharePoint host. If Hailey gives it before Task 1, the list starts narrow; otherwise it starts as in D4. It can change `client_folder_hosts()` only.
