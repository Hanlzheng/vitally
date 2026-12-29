# Keep the reviewer through corrections: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A reviewer who asks for corrections stays on the case, reads it without editing it, and gets it back when the preparer resubmits.

**Architecture:** One migration re-creates seven functions and adds `vitally_private.reads_only`, which `works_on_case` and the two contact RPCs share. The browser gets a matching `canEditCase`, and the Workload lists the case, uncounted, in the reviewer's row.

**Tech Stack:** Postgres/PL/pgSQL (hand-written Supabase migrations), vanilla ES modules, Node `node:test`, Playwright.

**Spec:** `openspec/changes/keep-reviewer-through-corrections/`: `design.md` (D1–D8 and the stage table) and `specs/`.

## Global Constraints

- **Never edit an applied migration.** The new file is `supabase/migrations/074_keep_reviewer_through_corrections.sql`. First run `git fetch`, `git ls-tree --name-only origin/main supabase/migrations/ | tail -3` and `gh pr list --state open`. If 074 is taken, use the next free number everywhere and say so.
- **Start each re-created function from its latest definition:** `works_on_case` 013, `act_request_corrections` 006, `act_resubmit_review` 033, `act_assign_case` and `act_withdraw` 066, `vitally_log_contact` and `vitally_edit_contact` 045. Check with `grep -ln "function .*<name>(" supabase/migrations/*.sql | tail -1`. Mark every added or changed line `-- 074`.
- **Same signatures and grants.** `tests/support/rpc-signatures.mjs` and the RPC count do not change.
- **The migration changes no rows.**
- **Fictional data only.** Staff screens stay English. No client text changes.
- **Never start Docker or a local Supabase stack.** No `supabase start`, `db:migrate:test`, `test:database` or `test:browser` on this machine. Database tests run with `gh workflow run database-quick.yml --ref <branch> -f files="<files>"` on the pushed branch.
- **No hanging commands.** Give every command a timeout. Watch a run with `timeout 1800 gh run watch <id> --exit-status`. On failure read `gh run view <id> --log-failed` before changing anything or running again. If a command needs approval, stop and report BLOCKED.
- **Removing a test** needs the code it covered to be gone. Here the behaviour changes, so convert tests instead.
- Commit on the change branch. Never merge.

## Review Focus

1. **An admin unticks the Reviewer role while the case is in corrections:** the save is refused with `OPEN_WORK`. If a reviewer lacks the role or clearance anyway, the preparer's resubmission still works and lands in Pending review. Task 1.
2. **A reply is lost and the retry arrives after the stage moved:** the stored result comes back, for a label change and for a resubmission. Task 1.
3. **A reviewer who also has the Admin role:** they keep every edit during corrections, in the database (Task 1) and on the page (Task 2).
4. **The client withdraws during corrections:** the office is told to stop the preparer, not the reviewer. Tasks 1 and 3.
5. **The reviewer has a half-typed contact when they ask for corrections in another window:** the form goes away without an error, and the database refuses it if it is sent. Tasks 1 and 2.

---

### Task 1: The database keeps the reviewer

**Files:**
- Create: `supabase/migrations/074_keep_reviewer_through_corrections.sql`
- Modify: `tests/database-review.mjs`, `tests/database-workload.mjs`, `tests/database-volunteer-roster.mjs`, `tests/database-clearance.mjs` (list at about 1213), `tests/database-catalog.mjs` (`LOCKED` and `NOT_GIVING`, about 378–400), `tests/database-hold.mjs` (about 528), `tests/database-seed.mjs` (about 458), `tests/database-shaded.mjs` and any other database test that claims a review after `RESUBMIT_REVIEW`

**Interfaces:**
- Consumes: `lock_roster_entry(uuid,uuid)`, `cleared(uuid,uuid)`, `effective_capabilities(uuid,uuid)`, `hand_to_review(public.cases)`.
- Produces: `vitally_private.reads_only(p_case public.cases, p_person public.people) returns boolean`, `language sql stable security definer set search_path=''`, with execute revoked from public like its neighbours. `limit-case-visibility` extends it. Also the stored notice text `The client withdrew the application during corrections: tell the preparer to stop work.`, used by Task 3.

- [ ] **Step 1: Write the failing tests** in `tests/database-review.mjs`, in one new top-level `test("the reviewer keeps the case through corrections", …)` with its own fixture and these subtests, using the file's `correctedCase`, `PREPARER`, `REVIEWER`, `RESOLUTION`, `FINDINGS` and `rejected`:

```js
// "the reviewer is kept, and nobody can claim it"
const id = await correctedCase(f);
let staff = await f.readStaffCase(id);
assert.equal(staff.stage, "corrections_required");
assert.equal(staff.reviewerId, f.reviewerId);
await assert.rejects(f.act(riley.client, id, "CLAIM_REVIEW", {}), rejected("INVALID_TRANSITION"));

// "a resubmitted case goes back to the same reviewer"
await f.act(f.preparer, id, "RESUBMIT_REVIEW", { questionnaire: PREPARER, resolution: RESOLUTION });
staff = await f.readStaffCase(id);
assert.equal(staff.stage, "reviewing");
assert.equal(staff.reviewerId, f.reviewerId);
assert.equal(staff.preparationVersion, 2);
assert.deepEqual(
  staff.reviews.map((r) => [r.reviewerId, r.status, r.preparationVersion]),
  [[f.reviewerId, "corrections_requested", 1], [f.reviewerId, "active", 2]],
);
assert.equal(detailOf(staff, "RESUBMIT_REVIEW").reviewerPersonId, f.reviewerId);
await f.act(f.reviewer, id, "APPROVE_REVIEW", { questionnaire: REVIEWER });
```

  Further subtests, each with the same style of assertions:
  - "a second round comes back again": two rounds, then stage `reviewing`, version 3, statuses `corrections_requested`, `corrections_requested`, `active`.
  - "an uncleared reviewer, a reviewer without the role, a deactivated account and a participant each send it to Pending review": set the state up with `f.sql` on the roster entry, the account or `preparation_participants` (a roster save would be refused with `OPEN_WORK`), resubmit, then assert `review_ready`, `reviewer_id` null, no `active` review, `reviewerPersonId` null in the detail, and that Riley can claim it.
  - "a case in corrections with no reviewer goes to Pending review": set `reviewer_id=null` with `f.sql` first.
  - "the reviewer can't change a case in corrections": `UPDATE_CONTACT` `{bestContactNote:"after 5"}`, `RECORD_MATERIALS` `{received:["photo_id"]}`, `SET_DOCUMENT_CARD`, `SET_DOCUMENT_GROUP`, `vitally_set_case_label`, `vitally_log_contact` with `SAMPLE_CONTACT()`, and `vitally_edit_contact` on an entry they logged while reviewing. Each rejects with `FORBIDDEN`; `f.receiptsFor(actionId)` is empty; the row counts of `contact_log`, `contact_log_versions`, `case_label_links`, `case_materials` and `case_document_cards` for the case are unchanged.
  - "the preparer and a reviewer with the Admin role still can": the preparer logs a contact and sets a label; a `f.staff({key, name, capabilities:["prepare","review","admin","followup"]})` reviewer does the same on their own case in corrections.
  - "a lost reply returns the stored result": the reviewer sets a label with action id A, asks for corrections, sends A again, and gets the same receipt with one label event. A resubmission sent twice with one action id returns the same receipt and leaves one `active` review.

- [ ] **Step 2: Workload, notice and open-work tests**
  - `tests/database-workload.mjs`: convert the "corrections" refusal at about line 171. Reassigning the held reviewer to Riley at `corrections_required` is accepted: `reviewer_id` is Riley, the stage is unchanged, no client message is added, the finished review still names the first reviewer, and after `RESUBMIT_REVIEW` the active review is Riley's. Add: no reviewer → `INVALID_TRANSITION`; a participant → `SELF_REVIEW`; an uncleared person → `INELIGIBLE`; the kept reviewer as preparer → `SELF_REVIEW`. In "reassign preparer during corrections" the final stage becomes `reviewing`.
  - `tests/database-hold.mjs`: withdrawing at `corrections_required` stores the corrections sentence; at `preparing` and `reviewing` the old one.
  - `tests/database-workload.mjs`: `open_work` for the kept reviewer returns `reviewing client <n>` during corrections, and removing them from the roster is refused with `OPEN_WORK`.
  - `tests/database-volunteer-roster.mjs`: "unticking the Reviewer role during corrections is refused": a site coordinator saves the kept reviewer without `reviewer`, and then with a change that ends their clearance; each is refused with `OPEN_WORK` and the detail `["reviewing client <n>"]`, no receipt is stored, and the roster entry and the case are unchanged.

- [ ] **Step 3: The guards**
  - `tests/database-catalog.mjs`: `LOCKED` gains `act_resubmit_review: ["act_resubmit_review", "vitally_private.cleared("]`; `NOT_GIVING` loses `act_request_corrections`.
  - `tests/database-clearance.mjs`: the list gains `act_resubmit_review` and loses `act_request_corrections`.

- [ ] **Step 4: Push and see the new tests fail**

Run: `gh workflow run database-quick.yml --ref keep-reviewer-through-corrections -f files="tests/database-review.mjs tests/database-workload.mjs tests/database-catalog.mjs tests/database-clearance.mjs tests/database-hold.mjs tests/database-volunteer-roster.mjs"`
Expected: FAIL; the first failure is `reviewerId` null instead of the reviewer.

- [ ] **Step 5: Write the migration**
  - `reads_only`: true when the person's capabilities contain neither `admin` nor `followup`, `p_person.id is not distinct from p_case.reviewer_id`, the person id is not null, and `p_case.stage='corrections_required'`.
  - `works_on_case`: as 013, and `not reads_only(p_case,p_person)` for the preparer-or-reviewer half.
  - `act_request_corrections`: update only the stage.
  - `act_resubmit_review`: after `hand_to_review` and the questionnaire insert, when `p_case.reviewer_id` is not null, call `lock_roster_entry`, then test `cleared`, `'review'=any(effective_capabilities(…))` and non-participation. If all hold, set `stage='reviewing', reviewer_id=p_case.reviewer_id` and insert the `active` review with `v_version`. Add `reviewerPersonId` (or null) to the detail. The client message is unchanged.
  - `act_assign_case`: a held reviewer slot is allowed at `reviewing` and `corrections_required`. The active-review handover, with its `not found` refusal, runs only at `reviewing`.
  - `act_withdraw`: the corrections sentence when `p_case.stage='corrections_required'`.
  - `vitally_log_contact` and `vitally_edit_contact`: right after `contact_person`, raise `VT001` `FORBIDDEN` when `reads_only(v_case,v_person)`.

- [ ] **Step 6: Convert the tests that relied on the old hand-off.** Search `grep -n "RESUBMIT_REVIEW" -A8 tests/database*.mjs`. Where a second `CLAIM_REVIEW` follows, drop the claim. In "a second reviewer may take the redo", reassign the case to Riley during corrections, so it still proves a second reviewer can finish. In `tests/database-seed.mjs` the corrections case's `reviewer_id` is the Reviewer.

- [ ] **Step 7: Run all database files that changed** with the quick workflow. Expected: PASS.

- [ ] **Step 8: Commit** `feat: keep the reviewer through corrections (database)`

### Task 2: The case page is read-only for the reviewer

**Files:**
- Modify: `src/intake-catalogue.mjs` (beside `canSeeContact`, about 473), `src/case-labels.mjs` (`canLabelCase`), `src/staff-views.mjs` (`staffEligibility` about 415–430, `nextStep` about 1694, `contactItem` and `contactsPanel` about 2330–2405, and the other users of `seesContact`: 955, 1128, 1253, 1448), `src/app.mjs` (1477)
- Test: `tests/intake-catalogue.test.mjs`, `tests/case-labels.test.mjs`, `tests/staff-views.test.mjs`

**Interfaces:**
- Produces: `canEditCase(record, person): boolean` in `src/intake-catalogue.mjs`; `readsOnly(record, person): boolean` beside it, the mirror of `reads_only`; `CORRECTIONS_READ_ONLY` (string) exported from `src/staff-views.mjs`. `limit-case-visibility` extends `readsOnly`.

- [ ] **Step 1: Write the failing tests**

```js
test("canEditCase: the reviewer reads but does not edit during corrections", () => {
  const at = (stage) => ({ stage, preparerId: "p", reviewerId: "r" });
  const reviewer = { id: "r", capabilities: ["prepare", "review"] };
  assert.equal(canEditCase(at("reviewing"), reviewer), true);
  assert.equal(canEditCase(at("corrections_required"), reviewer), false);
  assert.equal(canSeeContact(at("corrections_required"), reviewer), true);
  assert.equal(canEditCase(at("corrections_required"), { id: "p", capabilities: ["prepare"] }), true);
  assert.equal(canEditCase(at("corrections_required"), { id: "r", capabilities: ["review", "admin"] }), true);
  assert.equal(canEditCase(at("preparing"), { id: "x", capabilities: ["prepare"] }), false);
});
```

  In `tests/case-labels.test.mjs`: `canLabelCase` is false for the reviewer at `corrections_required` and true for the preparer. In `tests/staff-views.test.mjs`: `staffEligibility` for that reviewer has `seesContact: true`, and `editContact`, `recordMaterials`, `markDocumentCard` and `moveDocumentCard` are each `{ allowed: false, reason: "The preparer is making corrections. You can read this case; it comes back to you when they finish." }`. `renderStaffCase` for them shows the findings, the sentence and the phone reveal, and matches neither `/data-case-action="(UPDATE_CONTACT|RECORD_MATERIALS|SET_DOCUMENT_CARD|SET_DOCUMENT_GROUP|RESUBMIT_REVIEW)"/` nor `/toggle-contact-edit/` nor the Log contact form (`contact-new`). The same page for the reviewer with `admin` has the Log contact form.

- [ ] **Step 2: Run** `npm test`. Expected: FAIL, `canEditCase is not defined`.
- [ ] **Step 3: Implement.** `staffEligibility` keeps `seesContact` for display and uses `canEditCase` for the four edit rights, giving `CORRECTIONS_READ_ONLY` as the reason when `readsOnly`. `contactsPanel` shows `explain({allowed:false, reason: CORRECTIONS_READ_ONLY})` in place of the form, and `contactItem` offers no Edit. In `nextStep`, the reviewer at `corrections_required` reads the sentence instead of the preparer's reason. The toast for `RESUBMIT_REVIEW` becomes "The corrections are recorded, and the case is back in review.".
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: the case page is read-only for the reviewer during corrections`

### Task 3: Workload and the withdrawal notice

**Files:**
- Modify: `src/volunteer-workload.mjs` (`workloadRows`), `src/workload-views.mjs` (`volunteerRows`), `src/domain.mjs` (beside `TRANSMIT_NOTICE_REASON`), `src/office-views.mjs` (about 284)
- Test: `tests/volunteer-workload.test.mjs`, `tests/workload-views.test.mjs`, `tests/office-views.test.mjs`

**Interfaces:**
- Consumes: Task 1's stored sentence.
- Produces: a `workloadRows` entry `{ record, slot: "reviewer", stalled: false, roleRemoved, waiting: true }` for a case in corrections; `CORRECTIONS_NOTICE_REASON` exported from `src/domain.mjs`.

- [ ] **Step 1: Write the failing tests**
  - "Corrections count for the preparer only": Alex's row is `preparing 1, review 0, open 1`; Morgan's is `preparing 0, review 0, open 0, stalled 0`, with one case whose `waiting` is true, even when the case's last activity was 9 days ago.
  - "A former reviewer with a case in corrections keeps a tagged row": roles `["greeter"]`, `roleRemoved: true`, `open: 0`. The same for a holder who is not on the roster.
  - Workload view: the expanded row reads "Reviewer, waiting for corrections" after the Open cases, with `data-action="open-assign"` and `data-slot="reviewer"`.
  - Office view, in "Withdrawn row": a closed record with both names and `withdrawalNoticeReason: CORRECTIONS_NOTICE_REASON` reads "The client withdrew; tell Alex Rivera to stop work."; with the old sentence and a reviewer it reads the reviewer's name. Both for a list row and for an opened case with `followups`.
- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** A row with no capability is dropped only when `row.cases` is empty. The people who are not on the roster are collected for the waiting entries too.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: Workload lists a reviewer's case in corrections; the notice names the preparer`

### Task 4: Story, documentation and the full run

**Files:**
- Modify: `tests/browser.mjs` (about 3091–3155 and any later phase that claims after a resubmit), `tests/fixtures/confirm-dialogs.json` if a listed text changed, `docs/developer/database.md` (migration list, state diagram about 923, action table 1044–1045 and 1063, notice about 969), `docs/setup.md` (194)

- [ ] **Step 1: Change the story.** After `REQUEST_CORRECTIONS`, on the reviewer's page: wait for "The preparer is making corrections.", assert the Contacts tab has no Log contact form, and take the phase's screenshot. The preparer's resubmit expects the badge "Review in progress". Replace the reviewer's second `CLAIM_REVIEW` with: wait for the badge "Review in progress" and the Approve button, with no `[data-case-action="CLAIM_REVIEW"]` on the page.
- [ ] **Step 2: Update the documents.** The state diagram gets `corrections_required --> reviewing: RESUBMIT_REVIEW` and keeps `corrections_required --> review_ready` labelled "RESUBMIT_REVIEW, no eligible reviewer". Add the stage table from `design.md` under the action table. `docs/setup.md`: the Reviewer is still the corrections case's reviewer.
- [ ] **Step 3: Run** `npm test`, `npm run build:hant -- --check`, `npx openspec validate --all`. Expected: PASS.
- [ ] **Step 4: Commit and push,** then `gh workflow run ci.yml --ref keep-reviewer-through-corrections`. Expected: `checks`, `database`, `sign-in` and both `story` legs pass on that commit. Report a job that passed only on a re-run. Open the story's screenshots and look at them.
