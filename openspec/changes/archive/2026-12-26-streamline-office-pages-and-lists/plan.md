# Office Pages and Lists Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put My profile, Season settings, Post an update and the Roster in the approved layout, make Follow-ups and All cases compact, find cases by name, and mark the training site, keeping every function.

**Architecture:** Two small new modules (`src/training.mjs`, `src/links.mjs`) and one name matcher; the rest changes existing pure renderers and moves the work board's compact CSS to shared classes. Actions, payloads and rules do not change.

**Tech Stack:** Vanilla ES modules returning HTML strings, node:test, Playwright, plain CSS with container queries.

**Spec:** `openspec/changes/streamline-office-pages-and-lists/`: `specs/` (what), `design.md` (how, D1–D9), `brainstorm.md` (the 33 functions to keep). The look: `D:/dev/ui-cleanup/ui-cleanup-preview.html`.

## Global Constraints

- Front end only: no file under `supabase/`, no new RPC, no dependency.
- Every function in `brainstorm.md` under "What the preview leaves out" stays, with its `data-action`, permission check, refusal text, and loading, failed and empty state.
- Escape every value with `esc`. A phone number is text only, never an attribute.
- Staff text is English. Client text is in `src/client-text.mjs` (English and 简体); run `npm run build:hant` after changing it. Landing text is in `landing/text.mjs`; run `npm run build:landing-text`.
- Reuse the `--vt-*` tokens. State is never shown by colour alone.
- 360, 390, 720, 1024, 1280 and 1920 px, side menu open and closed: nothing cut off, no sideways scroll. On a phone every control is at least 44 px tall.
- Tables that fit look the same as before, except the Roster.
- Every control that is redrawn has a stable id, so `describeFocus` finds it again.
- A changed test is renamed or converted. Remove one only when the code it covered is gone, and name that code in the commit body.
- Fictional data only. Never change `src/pcdc-logo.png`.
- Never start Docker or Supabase. `tests/browser*.mjs` and `tests/auth-browser.mjs` run in CI only and stay unedited until Task 9.
- Schedule screens do not change.

## Review Focus

1. A message such as `https://a.example/?q=1&b="><img src=x onerror=alert(1)>`: only a safe link and escaped text come out (Task 2).
2. Another coordinator changes the hidden coverage numbers while site hours are being edited: the save is refused as a conflict, not an overwrite (Task 4).
3. The side menu's button and its last item with the strip on, at 390 px and at a 600 px tall window (Task 1).
4. A Roster filter menu open while the list is read again: it stays open and keeps focus; typing in the search keeps the caret (Task 5).
5. A compact row whose action is long ("Record filing result") or refused with a reason, at 360 px (Task 7).

---

### Task 1: Training strip

**Files:**
- Create: `src/training.mjs`, `tests/training.test.mjs`
- Modify: `src/app.mjs` (beside `demoToolsFromConfig`), `src/controller.mjs` (as `demoTools` is held), `src/views.mjs`, `src/client-text.mjs`, `src/zh-hant.mjs` (generated), `src/styles.css`, `index.html`, `landing/landing.mjs`, `landing/landing.css`, `landing/text.mjs`, `public-config.json`
- Docs: `docs/setup.md`, `docs/developer/backend.md`, `docs/developer/frontend.md`

**Interfaces:**
- Produces: `trainingFromConfig(config) → boolean` (`config?.training === true`); `trainingStrip(state, lang) → string`: `<p class="training-strip" role="note">…</p>` or `""`. `state.training`. The text key is `frame.training`.
- CSS: `--training-strip` on `:root`, 0px by default and the strip's height when `:root:has(.training-strip)`.

- [ ] **Step 1: Write the failing tests**

```js
test("only training: true turns the strip on", () => {
  assert.equal(trainingFromConfig({ training: true }), true);
  for (const config of [null, {}, { training: "true" }, { training: 1 }, { training: false }])
    assert.equal(trainingFromConfig(config), false);
});
test("the text in each language", () => {
  assert.equal(t("frame.training", {}, "en"), "Training site. Use made-up information only.");
  assert.equal(t("frame.training", {}, "zh"), "培训网站，请只填虚构信息。");
});
```

  - `page(state, body)` has exactly one strip, after the skip link, for a client in each language, a signed-out visitor, a staff window (English whatever `state.lang` is), and a paused staff and a paused client window; none of them has one without `training`.
  - The setup-needed screen drawn when the configuration can be read but isn't configured shows it when `training` is true.
  - The committed `public-config.json` holds `training: true`. `publicConfig(env)` in `server.mjs` sends no `training` key.
  - The landing page's HTML holds the strip hidden, and `landing.mjs` shows it only for `training: true`, leaves it hidden when the read fails, and follows the language.
- [ ] **Step 2: Run** `node --test tests/training.test.mjs` and the landing tests. Expected: FAIL.
- [ ] **Step 3: Implement**, then `npm run build:hant` and `npm run build:landing-text`.
- [ ] **Step 4: Style** (design D1): plain centred text, 32 px high, 14 px (13 px below 400 px), `--vt-*` amber or lavender tint with at least 4.5:1 contrast, sticky at top 0 above the page and below dialogs. Add `var(--training-strip)` to `.sidebar-toggle`, `.app-sidebar` (offset and height, both layouts), `.shaded-editor`, the drawer and any scroll margin at the top of the page. Hidden in `@media print`. The landing page's own sticky header makes room the same way.
- [ ] **Step 5: Docs:** what the key does, that the local server never sends it, how to turn it off.
- [ ] **Step 6: Run** `npm test`, `npm run build:hant -- --check`. Expected: PASS.
- [ ] **Step 7: Commit** `Training strip on every page, turned on for govitally.org`

### Task 2: Links in updates, and Post an update's layout

**Files:**
- Create: `src/links.mjs`, `tests/links.test.mjs`
- Modify: `src/update-views.mjs`, `src/styles.css`
- Test: `tests/update-views.test.mjs` (or the file that covers `renderFeedItem`)

**Interfaces:**
- Produces: `linkify(text) → string` (safe HTML). `renderFeedItem` uses it for the message; the preview already draws through it.

- [ ] **Step 1: Write the failing tests**

```js
const link = (url) => `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>`;
test("https addresses become links and punctuation stays out", () => {
  assert.equal(linkify("See https://example.org/a."), `See ${link("https://example.org/a")}.`);
  assert.equal(linkify("请看https://example.org/a。谢谢"), `请看${link("https://example.org/a")}。谢谢`);
  assert.equal(linkify("（https://example.org/a）"), `（${link("https://example.org/a")}）`);
  assert.equal(linkify("(https://example.org/a)"), `(${link("https://example.org/a")})`);
  assert.equal(linkify("https://example.org/a_(b)"), link("https://example.org/a_(b)"));
});
test("nothing else becomes a link, and everything is escaped", () => {
  for (const text of ["javascript:alert(1)", "http://example.org", "https://", "www.example.org", "data:text/html,x"])
    assert.doesNotMatch(linkify(text), /<a/);
  assert.equal(linkify("<b>&</b>"), "&lt;b&gt;&amp;&lt;/b&gt;");
  const html = linkify('https://a.example/?q=1&b="><img src=x onerror=alert(1)>');
  assert.match(html, /href="https:\/\/a\.example\/\?q=1&amp;b="/);
  assert.doesNotMatch(html, /<img/);
});
```

  - Two addresses in one message are two links. An address in both an IRS policy update and an office notice is a link in the panel and in the preview. The IRS source link is as before.
  - The form: the message's hint ends "Web addresses that start with https:// become links."; Post update comes before Save draft; no `fieldset` box class around Type; everything listed as 19–23 in `brainstorm.md` is still drawn.
- [ ] **Step 2: Run** them. Expected: FAIL.
- [ ] **Step 3: Implement** and style from the preview's `#upd` part: about 980 px wide, form and preview 1.6 to 1, one under the other at 760 px of the page's own width or less, 42 px fields (44 px on a phone), the Posted updates table under both. A long address wraps. Where the Posted updates table doesn't fit its container, each update becomes a few short lines with a field name for screen readers and its actions under it, so nothing scrolls sideways or is cut off (today the actions are cut off at 1280 px and below).
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `Links in update messages, and Post an update beside its preview`

### Task 3: My profile

**Files:** Modify `src/profile-views.mjs`, `src/styles.css`. Test: `tests/profile-views.test.mjs`.

- [ ] **Step 1: Write the failing tests**
  - The email is text, with "Your email is how you sign in." and no `my-profile-email` input; `FormData` names in `#my-profile-form` are exactly name, phone, works, languages, otherLanguage and usualDays.
  - Two columns: details first; then This season, Your shifts this week and "Passed a higher certification?".
  - Roles and certificates are text joined with commas; "Managed by the office" and the account status stay.
  - Each group of choices keeps its `fieldset` and `legend` or an equal accessible name; items 1–8 in `brainstorm.md` are still drawn.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** and style from the preview's `.prof` part: label column at the left, name and phone boxes at most 240 px wide, choices on one wrapping line, the two columns one under the other when the page is 760 px wide or less.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `My profile: labels at the left, the office's records at the right`

### Task 4: Season settings

**Files:** Modify `src/season-settings-views.mjs`, `src/styles.css`; `src/app.mjs` only if `syncSiteDays` needs the "Closed" word. Test: `tests/season-settings-views.test.mjs` and the controller's site-hours tests.

- [ ] **Step 1: Write the failing tests**
  - The card is titled "Site hours", and nothing on the page matches /Needed each open hour|preparers needed/i, for a site coordinator and for another admin.
  - With stored targets 3, 2, 1, `scheduleSettingsFromForm(new FormData(form))` built from the drawn inputs gives 3, 2, 1 with the hours as chosen.
  - A colleague's save that changes the targets during an edit: the controller sends the revision the edit began at (the existing test for hours, extended with targets).
  - A closed day shows "Closed" and hides its times; ticking Open swaps them without a redraw.
  - The order is season card, Site hours, Site coordinators, the row of buttons, the last export line. The row holds Export this season…, Start next season… and Pause service for a cleared site coordinator; the not-cleared sentence in place of Export for one who isn't cleared; nothing for another admin, who still sees the last export line.
  - "Current" and a notice at each place; items 9–18 in `brainstorm.md`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** (design D2) and style from the preview: about 860 px wide, links with their label at the left, a row per day with both times readable in full. A notice for the export or next season shows by the row of buttons.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `Season settings: site hours in rows, and one row of season actions`

### Task 5: Roster

**Files:** Modify `src/menu.mjs`, `src/volunteer-views.mjs`, `src/volunteer-roster.mjs`, `src/views.mjs` (`rosterPage`), `src/controller.mjs`, `src/app.mjs`, `src/styles.css`. Test: `tests/volunteer-views.test.mjs`, `tests/menu.test.mjs`, `tests/controller.test.mjs`, `tests/shell.test.mjs`.

**Interfaces:**
- `filterMenu({ …, action = "set-board-filter" })` and `clearFilters(keys, on, { action = "clear-filters" })`.
- Roster items: `data-action="set-volunteer-filter" data-filter="role|show" data-value`; Clear: `clear-volunteer-filters`. Menu ids `filter-role` and `filter-show`. `rosterCounts(volunteers, filters) → { role: {value: n}, show: {value: n} }` in `volunteer-roster.mjs`. `setVolunteerFilter` closes the menu.

- [ ] **Step 1: Write the failing tests**
  - Two menus, first choices "All roles" and "Everyone", with counts under the other filter and the search; a menu whose filter is on shows its choice and Clear; choosing closes the menu; Clear leaves the search.
  - One row holds the menus, the search (placeholder and name "Name, email or phone"), Export CSV and Add a volunteer. Add a volunteer is there, once, while loading, failed and empty, and not on the Workload tab. Export CSV is disabled when no row shows.
  - Roles and certificates have no chip class; Edit is a text button named "Edit <name>"; the row never says "Signed in as", and the drawer does.
  - Only Not cleared, uploads to review, Invited, Not created and Deactivated carry an attention class. The reasons after Not cleared are as before.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** (design D4). `app.mjs`: the two actions, focus back on the menu's button, and `#volunteer-search` typing as before.
- [ ] **Step 4: Style** from the preview's `#vol` part; where the table doesn't fit, the preview's stacked rows with a field name before each value and Edit at the right, from container width, not window width. The Workload keeps its own search.
- [ ] **Step 5: Run** `npm test`. Expected: PASS.
- [ ] **Step 6: Commit** `Roster: filter menus, plain text and one row of tools`

### Task 6: Find by name, phones by tap, the case title

**Files:** Modify `src/case-names.mjs`, `src/staff-views.mjs`, `src/pool-views.mjs`, `src/controller.mjs`, `src/window-state.mjs`, `src/app.mjs`, `src/page-header.mjs` if needed, `src/styles.css`. Test: `tests/case-names.test.mjs`, `tests/staff-views.test.mjs`, `tests/pool-views.test.mjs`, `tests/controller.test.mjs`.

**Interfaces:** `nameMatches(answers, query) → boolean` in `case-names.mjs`.

- [ ] **Step 1: Write the failing tests**

```js
const jose = { tp_first_name: "José", tp_last_name: "García" };
const li = { tp_first_name: "华", tp_last_name: "李" };
test("a name is found by part, case, accents and order", () => {
  for (const q of ["garc", "JOSE", "jose garcia", "García José", " garcia,  jo "]) assert.ok(nameMatches(jose, q), q);
  for (const q of ["李", "李华", "华李", "李 华"]) assert.ok(nameMatches(li, q), q);
  for (const q of ["garcia maria", "王", "", "  "]) assert.equal(nameMatches(jose, q), false, q);
});
```

  - `matchesBoardSearch`: "1044" and "#1044" are only a client number of the current season; "vt-7k3l" and "7K3L" find the Application ID; "abcd" finds an ID holding ABCD; "ab" doesn't find an ID, only a name.
  - The box: label "Find a case by name, client # or Application ID", placeholder "Name, client # or Application ID", readable in full in the box.
  - The session snapshot written after a search for "garcia" doesn't hold it and one for "VT-7K3L-9QWE" or "1044" does. The page's address never changes.
  - Both notes say "select a number to see it" and no staff text matches /hover over/.
  - Clicking a `.phone-mask` with `tabindex` focuses it; a locked one does nothing.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** (design D6, D7, D8), and correct the note's "find one by its client number or Application ID" to include the name.
- [ ] **Step 4: Style** the case title (design D9), only for the case page, at 800 px or less.
- [ ] **Step 5: Run** `npm test`. Expected: PASS.
- [ ] **Step 6: Commit** `Find a case by name; phones by tap; long names in the case title`

### Task 7: Compact Follow-ups and All cases, and the tags

**Files:** Modify `src/staff-views.mjs`, `src/office-views.mjs`, `src/pool-views.mjs`, `src/styles.css`. Test: `tests/office-views.test.mjs`, `tests/pool-views.test.mjs`, `tests/staff-views.test.mjs`.

**Interfaces:** shared classes `case-list` (the container), `case-row`, `case-client`, `case-meta`, `case-field`, `case-actions` on the three lists' tables, beside the classes the tests and the story use today.

- [ ] **Step 1: Write the failing tests**
  - Each row of the three lists carries the shared classes, a `data-label` or screen-reader name for each value, and the same cells and column headings as before.
  - Every kind in `officeKinds` has a colour rule in `styles.css` (read the file and check `documents`, `hold` and `withdrawn` with the rest).
  - `styles.css` holds no card rule for the two lists: name the removed selectors in the commit body.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** (design D5). Follow-ups' grey line: languages, contact preference, waiting time (amber and red kept); then the task type's tag, then what's needed; the action at the right, or on its own line under the text when its words don't fit beside the name. All cases' grey line: languages, service, "Updated today"; then labels; then stage, phone, preparer, reviewer as on the board's Preparation tab. Task type tags: `white-space: nowrap`, a tint from the existing tokens for each kind.
- [ ] **Step 4: Compare** the work board's pictures before and after at 360, 390, 720, 1024, 1280 and 1920 px: no pixel differs. Compare Follow-ups and All cases at 1280 and 1920 px: only the tags and the note differ.
- [ ] **Step 5: Run** `npm test`. Expected: PASS.
- [ ] **Step 6: Commit** `Follow-ups and All cases: the work board's compact rows`

### Task 8: Draft forms as two menus

**Files:** Modify `src/staff-views.mjs` (the `summary-tools` buttons), `src/app.mjs` (`view-draft`), `src/styles.css`. Test: `tests/staff-views.test.mjs`, `tests/shell.test.mjs`.

**Interfaces:** Consumes `menu({ id, label, items, open })` from `src/menu.mjs` and the view's `openMenu`. Menu ids `draft-13614c` and `draft-14446`. Items keep `data-action="view-draft"` with today's `data-form` and `data-draft`, and carry `lang` and `aria-label="Draft 13614-C, 繁體中文"` in `attrs`.

- [ ] **Step 1: Write the failing tests**
  - The case page's tools hold two menu buttons, "Draft 13614-C" and "Draft 14446", and no `view-draft` button while both are closed.
  - Open, the first lists English (`en`), 简体中文 (`zh-s`) and 繁體中文 (`zh-t`); the second English and 繁體中文, and no `zh-s`. Each item's accessible name is the form, a comma and the language, and its `data-*` are the ones today's button has.
  - They show for exactly the people who have the buttons today, and `#draft-ready` stays under them.
  - The client's summary page is unchanged: its own two buttons, no menu.
  - Choosing one closes the menu and calls `viewDraft` with the same arguments as today. `window.open` runs in the press itself, before any `await`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.** The keyboard goes back to the menu's button. A blocked tab still offers its link, and an error still shows where it does today.
- [ ] **Step 4: Style:** the menus look like buttons of the row they are in; side by side at 360 px, 44 px tall, with the open list inside the window.
- [ ] **Step 5: Check in Chrome and Firefox**, with each browser's own pop-up blocker on (no flag that turns it off): a choice by mouse, by Enter, and by touch opens one new tab each time. Say in the report how it was checked and what each browser did.
- [ ] **Step 6: Run** `npm test`. Expected: PASS.
- [ ] **Step 7: Commit** `Case page: a menu for each draft form`

### Task 9: Suites, docs and sweep

**Files:** Modify `tests/browser.mjs`, `tests/browser-tax-year-2026.mjs` and `tests/auth-browser.mjs` where they use changed words or controls; `docs/developer/frontend.md`, `docs/setup.md`, `docs/design/DESIGN.md` section 8, and any other doc that quotes changed words.

- [ ] **Step 1: Search** the three suites and `docs/` (not `docs/superpowers/`) for every changed word, id, class and action of Tasks 1–8, and update each. `selectOption` on the Roster's two filters becomes a menu choice; the Roster row's "Signed in as Noor H." is read in the drawer; Season settings' targets are no longer filled in; a staff draft is chosen from its menu, and the check that found five draft buttons finds two menus with three and two choices.
- [ ] **Step 2: Add one short browser check**, outside the story's main phase: with `/public-config.json` answered with `training: true`, the strip shows on sign-in in English, 简体 and 繁體; and a tap in a touch context reveals a phone, if a signed-in window is already open there.
- [ ] **Step 3: Sweep** every changed page at 360, 390, 720, 1024, 1280 and 1920 px, side menu open and closed, strip on and off, long names and five labels: no sideways scroll, no clipped text, no control under 44 px at 360 and 390 px.
- [ ] **Step 4: Run** `npm test`, `npm run build:hant -- --check`, `npx openspec validate --all`. Expected: PASS.
- [ ] **Step 5: Commit** `Browser suites and docs follow the new pages`
