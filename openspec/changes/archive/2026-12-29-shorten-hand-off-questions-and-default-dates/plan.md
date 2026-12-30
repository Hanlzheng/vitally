# Shorter Hand-off Questions and Default Dates: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The preparer and reviewer hand-off forms get shorter labels, and the go-over date and the debit dates start filled in.

**Architecture:** Both dates are drawn into the inputs as their `value`, so the draft code already treats them as untouched. The payload builder stops counting a debit date alone as an answer, and "Clear this section" puts each box back to its drawn value. Labels change in the form, the read-only answers and the submission comparison together.

**Tech Stack:** Plain ES modules, `node:test`, Playwright (in CI).

**Spec:** [design.md](design.md), [specs/review-and-corrections/spec.md](specs/review-and-corrections/spec.md), [specs/case-lifecycle/spec.md](specs/case-lifecycle/spec.md)

## Global Constraints

- **Never start Docker or the local Supabase stack.** No `supabase start`, `test:database`, `test:auth-browser` or `test:browser` locally. The browser suites run in CI.
- Give every command a timeout. Never run a server in the foreground. Poll CI with a fixed limit (90 minutes). If something needs an approval, report BLOCKED.
- Never merge a pull request or deploy.
- Front end only: no migration, no RPC change, no change to a stored value, a payload key, or a refusal other than the five in Task 2.
- `tests/fixtures/confirm-dialogs.json` must not change. It holds the Return to signing… dialog, whose debit dates stay empty.
- Staff screens are English only, so `build:hant` isn't needed. Fictional data only.
- Do not edit `docs/superpowers/`, `openspec/changes/archive/` or `openspec/specs/`.
- Commit messages end with `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **An evening in New York:** the UTC date is already tomorrow. Both dates use New York's (Task 1).
2. **The last week of December:** the debit date falls in the next year (Task 1).
3. **Another window's save redraws the page after the reviewer changed the debit date:** the changed date stays (Task 1).
4. **"Clear this section" in the Return to signing… dialog:** its debit date becomes empty, not a week from today (Task 1, a box drawn empty).
5. **A reviewer clears a group and approves:** the date left in the cleared group stores nothing (Task 3, the story).

---

### Task 1: Starting dates

**Files:**
- Modify: `src/questionnaires.mjs` (imports, "Dates and small helpers", `group`)
- Modify: `src/form-values.mjs` (after `clearableFields`)
- Modify: `src/staff-views.mjs` (`exitGroup`, `reviewerForm`)
- Modify: `src/app.mjs` (`case "clear-exit-group"`)
- Test: `tests/questionnaires.test.mjs`, `tests/form-values.test.mjs`, `tests/staff-views.test.mjs`, `tests/shell.test.mjs`

**Interfaces:**
- Consumes: `nyToday(now)` and `addDays(date, n)` from `src/volunteer-schedule.mjs`.
- Produces: `debitDateDefault(now = Date.now()): string` in `questionnaires.mjs`; `clearField(field): void` in `form-values.mjs`; `exitGroup(title, prefix, { scope = "rev", fixedMethod = null, debitOn = "" })`.

- [ ] **Step 1: Write the failing payload tests** in `tests/questionnaires.test.mjs` (add `debitDateDefault` to the import)

```js
test("the debit date starts a week after New York's today", () => {
  assert.equal(debitDateDefault(Date.parse("2026-10-20T02:30:00Z")), "2026-10-26"); // still 10/19 in New York
  assert.equal(debitDateDefault(Date.parse("2026-10-20T04:30:00Z")), "2026-10-27");
  assert.equal(debitDateDefault(Date.parse("2026-10-28T16:00:00Z")), "2026-11-04"); // the clocks change on 11/1
  assert.equal(debitDateDefault(Date.parse("2026-12-29T15:00:00Z")), "2027-01-05");
});

test("a debit date alone is an empty Exit Form group", () => {
  assert.deepEqual(
    exitFormFrom({ "federal.debitOn": "2026-10-26", "state.debitOn": "2026-10-26", "local.SIT.debitOn": "2026-10-26" }),
    { federal: null, state: null, local: [] },
  );
  assert.throws(() => exitFormFrom({ "federal.debitOn": "2026-10-26", "federal.amount": "10" }), /Federal: choose E-file or Paper/);
});
```

- [ ] **Step 2: Write the failing field tests** in `tests/form-values.test.mjs` (add `clearField` to the import)

```js
test("Clear this section unticks a choice and puts a box back to what it was drawn with", () => {
  const choice = { type: "radio", checked: true, value: "owe" };
  const amount = { type: "text", value: "45.00", defaultValue: "" };
  const debit = { type: "date", value: "2026-11-30", defaultValue: "2026-10-26" };
  for (const field of [choice, amount, debit]) clearField(field);
  assert.equal(choice.checked, false);
  assert.equal(choice.value, "owe");
  assert.equal(amount.value, "");
  assert.equal(debit.value, "2026-10-26");
  assert.equal(textDraft(debit), null, "a cleared date is no draft");
});

test("a debit date the reviewer changed comes back after a redraw", () => {
  const typed = { type: "date", value: "2026-11-30", defaultValue: "2026-10-26" };
  const draft = textDraft(typed);
  assert.deepEqual(draft, { value: "2026-11-30" });
  const redrawn = { type: "date", value: "2026-10-26", defaultValue: "2026-10-26" };
  restoreDraft(redrawn, draft);
  assert.equal(redrawn.value, "2026-11-30");
});
```

- [ ] **Step 3: Write the failing form tests** in `tests/staff-views.test.mjs`, after "reviewer form prefills going over from the contact log". Import `restoreDraft`, `textDraft`, `holdsUnsavedInput` and `groupsToOpen` from `../src/form-values.mjs`, and `exitFormFrom` from `../src/questionnaires.mjs`.

```js
const LATE = Date.parse("2026-10-20T02:30:00Z"); // 10:30 PM on 10/19 in New York
const attr = (tag, name) => (tag.split(' ' + name + '="')[1] ?? "").split('"')[0];
const boxesOf = (html) =>
  [...html.matchAll(/<input\b[^>]*>/g)]
    .map(([tag]) => ({ id: attr(tag, "id"), name: attr(tag, "name"), type: attr(tag, "type"), value: attr(tag, "value"), defaultValue: attr(tag, "value") }))
    .filter((box) => !["radio", "checkbox"].includes(box.type));

test("with no go-over contact the date starts at New York's today, and nothing is answered", () => {
  const contacts = [contactEntry({ purpose: "request_documents" }), contactEntry({ outcome: "no_answer" })];
  for (const over of [{}, { contacts }]) {
    const html = stepFor({ ...REVIEWING, ...over }, MORGAN, { now: LATE });
    assert.deepEqual(checkedOf(html, "wentOver"), []);
    assert.deepEqual(checkedOf(html, "wentOverHow"), []);
    assert.match(html, /name="wentOverOn" type="date" value="2026-10-19"/);
  }
});

test("every debit date on the reviewer form starts a week from New York's today", () => {
  const html = stepFor(REVIEWING, MORGAN, { now: LATE });
  const dates = boxesOf(html).filter((box) => box.name.endsWith(".debitOn"));
  assert.deepEqual(dates.map((box) => box.value), Array(7).fill("2026-10-26"));
});

test("the starting dates are no unsaved input, open no group and send no group", () => {
  const html = stepFor(REVIEWING, MORGAN, { now: LATE });
  const boxes = boxesOf(html);
  const drafts = new Map(boxes.map((box) => [box.id, textDraft(box)]).filter(([, draft]) => draft !== null));
  assert.equal(holdsUnsavedInput(drafts), false);
  const groups = [...html.matchAll(/<details class="q-exit-group"[^]*?<\/details>/g)].map(([group]) => boxesOf(group).map((box) => box.id));
  assert.equal(groups.length, 7);
  assert.deepEqual(groupsToOpen(groups, drafts), []);
  const values = Object.fromEntries(boxes.map((box) => [box.name, box.value]));
  assert.equal(values["federal.debitOn"], "2026-10-26");
  assert.deepEqual(exitFormFrom(values), { federal: null, state: null, local: [] });
});
```

```js
// Logging a contact redraws the form (design D9). An untouched date holds no
// draft, so the redraw's date shows; a changed one is put back over it.
test("a go-over contact logged while the form is open replaces only an untouched date", () => {
  const goOver = (html) => boxesOf(html).find((box) => box.name === "wentOverOn");
  const open = goOver(stepFor(REVIEWING, MORGAN, { now: LATE }));
  assert.equal(open.value, "2026-10-19");
  assert.equal(textDraft(open), null);
  const logged = stepFor({ ...REVIEWING, contacts: [contactEntry()] }, MORGAN, { now: LATE });
  assert.equal(goOver(logged).value, "2026-10-17");
  assert.deepEqual(checkedOf(logged, "wentOver"), ["yes"]);
  assert.deepEqual(checkedOf(logged, "wentOverHow"), ["phone"]);
  const changed = goOver(logged);
  restoreDraft(changed, textDraft({ ...open, value: "2026-10-18" }));
  assert.equal(changed.value, "2026-10-18");
});
```

In "reviewer form prefills going over from the contact log", the case without a contact now expects `value="2026-10-19"` instead of `value=""`.

- [ ] **Step 4: Fix the source check** in `tests/shell.test.mjs` ("the Remarks preview is painted while typing…"). Its last line looks for `field.value = ""`, which leaves `app.mjs`. `indexOf` would then give -1 and the check would pass whatever the order. Replace that line with:

```js
  assert.ok(clear.indexOf("clearField(") > 0, "the fields are cleared");
  assert.ok(clear.indexOf("syncRemarksPreview(") > clear.indexOf("clearField("), "after the fields are cleared");
```

- [ ] **Step 5: Run the tests to see them fail**

Run: `node --test tests/questionnaires.test.mjs tests/form-values.test.mjs tests/staff-views.test.mjs tests/shell.test.mjs`
Expected: FAIL. `debitDateDefault` and `clearField` are not exported, so their files stop at the import. The form tests find empty dates.

- [ ] **Step 6: Implement `questionnaires.mjs`.** Add `debitDateDefault` under `todayIso`: New York's date plus seven calendar days. In `group`, leave `debitOn` out of the check for an empty group, with a comment saying why (the form draws a starting date, design D3). Do not change `GROUP_FIELDS`. Extend the file's header comment: it may also import `volunteer-schedule.mjs`.

- [ ] **Step 7: Implement `clearField` in `form-values.mjs`.** A radio or checkbox is unticked; any other field's `value` becomes `field.defaultValue ?? ""`. In `app.mjs`, the loop in `clear-exit-group` calls it for each field. Keep `forgetDrafts` and `syncRemarksPreview` after it as they are, and update the case's comment ("unticked, or back to what it was drawn with").

- [ ] **Step 8: Draw the dates in `staff-views.mjs`.** `exitGroup` puts its new `debitOn` option in the "Debit date" input. `reviewerForm` reads `ui.now ?? Date.now()` once and passes `{ debitOn: debitDateDefault(now) }` to all seven groups. `wentOverOn` is `prefill.wentOverOn ?? nyToday(now)`. Do not touch `src/admin-views.mjs`.

- [ ] **Step 9: Run the tests to see them pass**

Run: `node --test tests/questionnaires.test.mjs tests/form-values.test.mjs tests/staff-views.test.mjs tests/shell.test.mjs tests/confirm-dialogs.test.mjs tests/admin-views.test.mjs tests/case-actions.test.mjs tests/demo-fill.test.mjs`
Expected: PASS, with `tests/fixtures/confirm-dialogs.json` unchanged.

- [ ] **Step 10: Commit** the files above: `feat: the go-over date and the debit dates start filled in`

### Task 2: Labels

**Files:**
- Modify: `src/staff-views.mjs` (`preparerForm`, `reviewerForm`, `preparerRows`, `reviewerAnswers`), `src/questionnaires.mjs` (`SIGN_METHODS`, five refusals)
- Modify: `tests/staff-views.test.mjs`, `tests/questionnaires.test.mjs`, `tests/empty-states.test.mjs` (comment), `tests/fixtures/empty-states.json`

**Interfaces:**
- Consumes: `boxesOf` and `LATE` are Task 1's test helpers; not needed here.
- Produces: the label strings below. Field names, ids and stored values stay the same.

Form labels:

| Now | New |
|---|---|
| `Who confirmed the intake information with the preparer?` | `Intake confirmed by` |
| `Name, if someone else confirmed it` | `Name` |
| `How did they confirm it?` | `Way of interviewing` |
| `I have completed the shaded parts of the 13614-C.` | `Shaded area of the 13614-C completed` |
| `Filing – PA State return: State Forgiveness set to Y.` | `PA State return: State Forgiveness set to Y` |
| `Date the return was marked ready to review in TaxSlayer (TSO)` | `Date ready for review in TaxSlayer` |
| `Date the return was marked completed in TaxSlayer (TSO)` | `Date completed in TaxSlayer` |
| `Did you go over the return with the taxpayer/spouse?` | `Went over the return?` |
| `Date you went over it` | `Date` |
| `How will the client sign Form 8879?` | `Way to sign Form 8879` |

In `SIGN_METHODS`, `portal`'s label becomes `E-sign`.

Read-only answers and the comparison (`preparerRows`, `reviewerAnswers`):

| Now | New |
|---|---|
| `Confirmed the intake` | `Intake confirmed by` |
| `How it was confirmed` | `Way of interviewing` |
| `Shaded parts of the 13614-C completed` | `Shaded area of the 13614-C completed` |
| `State Forgiveness set to Y` | `PA State return: State Forgiveness set to Y` |
| `Ready for review in TaxSlayer on` | `Date ready for review in TaxSlayer` |
| `Completed in TaxSlayer on` | `Date completed in TaxSlayer` |
| `Went over the return with the client` | `Went over the return` |
| `Form 8879 signing` | `Way to sign Form 8879` |

`PA forgiveness` stays in the read-only answers.

Refusals in `questionnaires.mjs`; every other one stays:

| Now | New |
|---|---|
| `Choose who confirmed the return.` | `Choose who confirmed the intake.` |
| `Enter the name of the person who confirmed the return.` | `Enter the name of the person who confirmed the intake.` |
| `Choose how the return was confirmed.` | `Choose the way of interviewing.` |
| `Tick that the shaded parts of the return are completed.` | `Tick that the shaded area of the 13614-C is completed.` |
| `Say whether you went over the return with the client.` | `Say whether you went over the return.` |

- [ ] **Step 1: Write the failing tests.** In `tests/staff-views.test.mjs`:

```js
test("both hand-off forms ask in short labels", () => {
  const prep = stepFor({ stage: "preparing" }, ALEX);
  for (const legend of ["Intake confirmed by", "Way of interviewing"]) assert.ok(prep.includes("<legend>" + legend + "</legend>"), legend);
  assert.match(prep, /<span>Shaded area of the 13614-C completed<\/span>/);
  assert.match(prep, /<span>PA State return: State Forgiveness set to Y<\/span>/);
  assert.ok(prep.includes("Date ready for review in TaxSlayer"));
  assert.doesNotMatch(prep, /\(TSO\)|if someone else confirmed it/);
  const rev = stepFor({ ...REVIEWING, answers: { service: "online" } }, MORGAN);
  for (const legend of ["Went over the return?", "How", "Way to sign Form 8879", "PA forgiveness (Schedule SP)"])
    assert.ok(rev.includes("<legend>" + legend + "</legend>"), legend);
  assert.match(rev, /name="signMethod" value="portal" checked><span>E-sign<\/span>/);
  assert.ok(rev.includes("Date completed in TaxSlayer"));
  assert.doesNotMatch(rev, /\(TSO\)|Date you went over it|Customer Portal/);
});
```

Add to `tests/questionnaires.test.mjs`:

```js
test("a refusal names its question in the form's words", () => {
  const says = (build, message) => assert.throws(build, (error) => invalid(error) && error.message === message, message);
  const prep = (over) => () => preparerQuestionnaire({ ...PREPARER_FORM, ...over });
  says(prep({ confirmedBy: "" }), "Choose who confirmed the intake.");
  says(prep({ confirmedBy: "other" }), "Enter the name of the person who confirmed the intake.");
  says(prep({ confirmedMethod: "" }), "Choose the way of interviewing.");
  says(prep({ shadedPartsCompleted: "" }), "Tick that the shaded area of the 13614-C is completed.");
  says(() => reviewerQuestionnaire({ ...REVIEWER_FORM, wentOver: "" }, "online"), "Say whether you went over the return.");
});
```

- [ ] **Step 2: Update the existing assertions** in `tests/staff-views.test.mjs` to the new read-only labels: "the ready-for-review date is marked Changed only when it differs", "Review in progress shows previous and current with changes marked", "questionnaire dates on staff screens read MM/DD/YYYY" and "review panel shows answers per version". In the last one, also assert `/<span>Way to sign Form 8879<\/span><strong>E-sign<\/strong>/`.

- [ ] **Step 3: Run it to see it fail**

Run: `node --test tests/staff-views.test.mjs tests/questionnaires.test.mjs`
Expected: FAIL in the two new tests and the four updated ones.

- [ ] **Step 4: Change the labels and the five refusals** in the two source files.

- [ ] **Step 5: Update the fixture.** In `tests/fixtures/empty-states.json`, replace the six preparer labels by exact text, changing nothing else. Do not regenerate the file. In `tests/empty-states.test.mjs`, the comment that names "Name, if someone else confirmed it" now says "Name", and gains a sentence: the preparer form's labels were shortened on purpose (change shorten-hand-off-questions-and-default-dates).

- [ ] **Step 6: Search for leftovers**

Run: `git grep -nE "Who confirmed the intake information with|if someone else confirmed|How did they confirm|the shaded parts of the 13614|Filing – PA State|\(TSO\)|Did you go over the return|Date you went over it|How will the client sign Form|E-sign in the TaxSlayer|Confirmed the intake|How it was confirmed|Form 8879 signing|confirmed the return|how the return was confirmed|shaded parts of the return|Went over the return with|whether you went over the return with" -- src tests`
Expected: only the two `assert.doesNotMatch` lines of Step 1's test.

- [ ] **Step 7: Run all unit tests**

Run: `npm test`
Expected: PASS.

- [ ] **Step 8: Commit** the files above: `feat: shorter labels on the preparer and reviewer forms`

### Task 3: Story and docs

**Files:**
- Modify: `tests/browser.mjs` (the phase that approves version 2, after the `placement` assertion)
- Modify: `docs/demo-script.md` (steps 6 and 8), `docs/developer/frontend.md` ("The questionnaires")

**Interfaces:**
- Consumes: the starting dates of Task 1. `nowInput`, `fillReviewer`, `fieldIdOf` and `radioId` exist in `tests/browser.mjs`. Import `addDays` from `../src/volunteer-schedule.mjs`.

- [ ] **Step 1: Add the story's checks** right after `assert.deepEqual(placement, …)`

```js
      // The go-over date starts at today and each debit date a week later, both
      // in New York. They open no group, and Clear puts a changed one back.
      const nyDay = nowInput().slice(0, 10);
      const debitDay = addDays(nyDay, 7);
      assert.equal(await staff.locator(fieldIdOf("rev", "wentOverOn")).inputValue(), nyDay);
      assert.deepEqual(
        await staff.locator('[id^="field-rev-"][id$=".debitOn"]').evaluateAll((boxes) => boxes.map((box) => box.value)),
        Array(7).fill(debitDay),
      );
      assert.equal(await staff.locator("details.q-exit-group[open]").count(), 0, "a starting date opened an Exit Form group");
      await fillReviewer(staff, {
        exit: { "local.EET": { result: "owe", oweBy: "direct_debit", debitOn: addDays(nyDay, 30) } },
      });
      await staff.locator('[data-action="clear-exit-group"][data-group="local.EET"]').click({ timeout: CLICK_MS });
      assert.equal(await staff.locator(fieldIdOf("rev", "local.EET.debitOn")).inputValue(), debitDay);
      assert.equal(await staff.locator(radioId("rev", "local.EET.result", "owe")).isChecked(), false);
```

- [ ] **Step 2: Check what the approval stored.** After `assert.equal(answered.exit_form.state, null)` add:

```js
      assert.deepEqual(answered.exit_form.local.map((entry) => entry.type), ["SIT"], "a cleared or untouched group was stored");
```

- [ ] **Step 3: Check the syntax**

Run: `node --check tests/browser.mjs`
Expected: no output. The story itself runs in CI (Task 4).

- [ ] **Step 4: Update `docs/demo-script.md`.** Step 6: *Intake confirmed by* (Client), *Way of interviewing* (Phone), tick "Shaded area of the 13614-C completed" and the State Forgiveness line, keep today's date. Step 8: *Went over the return?* **Yes** (the date is today's already; choose how), *Way to sign Form 8879* **E-sign**. Leave step 9's client message as it is.

- [ ] **Step 5: Update `docs/developer/frontend.md`**, "The questionnaires". Say that the go-over date and the debit dates are drawn as the inputs' values, so they are no drafts; that `group()` ignores a debit date alone; that "Clear this section" (`clearField`) puts each box back to its drawn value; and that Return to signing…, which shares `exitGroup`, draws its debit dates empty. Correct the sentence that says the section is "emptied in place".

- [ ] **Step 6: Commit:** `test: the story checks the starting dates; docs`

### Task 4: Checks

**Files:** none, unless a check fails.

- [ ] **Step 1:** Run `npm test` and `npx openspec validate --all`. Expected: both pass.
- [ ] **Step 2:** If PR #340 is in `main`, merge `origin/main` into this branch and run `npm test` again. If it isn't, report that and go on: the final CI run must come after that merge.
- [ ] **Step 3:** Push the branch and run `gh workflow run ci.yml --ref shorten-hand-off-questions-and-default-dates`. Expected: `checks`, `sign-in` and both `story` legs pass. `database` runs too, though nothing here touches it.
- [ ] **Step 4:** Download the story's screenshots and look at both forms at desktop and phone width: no label wraps badly, and the dates show where they should. Keep the run's link for `verify.md`.
