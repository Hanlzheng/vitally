## Why

Every cleared volunteer can read every client's case today, answers and phone included, because the database allows it and the screens only hide parts. A volunteer needs the cases they work on and a short list of cases to take. Issue #162 limits each role to that, in the database, before more volunteers and real clients use ViTally. It builds on `keep-reviewer-through-corrections`, which must merge first.

## What Changes

**Reading a case (BREAKING for volunteers)**
- From: any cleared staff member reads every case except a client's private draft.
- To: admins and site coordinators read as today. Anyone else reads only this season's cases where they are the current preparer or reviewer, or are helping with a claimed help request.
- Reason: volunteers should see what their work needs.
- Impact: every case-data table; past-season cases are no longer readable by volunteers.

**Taking work**
- From: volunteers browse whole waiting cases.
- To: a list with client number, name, language, service, labels and waiting time, and the preparer's name for reviewers. A waiting case can be claimed, not opened.
- Reason: that is enough to choose a case.
- Impact: the Work board. "Everyone / Mine" goes away for volunteers.

**Tab names**
- From: the Work board's desktop tabs read "Waiting for preparation" and "Waiting for review".
- To: "Preparation" and "Review", as on a phone.
- Reason: the first one lists cases that are already claimed and being prepared.
- Impact: the Work board. The All cases menu keeps its phase names.

**Intakers**
- From: Intakers read every case, and Follow-ups lists cases waiting for documents.
- To: Follow-ups lists every client waiting for documents, those with an account included, with the missing documents, the wait, the last contact, the phone and the best time to call. For these clients an Intaker can log a contact and correct their own entries, until the case stops waiting. For any other client they search by name and see the status, open document requests and received documents. They record a document from either place. They never open the case.
- Reason: Intakers chase missing documents and answer "did my document arrive?". Neither needs tax answers.
- Impact: Follow-ups; logging and correcting a contact; a new read function.

**Help requests**
- From: everyone cleared reads every help request.
- To: people who can claim see the open ones with client number and name. The person who claims one reads that case until it is resolved, may log contacts, and may correct the ones they logged.
- Reason: help needs the case only while it lasts.
- Impact: Follow-ups for Intakers.

**Finished cases**
- From: a case's preparer and reviewer can still change some of it after Accepted, and contact details after Closed.
- To: they read it until the season ends and change nothing.
- Reason: the work is done.
- Impact: the contact log, labels, contact details, materials and document cards refuse them.

**Actions on a case the person can't see (BREAKING)**
- From: `FORBIDDEN`, `INELIGIBLE` or another refusal that confirms the case exists.
- To: `NOT_FOUND`, as for an id that does not exist. A repeat of an action that already succeeded still returns its stored result.
- Reason: a refusal must not reveal a hidden case.
- Impact: every case RPC.

**Live screens**
- To: an open case page closes with a short message when the person loses the case, and the waiting lists update by themselves, through a signal that carries no case data.

## Capabilities

### New Capabilities

- `case-visibility`: who can read which case, the waiting lists, the Intaker's list of clients waiting for documents and client search, what each person can still do at each stage, what an unseen case answers, and what happens when access ends.

### Modified Capabilities

- `staff-case-work`: removes "Staff see every case except a client's private draft"; contacts, phones, search, season and gone-case requirements that relied on it.
- `volunteer-clearance`: the list of case-data tables, now with the one from migration 054; claims on a case the person can't see.
- `case-labels`: labels on finished and unseen cases.
- `season-rollover`: past-season cases answer `NOT_FOUND` to volunteers.
- `staff-workspaces`: a Greeter's board and an Intaker's Follow-ups.
- `review-and-corrections`: who can reach the Exit Form.
- `case-lifecycle`, `staff-page-layout`: the Work board's tab names.
- `volunteer-workload`: the statement that who can read case data does not change.

## Impact

- **Depends on:** `keep-reviewer-through-corrections` merged and on the hosted database.
- **Database:** two migrations, 077 and 078 (checked against `main` again when the PR opens). The first adds read functions, the signal table and indexes. The second narrows 23 policies and the RPCs.
- **Browser:** the store's list reads, the controller's live updates, the Work board, Follow-ups, the case page's messages.
- **Tools and CI:** `tools/admin/migrate.mjs --through <file>`; a CI step that tests the site's reads at the first migration, then applies the second and runs the full suite.
- **Docs:** `docs/developer/database.md`, `docs/developer/frontend.md`, `docs/setup.md`, `docs/demo-script.md`.
- **Not changed:** what clients see, clearance, the season export, the Workload and Reassign for admins, and what admins and site coordinators can read, past seasons included.
- **Follow-up for #110:** a "My cases" tab that lists all of a volunteer's own cases at every stage, with a status filter in the same dropdown style as the other filters. The read rules here already allow it.
