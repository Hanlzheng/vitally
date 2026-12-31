## Why

When the office hands out a case, it sends the volunteer the client's OneDrive folder link outside ViTally, because the case has nowhere to keep it. A preparer or reviewer then can't reach the client's files from the case. The early-January training and the pilot both need this (#343).

## What Changes

- Each case can hold one **client folder link**. ViTally keeps the link and still stores no files.
- An Admin enters, changes and clears it on the office case page, at the top of the Documents tab.
- The case's current preparer and reviewer get **Open client folder** at the top of the Documents tab. It opens in a new tab. With none set they read "No client folder link yet. Ask the office."
- Once the case is Accepted or Closed, they no longer get the link. An Admin can show it to them again, and stop showing it.
- Site coordinators without the Admin role see the link and can't change it.
- The case history records that the link was set, changed, cleared, shown again or hidden again, and by whom. It never holds the address.
- Only `https` links to OneDrive and SharePoint hosts are accepted.

**Client folder link on staff screens**
- From: staff screens link to no OneDrive folder.
- To: they still never link to the upload-only link for all clients. A case can show its own client's folder link.
- Impact: non-breaking.

**CI's database job**
- From: it runs the site's reads at migration 077, and again after 078.
- To: the same checks run once, at the latest migration, as part of the database suite.
- Reason: the new site reads a function that 077 doesn't have. The two-step deploy those steps protected is over once 078 is on the hosted database.

## Capabilities

### New Capabilities

- `client-folder-link`: who enters a case's folder link, who gets it and when, the exception for finished cases, which links are accepted, what is recorded, and where the address never appears.

### Modified Capabilities

- `client-document-onedrive-upload`: the rule that staff screens carry no OneDrive folder link now names the upload link only.
- `case-visibility`: the folder link is the one piece of case data that reading a case doesn't give; a case-data table without direct reads is named in the catalog check.
- `volunteer-clearance`: the new table is never readable directly, and the new functions refuse an uncleared staff member first.

## Impact

- **Database:** migration 079: one table, three functions for signed-in users, private helpers. It only adds. It goes to the hosted database before the merge.
- **Site:** `src/client-folder.mjs` (new), the store, the controller, `app.mjs`, both case pages, the history sentences, CSS.
- **Tests and CI:** a new database test file, the catalog, clearance and visibility tests, unit tests, a browser test, one CI job.
- **Docs:** the developer guide, the roadmap.
- **Not affected:** clients' screens, the waiting lists, the season export's files and columns, Season settings.
