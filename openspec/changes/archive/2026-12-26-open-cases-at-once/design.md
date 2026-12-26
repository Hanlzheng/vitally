## Context

`selectCase` in `src/controller.mjs` awaits `store.getCase` and only then moves to `staff-case`. `getCase` awaits 24 reads in turn, and `listCases` 12. Two weaknesses matter once the page changes first:

- `selectCase` never checks whether a later choice was made while it waited.
- `loadSelected`, the live refresh, applies whatever it gets, so a late answer for case A can land after case B was selected.

UI cleanup Change 2 is planned in another worktree and will edit `views.mjs`, `controller.mjs`, `app.mjs`, `styles.css` and `staff-views.mjs`. This change should merge first.

A row's Claim has the same weakness from the other side: it opens the row's case in the background and then acts on "the open case".

## Goals / Non-Goals

**Goals:** the page answers a press at once; the last choice wins; nothing of an earlier case shows; a case and the list are read in a fraction of the time, with the same results and errors; small edits to shared files.

**Non-Goals:** client screens, a browser reload on a case page, a cache of recent cases, a database change, and the order of reads inside `loadData` or `refresh`.

## Decisions

### D1: An opening case is its own state
- **Choice:** `state.openingCase` is `null` or `{ id, status: "loading" | "failed" }`. While it is set, `savedCase` is `null`. The views read the title from `state.cases` by id.
- **Why:** every case action, dialog and form reads `savedCase`, so with none there is nothing to act on and nothing old to show.
- **Alternative:** put the list's record in `savedCase`. Rejected: it has no participants or reviews, and actions would run on it.

### D2: Each open is a run, and only the current run may write
- **Choice:** `selectCase` makes a run object and keeps it as `openRun`. After its await it stops, silently, when `openRun` is no longer that run. This covers failures too. `clearSelection` (another case, sign-out, lost clearance) ends the run. `navigate` to another page ends it only when the run was moving to the case page.
- **In-place reads** (`navigate: false`, for a dialog opened from a row): once the person has gone elsewhere, the answer or failure changes nothing on screen.
- **Consequence for callers:** a run that lost resolves without a case. The dialog openers and `openAddCase` go on to act, through `readInPlace`, which says whether the case is held and the person is still where they pressed. Row actions no longer use `selectCase` (D9).

### D3: A late refresh can't cross cases
- **Choice:** `loadSelected` notes the `opening` counter, which `clearSelection` moves, and drops an answer or a failure when it has moved. `reconcileAnswers`, the other read of the open case, does the same.
- **While a case is opening:** `loadSelected` does not read. It marks the run, and the run refreshes once after the case has landed, so a change that arrives mid-read is not lost and nothing flashes.
- **After a failed open:** a refresh that succeeds (focus, reconnect) shows the case and clears that failure.

### D4: Reopening the held case
- **Choice:** when `savedCase` is already the case, the page shows it at once with no `openingCase`. The read then goes through `applyCase`, exactly as a live refresh does, and redraws without moving focus.
- **Why:** the held case is a full read, and changes to it are already followed live while the window is on another page. `applyCase` keeps a dirty draft, and `app.mjs` puts back what was typed in the case page's forms. An action on a stale revision is refused by the database as today.

### D5: Failures
- **Gone (`NOT_FOUND`):** the selection is cleared and the window returns to `caseFrom`, the list the person came from, or home when there is none or it is not allowed, with today's error in the problem banner. Only when the window is still on the case page.
- **Anything else:** `openingCase.status` becomes `failed`. `noteLocalFailure` records the same error with a local retry that opens the case again. The problem banner already shows on a case page with no `savedCase`. The page adds "This case couldn't open.", as a list that didn't load does. After Dismiss, that line and the link back stay.
- **Paused or not cleared:** as today; those screens take over.

### D6: Six reads at once, in each window
- **Numbers:** opening a case starts 21 reads after its three checks, and the list 9. PostgREST documents a default pool of 10 connections and a 10-second wait for a free one, after which it answers with an error. Supabase documents 60 database connections on its Nano and Micro sizes. The hosted project's own pool size was not checked. The limit is one named constant, `READS_AT_ONCE`, whose comment gives this reason.
- **Is it a problem?** The total number of reads doesn't change; they arrive closer together. One person opening a case is no concern. The heavier case is a change to any case, which makes every open staff window read the list. With 20 windows that is 20 reads at a time today and would be 180 with no limit. Reads this small should still clear a pool of 10 well inside 10 seconds, but everyone else's presses would queue behind them, and a slow moment could turn into errors.
- **Choice:** one limiter for each store, so one window never has more than six of these reads running, across a case and the list. The access checks take a place too. A read that has not answered after 10 seconds gives its place up and goes on, so requests left hanging (a laptop waking on a dead connection) can't hold up every later read. The worst burst is then 120. Six is also what browsers allow to one host over HTTP/1.1, so it costs little.
- **Cost:** at 100 ms per read, a case takes about 0.7 s instead of about 0.4 s with no limit, and the list about 0.5 s. Today they take 2.7 s and 1.4 s.
- **Alternatives:** no limit (above); a limit for each call (a refresh and an open together would double it); waiting a moment to merge nearby list refreshes (worth doing if the list grows, but it changes when windows update; overlapping ones share a read, D8a).

### D7: Same error as one at a time
- **Choice:** `together({ name: () => read })` starts reads in the order written and awaits them in that order, so the earliest failing read in today's order is the one thrown. A failed or slow read holds only its own place among the six: the others still run and finish.
- `readCaseLabels` becomes two named reads and one pure join, so its reads take part.

### D8: The page while opening
- **Module:** `src/case-opening.mjs` holds the header, the body and the sentence for screen readers. `views.mjs` gains one branch, before the loaded case page, and shares the link back with it.
- **Screen readers:** a visually hidden `role="status"` element beside `#app`, made once and never redrawn, as the toast is. A status that is redrawn with the page is not reliably read out. The visible line therefore has no role of its own.
- **Pointer:** CSS only, `cursor: progress` on the page while `.case-opening` is in it. `pointer-events` is never touched, so every press works.
- **Focus:** the press moves focus to the page as any page change does. The arrival redraws without moving it, and the link back keeps its id on both pages.
- **Ids:** the opening title has no `id="case-title"`, so tests and code that wait for the loaded page can't mistake one for the other.

### D8a: A burst of re-reads shares its reads
- **Choice:** the open case is re-read one read at a time, and so is the list (`readInTurn`). Callers that ask while a read is out share one further read that starts after it. A case that was left is not read again. A re-read that hangs holds the next one up for 10 seconds at most.
- **Why:** one action writes several watched rows, and each event re-read the open case. With the shared limit those reads stood in front of the next case: with ten events, opening it took 4.9 s at 100 ms per read, against 2.6 s before this change. With one further read it takes 1.1 s.

### D9: A row's action carries its own case
- **Choice:** `runRowAction(caseId, type, payload)` in the controller takes the case from the pressed button. It reads that case for its current revision, without selecting it, and sends the envelope for it through `dispatch`. It answers `{ receipt, stayed, name }`: `stayed` is whether the person is still where they pressed. `app.mjs` opens a claimed case only when they stayed, and otherwise puts the case's number and name in front of the message. A failure is named the same way.
- **Why:** the case is fixed at the press, so nothing opened meanwhile can receive the action, and the action is still sent.
- **Dialogs:** a dialog opened for a case keeps that case's id in `dialogContext`, and its button passes it to `runAction`, which sends nothing for any other case.
- **Already safe:** Workload's Assign (it captures the case and its revision), Log contact, labels and help requests carry their own ids.
- **Alternative:** drop the action when another case was opened. Rejected by Hailey: a press must do what its button says.

## Risks / Trade-offs

- **A test or flow that relied on the list staying until the case is read** → unit tests that describe the old order are converted, not removed, and both story orders run in CI.
- **The sections of a case are read at slightly different moments** → already true today, over a longer time. A change in between arrives as a live refresh.
- **The hosted pool may be smaller than the documented default** → the limit is one constant, `READS_AT_ONCE`.
- **Change 2 conflicts** → new code sits in two new modules and `staff-views.mjs` is untouched.

## Migration Plan

Front end only. It goes live with the site when the PR merges. Rollback is a revert. Merge before UI cleanup Change 2, which then takes `main`.

## Open Questions

None that block. The hosted project's pool size can be read in the Supabase dashboard (owner: Hailey). It affects only the value of `READS_AT_ONCE`.
