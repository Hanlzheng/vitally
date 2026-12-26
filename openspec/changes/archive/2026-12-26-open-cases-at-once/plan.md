# Open Cases at Once Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A press on a case shows its page at once, the last choice wins, and a case is read in about a quarter of the time.

**Architecture:** A small limiter module lets `supabase-store.mjs` run the reads after its checks together. The controller moves to the case page first, keeps the opening in `state.openingCase`, and lets only the current open write. A small view module draws the opening page.

**Tech Stack:** Vanilla ES modules returning HTML strings, node:test, Playwright, plain CSS.

**Spec:** `openspec/changes/open-cases-at-once/`: `specs/staff-case-work/spec.md` (what), `design.md` (how, D1 to D8), `brainstorm.md` (what was agreed)

## Global Constraints

- No file under `supabase/`, no new RPC, no dependency. Client screens and `src/client-text.mjs` do not change.
- Merges before UI cleanup Change 2: put new code in the two new modules, keep edits to `app.mjs`, `controller.mjs`, `views.mjs` and `styles.css` small, do not reformat or move other code, and do not touch `staff-views.mjs`. Never touch `D:/dev/vitally-ui-cleanup-2`.
- Exact words: "Opening…" (one ellipsis character) and "This case couldn't open."
- Results, errors, columns and access rules of `getCase` and `listCases` stay exactly the same. `READS_AT_ONCE` is 6.
- Never set `pointer-events` for the opening state.
- Reuse `caseTitle`, `unloadedLine`, `.loading-line` and `.sr-only`. Escape every value with `esc`.
- A changed test is renamed or converted. Remove one only when the code it covered is gone, and name that code in the commit body.
- Fictional data only. Never start Docker or Supabase: the `tests/browser*.mjs`, `tests/auth-browser.mjs` and `tests/database*.mjs` suites run in CI only. Put a timeout on every command and start no server in the foreground.
- Commit after each task, with the attribution line the session gives.

## Review Focus

1. Pressing Claim on row A, then opening case B before the claim is sent: A is claimed, B is not, and B stays open (Task 3).
2. A change to the case arrives while it is opening: the page ends on the changed case, and nothing flashes (Task 2).
3. The case fails to open, and the connection then returns by itself: the case shows and its error goes (Task 2).
4. The person tabs to the link back while the case loads: the keyboard is still there when it arrives (Task 5).
5. Signing out, or losing clearance, while a case is opening: the late answer shows nothing (Task 2).

---

### Task 1: Reads that run together

**Files:**
- Create: `src/read-together.mjs`, `tests/read-together.test.mjs`
- Modify: `src/supabase-store.mjs` (`readCaseLabels`, `listCases`, `getCase`)
- Test: `tests/store.test.mjs`

**Interfaces:**
- Produces: `READS_AT_ONCE = 6`; `createTogether(limit = READS_AT_ONCE) → together(reads)`, where `reads` is `{ name: () => Promise }` and the result is a promise of `{ name: value }`. All calls of one `together` share the limit.

- [ ] **Step 1: Write the failing tests** in `tests/read-together.test.mjs`. `gate()` is a local helper returning `{ promise, resolve, reject }`; `tick` awaits one `setImmediate`.

```js
test("reads overlap, never more than the limit, across calls", async () => {
  const together = createTogether(2);
  let live = 0, peak = 0;
  const read = (value) => async () => { peak = Math.max(peak, ++live); await tick(); live -= 1; return value; };
  const [a, b] = await Promise.all([
    together({ one: read(1), two: read(2), three: read(3) }),
    together({ four: read(4) }),
  ]);
  assert.deepEqual([a, b, peak], [{ one: 1, two: 2, three: 3 }, { four: 4 }, 2]);
});
test("the error is the one a read at a time would have met first", async () => {
  const first = gate(), second = gate();
  const run = createTogether()({ first: () => first.promise, second: () => second.promise });
  second.reject(new Error("second"));
  await tick();
  first.reject(new Error("first"));
  await assert.rejects(run, /first/);
});
test("a failed read frees its place and the others finish", async () => {
  const together = createTogether(1);
  let finished = false;
  await assert.rejects(together({ a: async () => { throw new Error("a"); }, b: async () => { finished = true; } }), /a/);
  await tick();
  assert.equal(finished, true);
  assert.deepEqual(await together({ c: async () => 3 }), { c: 3 });
});
test("a read that never answers holds one place only", async () => {
  const together = createTogether(2);
  const done = [];
  void together({ stuck: () => new Promise(() => {}), one: async () => done.push(1), two: async () => done.push(2), three: async () => done.push(3) });
  assert.deepEqual(await together({ other: async () => 4 }), { other: 4 });
  assert.deepEqual(done, [1, 2, 3]);
});
```

Also: a read that throws without returning a promise is a rejection; no unhandled rejection when two reads fail.

- [ ] **Step 2: Write the failing store tests** in `tests/store.test.mjs`. Give `fakeClient` an optional `onRead(table) → Promise<{error}|undefined>`, awaited in `then` before it answers; a returned `error` is the answer.
  - Staff `getCase` and `listCases`, with `onRead` counting live reads: the peak is 6.
  - The first tables read, in order: `memberships, cases, workspaces` for staff `getCase`; `memberships, workspaces, cases` for staff `listCases`; `memberships, cases` for an applicant's `getCase`. Each is answered before the next is asked for.
  - No membership, an absent case and a past season each reject as today, and no table after the failing check is read.
  - `documents` failing late with `42501` and `reviews` failing early with `PGRST301`: `getCase` rejects with `FORBIDDEN`.
  - `getCase` and `listCases` started together on one store: the peak is 6.
- [ ] **Step 3: Run** `node --test tests/read-together.test.mjs tests/store.test.mjs`. Expected: the new tests FAIL.
- [ ] **Step 4: Implement the module.** `READS_AT_ONCE` has a comment saying why it is six: PostgREST's default pool is 10 connections shared by every window, one case change makes every open staff window read the list, and browsers allow six requests to a host over HTTP/1.1.

```js
export function createTogether(limit = READS_AT_ONCE) {
  let running = 0;
  const waiting = [];
  const enter = () => (running < limit ? void (running += 1) : new Promise((go) => waiting.push(go)));
  const leave = () => { const next = waiting.shift(); if (next) next(); else running -= 1; };
  return async (reads) => {
    const started = Object.entries(reads).map(async ([name, read]) => {
      await enter();
      try { return [name, await read()]; }
      finally { leave(); }
    });
    for (const one of started) one.catch(() => {});
    const out = [];
    for (const one of started) out.push(await one); // today's order decides the error
    return Object.fromEntries(out);
  };
}
```

- [ ] **Step 5: Use it in the store.** One `together` in `createStore`. Keep every query, column list, comment and mapping. Names follow the mapper's parameters, in today's order. `readCaseLabels(ids)` becomes `labelReads(ids)`, returning the thunks `{ labelRows, labelLinks }` to spread, and a pure `labelsFrom(labelRows, labelLinks) → (caseId) => labels`. An applicant's `getCase` runs its five reads together.
- [ ] **Step 6: Run** the two files, then `npm test`. Expected: PASS, with no existing store test changed.
- [ ] **Step 7: Measure** with a throwaway script outside the repo: a fake client whose every read takes 100 ms, one staff `getCase` and one staff `listCases`. Before, on 805ec6c: 24 reads in 2.7 s and 12 in 1.4 s. Expected after: the same 24 and 12 reads in about 0.7 s and 0.5 s. Put both in the commit body and later in the PR.
- [ ] **Step 8: Commit** `A case and the case list are read six reads at a time`

### Task 2: The controller opens the page first

**Files:**
- Modify: `src/controller.mjs` (initial state, `clearSelection`, `loadSelected`, `navigate`, `selectCase`, `reconcileAnswers`, `getState`)
- Test: `tests/controller.test.mjs`

**Interfaces:**
- Produces: `state.openingCase: null | { id: string, status: "loading" | "failed" }`, copied by `getState`, never saved with the window. `selectCase(id, { navigate })` keeps its signature: it still rejects when the current open fails, and resolves without the case when a later choice replaced it.

- [ ] **Step 1: Write the failing tests.** `holdCase(store)` is a local helper that replaces `store.getCase` with one returning a promise per call, as `calls[n] = { id, resolve, reject }`. Staff window, cases `case-a` and `case-b`, opened from `office-cases` unless said.
  - **Slow:** right after the call, `screen` is `staff-case`, `openingCase` is `{ id: "case-a", status: "loading" }`, `savedCase` is `null`, `caseFrom` is `office-cases`, and the last render took focus. After the answer, `openingCase` is `null`, `savedCase.id` is `case-a`, and that render did not take focus.
  - **From an open case A to B:** `savedCase` and `draftAnswers` are empty at once.
  - **Second click:** A, navigate to the list, B; B answers, then A answers, then (another run) A rejects. B stays each time; `error` stays `null`; `errorCount` does not move; A's promise resolves.
  - **Going back:** `navigate("staff")` while loading, then an answer, and in another run a failure: `screen` is `staff`, `selectedCaseId`, `savedCase`, `openingCase` and `error` are `null`.
  - **In place:** `selectCase("case-a", { navigate: false })`, then `navigate("office-cases")`, then the answer: `savedCase.id` is `case-a`, the screen stays, and `openingCase` was never set.
  - **Failed:** reject with `OFFLINE`: the call rejects, `screen` is `staff-case`, status is `failed`, `retryable` is `true` and the message is the error's own. `retryLast()` shows `loading` again, then the case; `error` is `null`. Navigating away from the failed page clears `openingCase` and `selectedCaseId`.
  - **Failed, then a refresh that succeeds:** the case shows, `openingCase` and `error` are `null`, `retryable` is `false`.
  - **Gone:** `NOT_FOUND` returns to `office-cases` with the error, `retryable` false and nothing selected; to the home screen when `caseFrom` is `null`; and leaves the screen alone when the person has already left.
  - **Held case:** A loaded, back to the list, A again: `savedCase` is A at once and `openingCase` stays `null` in every render. A newer revision is applied. With a dirty draft (as in "remote refresh preserves unsaved answers", on `office-add-case`), `applyCase` keeps it. `OFFLINE` keeps the case with `retryable` true. `NOT_FOUND` returns to the list.
  - **Late refresh of A:** `store.handlers.onChange({ table: "documents", caseId: "case-a" })` with A's read held, then open B: A's answer and, in another run, its `NOT_FOUND`, change nothing.
  - **Change while opening:** `onChange` for A while A opens: no extra read until A lands, then exactly one more, whose newer revision shows.
  - **Sign-out and lost clearance while opening:** the late answer changes nothing.
  - **Client window:** the screen moves only after the read, as today, and `openingCase` is never set.
- [ ] **Step 2: Run** `node --test tests/controller.test.mjs`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** Beside `opening`: `let openRun = null`. `clearSelection` also sets `openRun = null` and `state.openingCase = null`. `selectCase`:

```js
async function selectCase(id, { navigate: move = true } = {}) {
  const from = state.screen;
  if (state.selectedCaseId !== id) state.caseTab = "overview";
  const held = state.savedCase?.id === id;
  if (!held) clearSelection();
  state.selectedCaseId = id;
  state.openMenu = null;
  // A staff window goes to the case page now; a client's waits for the stage.
  const run = { moves: move && staffWindow(), again: false };
  openRun = run;
  if (run.moves) {
    rememberCaseList(from);
    state.screen = "staff-case";
    state.error = null;
    dropLocalRetry();
    if (!held) state.openingCase = { id, status: "loading" };
  }
  persistSession();
  if (run.moves) show(true);
  let next;
  try {
    next = await store.getCase(id);
  } catch (error) {
    if (openRun !== run) return; // a later choice stands
    openRun = null;
    openFailed(error, id, run);
    throw error;
  }
  if (openRun !== run) return;
  openRun = null;
  state.openingCase = null;
  applyCase(next);
  noteConnected();
  if (!run.moves) {
    state.error = null;
    if (move) state.screen = next.stage === "draft" ? "intake" : "progress";
  }
  persistSession();
  show(move && !run.moves);
  if (run.again) await refreshOpened(); // a change arrived while it was being read
  void startScreeningIfDue();
}
```

  - `openFailed`: for a run that does not move, today's lines unchanged. For one that moves and `NOT_FOUND`: `clearSelection()`, then, if the screen is still `staff-case`, `caseFrom` when `screenAllowed`, else `homeScreen()`; `noteFailure(error)`; persist; `show(true)`. Otherwise: status `failed` when `openingCase` is set, then `noteLocalFailure(error, retry)` with `retry = () => selectCase(id).catch(() => {})`; keep `retry` in `openRetry`; persist.
  - `refreshOpened`: `loadSelected()`; on `NOT_FOUND` `forgetGoneCase()`, on another failure `noteFailure`; then `show()`. It never rejects.
  - `loadSelected`: when `openingCase?.status === "loading"`, set `openRun.again = true` and return. Otherwise note `opening` before the read and drop the answer or failure when it has moved. After applying, when `openingCase` is set (a failed open): clear it, and clear `error` and the retry only when `localRetry === openRetry`.
  - `reconcileAnswers`: return when `opening` moved during its read.
  - `navigate`, for a `screen` other than `staff-case`: `if (state.openingCase) clearSelection(); else if (openRun?.moves) openRun = null;`
- [ ] **Step 4: Run** `node --test tests/controller.test.mjs`. Expected: PASS. An existing test that asserts the old order of render or focus for a staff open is converted. Any other failure is a bug in this task.
- [ ] **Step 5: Commit** `A staff window goes to the case page before the case is read`

### Task 3: A row's action goes to the row's case

**Files:**
- Modify: `src/controller.mjs` (`runRowAction` beside `runAction`; `openAddCase`), `src/app.mjs` (`runCaseAction`, the `CASE_DIALOGS` openers)
- Test: `tests/controller.test.mjs`, `tests/browser.mjs` (Task 5)

**Interfaces:**
- Consumes: Task 2's `selectCase`, which resolves without the case when a later choice replaced it.
- Produces: `controller.runRowAction(caseId, type, payload) → Promise<{ receipt, stayed: boolean, name: string }>`. `name` is the row's client number and name as text ("#1044 Wei Chen"), or "" when no list has the case. It rejects as `dispatch` does, or as the read does.

- [ ] **Step 1: List the controls** with `rg -n "data-case-id" src` and `rg -n "selectCase\(" src`. Row controls that send a case action: Claim, Claim review and Send a reminder. Row controls that open a dialog: the `CASE_DIALOGS` openers and Log contact / Resolve. These carry their own ids already: `open-assign`, `toggle-case-label`, `logContact`, assistance items. Handle any other row control the same way as its kind, and list all of them in the report.
- [ ] **Step 2: Find out what `main` does.** In a throwaway script outside the repo, import `src/controller.mjs` from `D:/dev/VITA-Management-System-Demo` (805ec6c or later) with held reads, and repeat `app.mjs`'s own sequence for each kind, with A's and B's answers in both orders: (a) Claim on row A, then open B; (b) a dialog opener on row A, then open B, then the dialog's button. Record which case each envelope names, and what is on screen. The PR states this result.
- [ ] **Step 3: Write the failing tests**
  - Claim on A with A's read held, then `selectCase("case-b")`, then A's answer: one envelope, `caseId: "case-a"`, at A's read revision; `savedCase.id` stays `case-b`; `stayed` is `false` and `name` is A's. The same with B's answer first, and with B opened while the action itself is out.
  - The same for `REMIND`; and for a claim on a case this window already holds, followed by opening B.
  - Nothing else pressed: one envelope for A, `stayed` true. The held case, if another, is still held.
  - Going to another page instead of opening B: the envelope is sent, `stayed` is `false`.
  - A refused action after B opened: it rejects, `error.message` starts with "#1044 Wei Chen: ", B stays. After `OFFLINE`, `retryLast()` sends the same envelope, for A.
  - A's read fails: nothing is sent, the error is recorded once (named when they moved on), and it rejects.
  - A screening start is out for A: the row action waits for it and is sent for A even when B is opened meanwhile.
  - `runAction` with `{ caseId: "case-a" }` while B is held sends nothing.
  - `openAddCase({ caseId: "case-a" })` with A held back, then `selectCase("case-b")`: the screen stays `staff-case` with B.
- [ ] **Step 4: Implement the controller part.** `runRowAction`: check the type as `runAction` does; note the screen, `opening` and `openRun` at the press; take `name` from `state.cases`; wait for `screeningInFlight` when it is for this case; read the case with `store.getCase` without selecting it (use `savedCase` when it is this case after the wait); build the envelope with that revision; `dispatch` it. `stayed` compares the screen and the open with those at the press. In `openAddCase`, after its `selectCase`: `if (state.savedCase?.id !== caseId) return;`.
- [ ] **Step 5: Wire `app.mjs`.** In `runCaseAction`, a control with `data-case-id` goes through `runRowAction`, with its payload built before anything is awaited; it no longer calls `selectCase` first. On success: the `STAFF_NOTICES` message, with `${name}: ` in front when not `stayed`; then, for a claim that `stayed`, `selectCase(caseId)`, whose failure is already on its page. A `CASE_DIALOGS` opener passes `{ caseId }` of the case it is for as the dialog's context, from a row and from the case page alike, and `runCaseAction` passes `dialogContext.caseId` to `runAction` when a dialog is open. Check that no dialog body reads that context as something else.
- [ ] **Step 6: Run** `npm test`. Expected: PASS.
- [ ] **Step 7: Commit** `A row's action always goes to the row's case`

### Task 4: The opening page

**Files:**
- Create: `src/case-opening.mjs`, `tests/case-opening.test.mjs`
- Modify: `src/views.mjs` (`staffScreen`), `src/app.mjs` (one element, one line in `render`), `src/styles.css`
- Test: `tests/shell.test.mjs`

**Interfaces:**
- Consumes: `state.openingCase`, `state.cases`.
- Produces: `openingHeader(state) → { title } | { titleHtml }`, `openingBody(state) → html`, `openingStatus(state) → text`.

- [ ] **Step 1: Write the failing tests** in `tests/case-opening.test.mjs`

| State | Header | Body | Status |
|---|---|---|---|
| loading, in the list, "#1044", Wei Chen | `titleHtml: caseTitle(record)` | `.case-opening` with the spinner and "Opening…", no `role` | "Opening #1044 Wei Chen…" |
| loading, no name | contains "#1072" and "No name yet" | as above | "Opening #1072 No name yet…" |
| loading, not in the list | `title: "Opening…"` | an empty `.case-opening` | "Opening the case…" |
| failed, in the list | `titleHtml` | `unloadedLine("This case couldn't open.")`, no `.case-opening` | "" |
| failed, not in the list | `title: "This case couldn't open."` | "" | "" |
| `openingCase` null | not called | not called | "" |

  A name with HTML characters is escaped in the header and plain in the status.

  In `tests/shell.test.mjs`, `staffScreen` with `openingCase` set: the page has `#case-back` labelled from `caseFrom` ("All cases", "Volunteers", "Follow-ups", "Work board"), the check-in control when `canCheckIn`, the side menu, and no `.case-tabs`, `data-case-action`, `.staff-header` or `id="case-title"`. With `status: "failed"` and an error, `page` shows the problem banner once, with Try again when `retryable`. With `openingCase: null` and a `savedCase`, the case page is unchanged.
- [ ] **Step 2: Run** `node --test tests/case-opening.test.mjs tests/shell.test.mjs`. Expected: FAIL.
- [ ] **Step 3: Implement the module and the view.** In `staffScreen`, turn the existing `back` expression into a small function in the same scope, used by both branches, and add before the loaded case page: `if (screen === "staff-case" && state.openingCase) return frame(state, { ...openingHeader(state), back: … }, openingBody(state));`
- [ ] **Step 4: The status element in `app.mjs`.** Beside the toast host, once: a `div` with `id="case-opening-status"`, `class="sr-only"`, `role="status"`, after `root`. In `render`, after `root.innerHTML` is set: write `openingStatus(state)` to it only when the text differs. It is outside `#app`, so it is never inert.
- [ ] **Step 5: The pointer in `styles.css`,** after the `.btn.is-busy` rules: `body:has(.case-opening), body:has(.case-opening) * { cursor: progress !important; }`, with a comment that the presses still work.
- [ ] **Step 6: Run** the two files, then `npm test`. Expected: PASS.
- [ ] **Step 7: Commit** `The case page says it is opening`

### Task 5: Browser test, docs, and checks

**Files:**
- Modify: `tests/browser.mjs` (the test "a case page asks before dropping a half-typed note", after its step 5), `docs/developer/frontend.md`

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Add the steps** to that existing test, which already has a signed-in admin and a case; add a second case with `db.readyCase()`. It adds no sign-in and nothing to the story's time limit. Hold a case's read with `page.route` on `**/rest/v1/cases?*` for a GET whose `id` parameter is `eq.<caseId>`, as `holdRpc` does in the pause test; let every other request through. `waitForQuiet` waits for held reads, so wait on the page itself instead.
  1. Slow: press the row on All cases. Within `RENDER_MS`, with the read held: the row's number and name in `h1`, "Opening…", `#case-back` reads "All cases", no `.case-tabs` and no `[data-case-action]`, `#case-opening-status` holds the sentence, and the computed cursor of `#case-back` is `progress`.
  2. `capture(page, SHOTS, "case-opening")`, which shoots at 390 and 1280 px and measures the overflow at 390.
  3. Focus `#case-back`, release: the case arrives, `#case-back` still has the keyboard, the status is empty.
  4. Check in, or Check out, pressed on an opening page changes to the other.
  5. Claim, then open another: on the work board, hold A's read, press Claim on A, open B, release A. B stays, the message names A, and the database has A claimed and B not. Use a window that can claim, or give the admin's Cases side one unclaimed case.
  6. Going back: hold, open, press `#case-back`, release. All cases stays.
  7. Second click: hold A, open A, go back, open B, wait for B's `#case-reference`, release A. B stays.
  8. Failed: answer A's read with `route.abort()`. "This case couldn't open.", one alert with Try again, and `#case-back`. Stop aborting, press Try again: A opens. Allow this console error by the pattern the file uses for refused requests.
- [ ] **Step 2: Update `docs/developer/frontend.md`:** `openingCase` in the controller's state table; a short "Opening a case" part beside "The case page's header and Case details" (runs, late refreshes, the held case, failed and gone); the new modules in the module map; in "Live updates", that a change arriving while a case opens is read once after it; and six reads at once where the store is described. Correct any sentence that says the page changes after the read.
- [ ] **Step 3: Run** `npm test` and `npx openspec validate --all`. Expected: PASS.
- [ ] **Step 4: Commit** `Browser test and guide for opening a case`
- [ ] **Step 5: CI.** Push the branch and run `gh workflow run ci.yml --ref open-case-fast`, with a bounded wait. Expected: all five jobs pass. Read a failure's recorded errors before any re-run. If either story order goes over 900 s, stop and report its phase timings; its time on `main` was 759 s and 778 s.
- [ ] **Step 6: Review the screenshots** `case-opening-390.png` and `case-opening-1280.png` from the run's artifact, and keep them for the PR.

After Task 5, continue with lifecycle steps 6 to 9 of `CLAUDE.md`. The PR body carries the two screenshots, the times before and after, the test count before and after, the CI run, and a note to merge before UI cleanup Change 2. Nobody but Hailey or a reviewer merges it.
