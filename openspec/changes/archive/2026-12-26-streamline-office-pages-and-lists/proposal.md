## Why

My profile, Season settings, Post an update and the Roster take more room and more words than their few controls need, and Follow-ups and All cases turn into tall cards on a phone or a tablet. The hosted site is used for training, and nothing on it tells a visitor to use made-up information. Hailey approved the cleaner layout on 2026-12-25 and added to it on 2026-12-26.

## What Changes

**My profile, Season settings, Post an update**
- From: stacked wide cards with boxed controls
- To: labels at the left and controls as wide as their content; the form beside its preview; Season settings' three actions in one row
- Impact: non-breaking. The coverage numbers are no longer shown or changed on Season settings; they stay stored and the Schedule keeps using them

**Links in updates**
- From: a web address in a message is plain text
- To: an `https://` address is a link
- Impact: non-breaking; nothing stored changes

**Volunteers, Roster**
- From: labelled selects, coloured chips, "Signed in as" in each row
- To: filter menus, a small search, plain text, colour only where something needs attention
- Impact: non-breaking

**Follow-ups and All cases when the table doesn't fit**
- From: a card with a field name on each line
- To: the work board's compact rows
- Impact: non-breaking

**Finding a case**
- From: by client number or Application ID
- To: by name too
- Impact: non-breaking; it looks only at cases the window already holds

**Training banner**
- From: nothing
- To: a slim strip on every page while `public-config.json` says `"training": true`, turned on for govitally.org
- Impact: visible to everyone on the hosted site until the key is removed

**Draft forms on the case page**
- From: five buttons in a row, two with the same name
- To: a menu for each form, with its languages
- Impact: non-breaking; the client's summary page doesn't change

**Case page title, phone notes, tags**
- A long name no longer wraps to four lines beside Check in; notes say "select a number to see it"; the documents, hold and withdrawn tags look like the others.

## Capabilities

### New Capabilities
- `training-banner`: the strip that marks a training site

### Modified Capabilities
- `my-profile`: how the read-only records are worded
- `season-settings`: the site hours card, the row of actions and the last export line
- `season-export`, `season-rollover`: where their button is
- `posted-updates`: links in messages, the form's layout
- `volunteer-roster`: filter menus, plain text, where Add a volunteer is
- `sign-in-accounts`: "Signed in as" is in the drawer only
- `staff-page-layout`: compact Follow-ups and All cases, the Roster's menus, the case title
- `staff-case-work`: finding by name, revealing a phone by tapping, a menu for each draft form
- `draft-14446`: where staff find the draft
- `service-pause`: a paused window shows the training strip too
- `client-intake`: one scenario names the case page's Draft 13614-C menu

## Impact

Front end only: `src/` views, `app.mjs`, `controller.mjs`, `window-state.mjs`, `client-text.mjs` and its generated 繁體, `styles.css`, two small new modules, `landing/`, `public-config.json`, tests, browser suites and docs. No migration, RPC, Edge Function or dependency change.
