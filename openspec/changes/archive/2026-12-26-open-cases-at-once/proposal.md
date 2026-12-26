## Why

A click on a case leaves staff on the list for 1 to 2 seconds with no sign that anything happened, so they click again or wonder whether it worked. The case page waits for 24 reads made one after another. Showing the page at once answers the click, and running the independent reads together shortens the wait itself. It should be in place before the February pilot, and before UI cleanup Change 2 touches the same files.

## What Changes

**Opening a case, on every staff screen that can open one**
- From: the list stays until the whole case has been read
- To: the case page shows at once with the client number and name the list has, the link back and "Opening…". A progress pointer shows and screen readers hear it, and nothing else on the page is blocked
- Impact: non-breaking

**Changing your mind**
- From: whichever answer arrives last decides the page
- To: the last choice wins. A late answer never replaces it, and data from the case opened before never shows

**A case that can't be read**
- From: the list stays, with an error and no way to try again
- To: the case page keeps the same error with Try again and the link back. A case that no longer exists for the person goes back to the list with the error

**Reads**
- From: 24 reads (a case) and 12 (the list), one at a time
- To: the access, case and season checks in order, then the others together, at most six at a time in one window
- Impact: same results, errors and access rules

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `staff-case-work`: opening a case shows its page at once; which choice wins; a failed or gone case; reopening the case already held; how a case and the list are read; where a past-season case that is opened leads

## Impact

Two new modules, `src/case-opening.mjs` and `src/read-together.mjs`. Small edits in `src/controller.mjs`, `views.mjs`, `app.mjs`, `styles.css` and `supabase-store.mjs`. Unit tests, one existing browser test and the front-end guide. `staff-views.mjs` is not touched. No migration, RPC, Edge Function, dependency or client-screen change.
