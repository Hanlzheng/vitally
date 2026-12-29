## Why

When a reviewer asks for corrections, ViTally clears them from the case. After the preparer resubmits, the case waits for anyone to claim it, so the person who wrote the findings may never check them. Issue #162 will soon show volunteers only their own cases, and then that reviewer would lose sight of the case altogether. Keeping the reviewer through corrections fixes both, and lets #162 use one plain rule: the case's current preparer or current reviewer.

## What Changes

**The reviewer during corrections**
- From: Ask for corrections clears the case's reviewer.
- To: the reviewer stays on the case and can read it, but can't change anything on it until it comes back.
- Reason: the person who wrote the findings should see them through.
- Impact: non-breaking for stored data; reviewers keep a case they used to lose.

**Resubmitting**
- From: the case goes to Pending review, and any eligible reviewer claims it.
- To: it goes straight to Review in progress with the same reviewer, on a new review of the new version. If there is no reviewer, or they are no longer cleared, active or able to review, it goes to Pending review as today.
- Reason: no second claim, and no other reviewer in between.
- Impact: the stage after `RESUBMIT_REVIEW` changes from `review_ready` to `reviewing` in the usual case.

**Read-only in the database**
- From: a case's reviewer can edit its labels, contact details, materials and document cards at any open stage, and log contacts.
- To: during corrections the database refuses all of these from the reviewer with `FORBIDDEN`, unless they also hold office access (`admin` or `followup`).
- Reason: the case is in the preparer's hands.
- Impact: `vitally_log_contact`, `vitally_edit_contact`, `vitally_set_case_label` and four case actions refuse one more person at one stage.

**Reassigning the reviewer**
- From: an admin can reassign the reviewer only at Review in progress.
- To: also at Corrections in progress. The reviewer's Workload row lists the case so there is somewhere to do it.
- Reason: a kept reviewer may become unavailable.
- Impact: `ASSIGN_CASE` accepts one more stage. The Workload's numbers stay the same.

**The withdrawal notice**
- From: it names the reviewer when there is one, otherwise the preparer.
- To: during corrections it names the preparer, as the spec already says.
- Reason: a kept reviewer would otherwise be named instead.
- Impact: one new stored sentence for the notice.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `review-and-corrections`: the reviewer stays through corrections, what each person can still do there, and where a resubmitted case goes.
- `case-lifecycle`: the Resubmit move, and the withdrawal notice during corrections.
- `staff-case-work`: another reviewer can claim a case only when it is waiting with no reviewer; the contact log refuses the reviewer during corrections.
- `volunteer-workload`: reassigning the reviewer during corrections, and listing the case in the reviewer's row.
- `volunteer-clearance`: the list of functions that assign work.
- `case-labels`: the reviewer can't change labels during corrections.
- `local-seed-data`: the seeded corrections case keeps its reviewer.

## Impact

- **Database:** one migration, planned as 074. The number is taken from `main` when the PR opens. No table, policy, RPC signature or Realtime change.
- **Browser:** `src/staff-views.mjs`, `src/case-labels.mjs`, `src/intake-catalogue.mjs`, `src/volunteer-workload.mjs`, `src/workload-views.mjs`, `src/office-views.mjs`, `src/domain.mjs`, `src/app.mjs`.
- **Client:** no wording change. After a resubmit the client sees Review in progress sooner.
- **Docs and tests:** `docs/developer/database.md`, `docs/setup.md`; the review, workload, clearance, catalog, seed and browser-story tests.
- **Follow-up:** `limit-case-visibility` (#162) builds on this change and must merge after it.
