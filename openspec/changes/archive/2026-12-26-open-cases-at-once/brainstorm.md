# Opening a case at once, and reading it faster: what was agreed

Hailey asked for this on 2026-12-26, agreed the design in the conversation the same day, and changed one of the four open choices (Q3). This records it.

## Background

A click on a case stays on the list for 1 to 2 seconds. The page changes only after `getCase` has answered, and `getCase` makes 24 reads one after another. With a simulated 100 ms per read, measured on `main` (805ec6c): `getCase` 24 reads, 2.7 s; `listCases` 12 reads, 1.4 s.

## Decisions

- **Q1. A change or a direct PR?** A change. Staff see something new.
- **Q2. The case is gone** (deleted, or a past season)? Back to the list it was opened from, with today's error. Trying again can't help. Every other failure stays on the case page with Try again and the link back.
- **Q3. What the page says before the case arrives?** What the list shows, for example "#1072 No name yet", with "Opening…" below. Only "Opening…" when no list has the case. (The first proposal hid a client number that had no name. Hailey changed that.)
- **Q4. Reopening the case this window already holds?** It shows at once and is refreshed quietly. If the refresh finds a change, it is applied the way a live refresh applies it, and unsaved input is kept. If the person can no longer see the case, Q2 applies.
- **Q5. Reloading the browser on a case page?** As today: the board shows until the case is read.
- **Q6. Can the person still work while a case loads?** Yes. The pointer shows progress but blocks nothing: the link back, the side menu and Check in work.
- **Q7. Is a burst of reads a problem for the hosted database with 15 to 20 staff online?** Not by itself, but it is limited to six at once per window. The reasoning is in `design.md`, D6.
- **Q8. Merge order?** Before UI cleanup Change 2, so edits to shared files stay small.

- **Q9. A Claim pressed on a row, then another case opened?** (Added at approval.) The case is fixed at the press: the action always goes to the row's case. This covers every action on a list row, not only Claim.
- **Q10. "Return to the list" when there is none** (a link, a reload)? The home screen, as today. (Added at approval.)

## Approaches considered

**Showing the page**
1. **The controller moves to the case page first and records that a case is opening (chosen).** One place decides which click wins, so late answers can be dropped there.
2. **Draw the case page from the list's record.** Less new markup, but the page would offer sections and actions from a record that has neither participants nor reviews.
3. **Only a busy mark on the pressed row.** Smallest, but the page still waits.

**Reading faster**
1. **The same reads, started together, a few at a time (chosen).** Results, errors and access rules stay as they are, and there is no migration.
2. **One database function returning the whole case.** Fastest, but it needs a migration and would restate the access rules.
3. **All of them at once, with no limit.** Slightly faster for one person. A change to one case makes every staff window read the list again, so bursts add up.

## Out of scope

Client screens, a browser reload on a case page, a cache of recently opened cases, and any change to the database.
