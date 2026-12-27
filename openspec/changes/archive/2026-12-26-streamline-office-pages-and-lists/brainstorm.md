# Office pages, compact lists and the training banner: what was agreed

Source: `ui-cleanup-brief.md` and `ui-cleanup-preview.html` (kept outside the repo, in `D:/dev/ui-cleanup/`), Change 2, plus seven additions Hailey sent on 2026-12-26. Hailey approved the brief and the preview, and asked for the work to go through to the PR, with a question only if something would be lost. The additions win over the brief, and both win over a canonical spec. Change 1 merged as #329. Change 3 (Schedule) is a later PR.

## Background

My profile, Season settings, Post an update and the Roster still use wide cards, boxes around single controls and long explanations. #329 made the work board compact on narrow screens, but Follow-ups and All cases still show tall cards there. The hosted site is a training site, and nothing on it says so.

## Decisions

- **Q1. Front end only?** Yes: no migration, RPC or Edge Function. `public-config.json` gains one key.
- **Q2. "Needed each open hour" is hidden. What happens to the numbers?** They stay stored and the Schedule keeps using them. Saving site hours sends the numbers the page read, unchanged, at the revision the edit began at. Nobody can change them from the page any more; the brief asks for that.
- **Q3. Which addresses in a message become links?** Only `https://` ones. Nothing else in the message is read as markup. The text shown is the whole address.
- **Q4. Where does a link end?** At a space or the first character that can't be in a web address, so Chinese text or punctuation right after an address ends it. Closing punctuation is left out, and a closing bracket too unless the address opened it.
- **Q5. How does the find box tell a name from an ID?** Digits, with or without #, are a client number. Anything else is looked for in the name and in the Application ID. A run of up to three letters is looked for only in names, because the random letters of an ID would match by chance.
- **Q6. Is a searched name kept?** No. The search text never goes into the URL today. A client number or an Application ID is kept for a reload, as now; a name is kept only in memory, since the window's saved state promises to hold no client answers.
- **Q7. Does All cases get a find box?** No. It has none today, and the request adds the name search only "if it has one".
- **Q8. Where does the training banner show?** On every page: the landing page, sign-in, client pages, staff pages, setup, error and paused screens, and the shaded-section editor. Not on printed pages.
- **Q9. Is it local too?** No. The local server sends a fixed set of keys, and a missing key means off.
- **Q10. Task type, waiting time and "what's needed" on a compact Follow-ups row?** All stay. The grey line holds language, contact preference and the waiting time, which keeps its amber and red.

- **Q11. Draft buttons on the case page?** Hailey added this on 2026-12-26 as addition 8: a "Draft 13614-C" menu (English, 简体中文, 繁體中文) and a "Draft 14446" menu (English, 繁體中文; that form has no 简体 file). Each choice does what its button does today. The client's summary page keeps its own buttons, because a client only sees Form 14446 there.

## Approaches considered

1. **Share #329's pieces (chosen).** The Roster uses the same filter menu component with its own action name. Follow-ups and All cases use the work board's compact rules through shared classes, and the old card rules go.
2. **Write separate compact rules for each list.** Quicker to start, but three copies would drift apart.
3. **Draw a second, compact markup in JavaScript.** Needs the width in JavaScript, and a screen reader would lose the table.

For the banner: **drawn by the page renderer from state (chosen)**, so every redraw and language change keeps it, over a separate element beside the app, which would need its own language handling.

## What the preview leaves out, and where each function goes

Taken from the code on `main` (805ec6c). Everything here is kept.

### My profile
1. The other language's name box, shown when Other is ticked.
2. Loading and failed states with Try again; the busy state of Save and of I've uploaded it.
3. "Waiting for review · sent <date>" in place of I've uploaded it, with Upload still there.
4. Why a Form 13615 came back: the "already on file" line and the "looked at this: <reason>" line.
5. No Upload when there is no link.
6. Typed values kept after a refused save; the conflict message and re-read; the revision the form was drawn from.
7. "Your shifts this week", with roles and hours, and its empty sentence.
8. The account status, roles, certificates and "Managed by the office".

### Season settings
9. The read-only version for an admin who isn't a site coordinator, with its note.
10. Notices beside the part they belong to, including a refused link, refused hours, "Season settings saved", "Season exported" and a refused start of the next season.
11. The help text under both links; the SIDN row with Change, "Set" or "Not set".
12. Per-day errors, and a day's hours kept when it is closed and opened again before saving.
13. "Finish your setup for this season to export." for a site coordinator who isn't cleared, in place of the button.
14. "No export yet this season."
15. The site coordinators' picker, Add, Remove, and History.
16. The three dialogs with everything they explain: what the export holds, what the next season does, what a pause does. The year typed to confirm.
17. Loading and failed states.
18. The coverage numbers, sent back unchanged.

### Post an update
19. The Posted updates table: status, confirmed counts, Edit, Unpublish, Delete and their dialogs.
20. Editing: Save changes, Cancel, "Ask everyone to read it again", the notes on an unpublished update, and the other admin's version after a conflict.
21. The five role boxes under Chosen roles; the IRS link box only for IRS policy updates; the date's earliest day; length limits; errors beside each field.
22. The preview's line saying who will see it and whether they confirm; "Edited" and pinned marks.
23. "Leave without saving?" and what was typed over a live update.

### Volunteers, Roster
24. Sent uploads: "Form 13615 to review" and "Photo ID to review", and the Uploads to review view.
25. Every reason after Not cleared; the Remote mark; "No roles recorded" and "None recorded".
26. Export CSV of what is shown, off when nothing is; Add a volunteer in every state of the list.
27. The Workload tab and its own search and sort.
28. "Signed in as <name>", now only in the Edit drawer.
29. The empty sentences, and a way back from a filter that matches nobody.

### Follow-ups and All cases, compact
30. Every row action with its refusal reason, including rows with two buttons.
31. Task type, waiting time with amber and red, what's needed, language, contact preference; help requests with no case.
32. Stage, masked phone with reveal, preparer, reviewer, labels, language, service, updated day.
33. Column names for screen readers.

### Draft forms on the case page
34. The new tab and its waiting page, the file's name, the link offered when a browser blocks the tab, errors beside the tools, and who may open them.

### Dropped because the brief says so
- "Needed each open hour".
- The Season export, Next season and Service cards, with their sentences. The dialogs say the same.
- "Only a site coordinator can change it." under the email on My profile.
- "Signed in as <name>" in the Roster's table.
- The boxes around Type and the confirm tick on Post an update, and the coloured chips for roles and certificates.
