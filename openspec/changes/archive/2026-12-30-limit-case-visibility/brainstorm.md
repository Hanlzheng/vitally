# Brainstorm: who sees which case (#162)

Decisions from issue #162's planning (Nov 21) and the brainstorm with Hailey on 2026-12-27. Design approved the same day.

## Background

Today every cleared staff member can read every case in the workspace: answers, phone, household, contacts. The database allows it, and the screens only hide the phone. VITA volunteers should see what their work needs.

`keep-reviewer-through-corrections` was split off and merges first. After it, "the case's current preparer or current reviewer" is true at every stage.

## Settled before the brainstorm

- Preparers and reviewers see the cases they work on, plus cases waiting to be taken.
- A waiting case shows only client number, name, language, labels and how long it has waited.
- After Accepted, its preparer and reviewer keep read-only access until the season ends.
- Intakers can search this season's clients by name and see their status, not their answers. Greeters see no case data.
- Whoever claims a help request sees its case until it is resolved.
- Admins and site coordinators see every current-season case, as today. Clearance rules do not change.
- The database enforces this, not only the screen.

## Questions and answers

| # | Question | Answer |
|---|---|---|
| 1 | Which cases wait for a reviewer? | Pending review with no reviewer, without any case the person ever took part in preparing. |
| 2 | Does that list name the preparer? | Yes. |
| 3 | The reviewer during corrections? | Stays on the case, read-only. Its own change, merged first. |
| 4 | The previous preparer or reviewer after a reassignment? | Loses the case right away. An open page closes with a short message. They stay a preparation participant. |
| 5 | Closed cases? | The Accepted rule: the last preparer and reviewer read them until the season ends. |
| 6 | What does an Intaker get for a client they find? | The open document requests and the documents already received, on any current-season case. Not the checklist, which is built from the answers. No answers, no phone. |
| 7 | Does the waiting list keep the service type? | Yes, with its filter. |
| 8 | Someone helping with a claimed help request? | Reads the whole case, answers and phone included, and may log contacts. Nothing else. It ends when the request is resolved. |
| 9 | Finished cases on the volunteer board? | Keep the three tabs and use search. Search must find a volunteer's own cases at any stage by name, client number and Application ID, and a line on the board says so. |

For question 9 Hailey also asked for a later "My cases" tab in #110, listing a volunteer's own cases at every stage with a status filter. It is not built here. This change's read rules already allow it.

## Points added on approval

1. Read-only is enforced in the RPCs. List what each person can still do at each stage, covering the contact log, labels, contact details, materials and document cards.
2. State exactly what an Intaker gets for a case found by search, and how they record a document without opening the full case.
3. "Not found" must not break a retry. If an action succeeded, its reply was lost, and it ended the person's access, sending it again returns the stored result.
4. The clearance spec's table list must include the table from migration 054.
5. Migration numbers come from `main` when each PR opens.

## Changes after the first review (2026-12-27)

These replace parts of answers 6 and 8.

1. **Intakers chase missing documents,** so Follow-ups keeps its rows for clients waiting for documents. It lists every current-season case at Waiting for documents with an open request, office-entered or with a client account. A row gives the client number, name, language, missing documents, wait, and last contact. For these cases only, the Intaker sees the phone (masked until revealed), the best time and the note, logs contacts, and corrects their own entries. They still can't open the case or see answers. Recording a document stays limited to clients without an account. The access ends when the case stops waiting for documents. Clients found only by name show no phone. The database enforces it, the list updates live, and the retry rule applies.
2. **Whoever holds a help request** can also correct contacts they logged themselves on that case, until it is resolved. Never anyone else's.

Calls made while writing this up:
- A case whose requests have all been received leaves the list, and the access ends then, although an admin still has to verify the documents.
- The wait counts from the oldest request still open.
- The spouse's phone and the notes of other people's contacts are not shown.

## Approaches compared

**How the lists get their data.** (a) Let volunteers read the waiting rows and hide fields on screen: rejected, because row security works on whole rows and the name sits in the same column as the answers. (b) Move the names to their own table: rejected as a large migration for one list. (c) **Chosen:** functions that return only the allowed fields.

**How screens learn of changes they can't read.** (a) One counter row per workspace: rejected, because every case write would wait for it. (b) Realtime Broadcast: rejected as new infrastructure with its own permissions. (c) **Chosen:** a small signal table whose rows only say that something changed.

**What an action on an unseen case answers.** (a) `FORBIDDEN`: rejected, because it confirms the case exists. (b) **Chosen:** `NOT_FOUND`, the same as for an id that does not exist.

**How to ship.** (a) One migration with the site: rejected, because the site or the database would be wrong for the minutes in between. (b) **Chosen:** two migrations with the site between them, so the site works against both.

## Calls I made, approved with the design

- Waiting cases can be claimed, not opened.
- Intakers type at least two characters. There is no browsable list, and drafts do not appear.
- Unclaimed help requests are listed only for people who can claim them.
- Greeters get a short note in place of an empty board.
- The "Everyone / Mine" filter goes away for volunteers.
- Cleared site coordinators see every case even without the Admin role. What they and admins can read of past seasons does not change; volunteers lose it.
- The migration tool gets an option to stop at a chosen migration.

## Out of scope

Client profiles (#146), a log of who opened which case (#160), paging and scale (#165), and the "My cases" tab (#110).
