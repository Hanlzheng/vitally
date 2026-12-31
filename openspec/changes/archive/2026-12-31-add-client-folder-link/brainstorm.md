# Brainstorm: a client folder link on each case (#343)

## Background

When the office hands out a case, it sends the volunteer the client's OneDrive folder link outside ViTally. The case has nowhere to keep it. The "Client documents upload link" in Season settings is a different thing: one upload-only link for every client. It stays as it is. The January training needs the new link.

Sources: issue #343 (Dec 29) and Hailey's request (Dec 30). Where they differ, the request wins: the issue let Intakers enter the link; now only Admins do.

## Decided by Hailey

1. Each case gets a client folder link. ViTally stores the link and no files.
2. Only Admins enter, change and clear it, on the office case page.
3. The case's preparer and reviewer see it on the case and open it in a new tab.
4. Once the case is Accepted, they no longer see it, because PCDC's links work for anyone who has them.
5. An Admin can make an exception and show it to them again.
6. Add a case may carry the link later (#351). Leave room; don't build it.

## Hailey's proposals, checked against the code

| Proposal | Result |
|---|---|
| Closed is treated like Accepted | Agree. `reads_only` (078) already groups the two. |
| The exception is a switch that stays on, with history | Agree, with one limit: volunteers lose every case of a season when the next one starts (078), so the exception ends then too. |
| Admins always see the link | Agree. |
| Own table, no direct read, a function applies the rules | Agree. Policies work on whole rows, and `cases` is also broadcast to open pages. |
| Never on waiting lists, to clients or in the export; deleted with the case | Agree. Those answers are built from named fields, so a new table can't enter them. The export's status history will have the lines "link set" and "link changed", without the address. |
| Three hosts, one list | Agree, with a warning: `*.sharepoint.com` accepts every organization's SharePoint, not only PCDC's. Narrow it to PCDC's host as soon as that is known. |
| History says who and what, never the address | Agree. Also: no check constraint on the address column, because PostgreSQL writes the whole failing row to its log. |
| "No client folder link yet. Ask the office." | Agree. |
| At the top of the Documents tab | Agree, on both case pages. The form is only on the office's. |

## Questions, answered

Hailey approved the recommendations and the caveats in the table above on Dec 30.

**Q1. Does a cleared site coordinator without the Admin role count as an Admin here?** Recommended: no for entering, changing, clearing and the exception; yes for seeing it. The `site-coordinators` spec says a site coordinator gains no case capability from it, and every office action on a case asks for `admin`. They already read every case, and they can give themselves the Admin role, so hiding the link would protect nothing.

**Q2. How does an open page pick up a new link?** Recommended: by the case history row that the save writes. An open case page already reads its case again when such a row arrives. The save leaves the case's revision alone, as labels do, so it can't refuse something the preparer is about to send.

**Q3. Does the previous preparer or reviewer lose the link at once?** Yes in ViTally: each read checks the current holder, and 078 closes their page. No in OneDrive: a copied link or an open tab still works. Only PCDC can end that, by no longer sharing the folder.

**Q4. (Found while reading.) Is the hosted database at 078?** CI runs the new site code against a database stopped at 077. This change ends that, which is right only once 078 is on hosted. Answer (Hailey, Dec 30): hosted is at 078.

## Approaches

- **A. A column on `cases`.** Least code. Rejected: everyone who reads the case would get it, a help request holder included, and after Accepted too. It would also travel in every live update.
- **B. Its own table, with a row policy.** Rejected: the rule depends on the stage, the holder and the exception, so the policy would differ from every other case table's. The page also couldn't tell "none set" from "not shown to you".
- **C. Its own table with no direct access, one read function and two write functions.** Chosen. One place decides, and it can say why there is no link.
- **For the writes, new types in `vitally_apply_action`.** Rejected: it raises the case's revision, so an Admin's save would refuse the preparer's next one, and it would mean replacing three shared functions instead of only adding.

## Promotion criteria

1. Scope: one link per case, entered by Admins, shown to its preparer and reviewer until it is finished, with an Admin exception. Out: Add a case (#351), reading OneDrive, revoking links.
2. Design: approach C. Q1 to Q4 are answered.
3. Dependencies: `main` at 078, ready. PCDC's exact host: unknown, not blocking.
4. Acceptance: the scenarios in `specs/`, and the checks in `tasks.md`, group 5.
5. The request asked for the plan and these questions together; both were approved on Dec 30.
