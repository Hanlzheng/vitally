## Context

A review attempt is a row in `reviews`. `cases.reviewer_id` says who holds the case now. `act_request_corrections` (006) ends the attempt with `corrections_requested` and sets `reviewer_id` to null. `act_resubmit_review` (033) calls `hand_to_review`, which raises the preparation version, sets `review_ready` and clears the reviewer.

Who may edit a case is `works_on_case` (013): office staff, or the current preparer or reviewer. `check_authority` uses it for `UPDATE_CONTACT`, `RECORD_MATERIALS`, `SET_DOCUMENT_CARD` and `SET_DOCUMENT_GROUP`, and `vitally_set_case_label` uses it too. Logging a contact has no per-case check: any cleared staff member may.

## Goals / Non-Goals

**Goals:**
- One reviewer sees a return through its corrections.
- Read-only during corrections holds in the RPCs, and the screen matches.
- Everything that assumed an empty reviewer still gives the right answer.

**Non-Goals:**
- Limiting who can read a case, or the rules after Accepted and Closed (`limit-case-visibility`).
- Changing the Workload's numbers, the board's tabs or any client text.
- Changing cases already in corrections.

## What each person can do at each stage

"Edit" means contact details, materials, document cards and groups, labels, logging a contact and editing one's own contact entries. Office means a person with `admin` or `followup`. Each stage's own actions keep the checks they have today.

| Stage | Preparer | Reviewer | Office |
|---|---|---|---|
| Filing in progress | Edit; request and verify documents; shaded section; send to review | none yet | Edit; assign |
| Pending review | Edit | none yet | Edit; assign |
| Review in progress | Edit | Edit; ask for corrections; approve | Edit; reassign either |
| **Corrections in progress** | Edit; request and verify documents; shaded section; resubmit | **Read only** | Edit; reassign either |
| Ready to exit to Accepted | Edit, as today | Edit, as today; record the review call | Edit |
| Closed | As today: contact details, materials and contacts; no labels or document cards | the same | the same |

What a person can do through another role does not change. A reviewer who is also an Intaker can still record a document the client brought in, because that never depended on being the reviewer. `limit-case-visibility` replaces the last two rows.

## Decisions

### D1: Keep `reviewer_id`; do not add a "returning reviewer" column
- **Choice:** `act_request_corrections` stops clearing `reviewer_id`.
- **Reason:** "current reviewer" then means one thing everywhere, which is what #162 needs.
- **Alternatives:** find the reviewer again from the last `corrections_requested` review. Rejected: an admin's reassignment would have to rewrite history, and every reader would need the join.

### D2: Resubmit hands over as today, then gives the case back
- **Choice:** `act_resubmit_review` still calls `hand_to_review`. Then, if the case had a reviewer who is eligible, it sets `reviewing` with that reviewer and inserts an active review at the new version. Otherwise the case stays at `review_ready` with no reviewer.
- **Eligible** means: `cleared()` (which includes an active account), effective capabilities that include `review`, and not a preparation participant.
- **Lock:** the reviewer's roster entry is locked with `lock_roster_entry` before those checks, after the case lock, in the same order as `ASSIGN_CASE`.
- **The fallback to Pending review is a safety net.** `vitally_save_volunteer` (065), removal and Deactivate refuse with `OPEN_WORK` to take the role, the clearance or the account from someone who holds a case, so the office can't bring this about in the app. It covers cases from before this change, which have no reviewer in corrections, and a reviewer whose role or clearance was changed outside those paths. Its tests set the state up with `f.sql`.
- **The event's detail** gains `reviewerPersonId`, null when the case went to Pending review.
- **Alternatives:** refuse the resubmission when the reviewer is ineligible. Rejected: the preparer can't fix that, and the case would be stuck.

### D3: One read-only rule, used by every edit
- **Choice:** a new `vitally_private.reads_only(p_case, p_person)`: true when the person has neither `admin` nor `followup`, is the case's reviewer, and the stage is `corrections_required`. `works_on_case` returns false for such a person. `vitally_log_contact` and `vitally_edit_contact` refuse them with `FORBIDDEN`.
- **Reason:** `works_on_case` already guards labels and the four case actions, so one change covers them. #162 adds Accepted and Closed in the same function.
- **Where it runs:** after the case lock, and so after a stored receipt is returned. A reviewer whose label change was saved, but whose reply was lost, gets the stored result on retry even if the case has since gone to corrections.
- **For now** another volunteer who is not on the case may still log a contact on it, while its reviewer may not. #162 closes that gap.

### D4: Reassigning the reviewer changes only the case
- **Choice:** at `corrections_required`, `act_assign_case` sets `reviewer_id` and touches no review. The new person must pass the same checks as at Review in progress.
- **Reason:** there is no active review to hand over, and the finished attempt records who wrote the findings.
- A case with no reviewer in corrections (from before this change) can't be assigned one there. It goes to Pending review on resubmission, where Assign works.

### D5: The Workload lists the case but does not count it
- **Choice:** `workloadRows` adds an uncounted entry to the reviewer's row, "Reviewer, waiting for corrections", with Open and Reassign. It adds nothing to Review, Open or Stalled. A person who lacks `review` but holds such a case still gets a row, so it can be reassigned.
- **Reason:** the work is the preparer's, but without the entry an admin could not reach Reassign.
- **Alternatives:** count it as Review. Rejected: the volunteer has nothing to do, and the "least busy" order would be wrong.

### D6: The withdrawal notice has its own sentence for corrections
- **Choice:** at `corrections_required`, `act_withdraw` stores "The client withdrew the application during corrections: tell the preparer to stop work." Follow-ups then names the preparer.
- **Reason:** the case is closed by then, and nothing else on the list row says which stage it was in.
- **Alternatives:** clear the reviewer when a case in corrections is withdrawn. Rejected: #162 gives a closed case's last reviewer read-only access.

### D7: The screen follows the same rule
- **Choice:** `canSeeContact` keeps deciding who sees the phone. A new `canEditCase(record, person)` beside it decides who can edit, and `canLabelCase` uses it. The reviewer sees disabled controls with one reason: "The preparer is making corrections. You can read this case; it comes back to you when they finish."
- The confirmation after a resubmit becomes "The corrections are recorded, and the case is back in review.", which is true in both outcomes.

### D8: Nothing else needs code
- `open_work` already counts the kept reviewer, so removal, Deactivate and role changes are refused with `OPEN_WORK`. A save that unticks the Reviewer role during corrections is one of these. Start next season refuses every open case. The board's tab follows the stage. Each gets a test, not a change.

## Risks / Trade-offs

- [Risk] A busy reviewer holds up a corrected case that anyone could have claimed → Mitigation: an admin can reassign the reviewer during corrections or review, and the Workload lists both.
- [Risk] A place that reads `reviewer_id` was missed → Mitigation: the plan's search list covers every reader in `src/` and the migrations; the catalog guard fails for a new function that assigns work.
- [Trade-off] A volunteer with a case in corrections can't be removed from the roster until it is reassigned. Accepted: that is how a case under review works today.

## Migration Plan

1. Migration 074 (number taken from `main` when the PR opens) re-creates seven functions and adds one. It changes no rows.
2. Apply it to the hosted database, then merge and deploy the site. Between the two, the old site works: it shows the kept reviewer, and its edit buttons are refused by the database. The old site also names the reviewer, not the preparer, when a client withdraws during corrections, and its Workload does not list the kept reviewer's case. The new site puts both right, so keep the time between the two short.
3. Rollback: a new migration that restores the earlier functions. Cases that kept a reviewer in corrections need no repair, because the old `hand_to_review` clears it.

Accept when: `npm test`, the database job, the sign-in job and both story legs pass in CI on the PR's commit.

## Open Questions

None.
