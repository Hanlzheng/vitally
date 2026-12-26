## Context

The staff views are pure functions that return HTML; the controller holds state and `app.mjs` wires events. #329 added the filter menu (`menu.mjs`), the page header (`page-header.mjs`), the name helpers (`case-names.mjs`) and a compact layout for the work board made of container-query rules on the table's own markup. This change reuses them.

## Goals / Non-Goals

**Goals:** the approved layout on My profile, Season settings, Post an update and the Roster; one compact layout for the three case lists; finding a case by name; a training strip that can be turned on and off with one key.

**Non-Goals:** the Schedule (Change 3); a find box on All cases; any change to stored data, permissions, refusals or the database; matching 简体 names with 繁體 characters.

## Decisions

**D1. The training strip is drawn by the page renderer.** `src/training.mjs` turns the configuration into `state.training` and the state into the strip. `page()` puts it right after the skip link, also on the early return for paused screens. It is sticky at the top. Its height is a custom property, `--training-strip`, set on `:root` only when the strip is on the page (`:has`) and 0px otherwise. Everything that sticks or is fixed to the top of the window (the side menu, its button, the shaded editor, the Add a volunteer drawer) adds that property to its offset and takes it off its height. Text that would wrap at 320 px uses a smaller size, so the height holds. The landing page has its own HTML, so `landing.mjs` reads the same file and shows a strip that is in the page, hidden; a failed read leaves it hidden.

**D2. The coverage numbers travel as hidden inputs** in the site hours form, drawn from the settings the page read. The form keeps the revision its edit began at, so a colleague's change to the numbers is a `CONFLICT`, never an overwrite. `scheduleSettingsFromForm` and the save's payload do not change.

**D3. Links in messages.** `src/links.mjs` splits the raw text into addresses and the rest, escapes both, and only then builds the anchors. It accepts only ASCII characters that are legal in an address, which is what ends a link at Chinese text. The stored message is untouched.

**D4. `filterMenu` takes the action's name.** The Roster's items carry `set-volunteer-filter`; opening, keyboard, focus return and placement come from the shared handlers. Its Clear has its own keys and action.

**D5. The compact layout is one set of rules for three lists.** The rules move from `.staff-board` to shared class names that each list's table carries, with the list-specific parts (tabs on the board, needed text and waiting time in Follow-ups) kept beside them. Each list keeps its own width at which the table stops fitting. The work board must look the same before and after, pixel for pixel. The old card rules for Follow-ups and All cases go.

**D6. Name search** lives in `case-names.mjs` as `nameMatches(answers, query)`: NFKD, combining marks removed, lower case. Every word of the query must be part of the first or last name; a query with Chinese characters is compared without spaces against last + first and first + last, and against the same with only the Chinese characters of each part, for a name stored in both scripts. `matchesBoardSearch` tries the client number, then the name, then the Application ID for a query with a digit, a hyphen or at least four characters.

**D7. A searched name isn't persisted.** The window's saved state keeps `boardFilters.search` only when it is a client number, a whole Application ID (VT-XXXX-XXXX, with or without a digit, in any letter case), or a part of an ID with a digit in it. Those can't be a client's name. A part with no digit can, and so can anything else, so a reload forgets it. `window-state.mjs` checks this both when it writes and when it reads.

**D8. Tapping a masked phone** focuses it from the click handler too, because a touch browser may not focus a `span` on tap. The reveal stays CSS on focus.

**D9. The case title on a phone** is smaller, and the title and the check-in control share a wrapping row: when the name's natural width doesn't fit beside the control, the control moves under it and the name gets the full width.

**D10. The draft menus** use `menu.mjs` as it is; the items keep today's `view-draft` action and data. A browser lets a page open a tab only during the press, so the handler closes the menu and opens the tab in the same press, before it awaits anything.

## Risks / Trade-offs

- [The strip pushes a sticky or fixed element out of place] → the sweep checks the side menu's first and last items, its button and the strip at every width, open and closed.
- [Sharing the compact rules changes the work board] → pixel comparison of the work board before and after at every width.
- [Nobody can change the coverage numbers from the page] → the brief asks for it; the pull request says so.
- [A name search also finds an ID by chance] → short letter runs search names only.
- [The story is close to its 900 s limit] → its steps change selectors and words, with no new long steps; new behaviour is covered by unit tests and one short separate check.

## Migration Plan

Front end only, served from `main`. Merging turns the strip on for govitally.org. To turn it off, remove `"training": true` from `public-config.json`. To undo the rest, revert the merge.

## Open Questions

- The 繁體 wording of the strip is generated. Owner: Hailey, before merging. It affects only that one sentence.
