## MODIFIED Requirements

### Requirement: Only a site coordinator exports the current season, from a confirm dialog
Season settings' "Export this season…" (capability `season-settings`) SHALL open a dialog titled "Export the <season> season", for the workspace's current season.

The dialog SHALL list what is included: cases and intake answers, household members, status history, messages between clients and staff, follow-ups, the call log, and help requests. It SHALL say what is not included:
- the roster and certificates, with "use Roster → Export CSV";
- the 13614-C PDFs, "rebuilt from the answers".

It SHALL warn: "Messages, notes and call log entries are exported as staff and clients wrote them. Notes must not hold amounts or ID numbers." It SHALL have Cancel and "Download ZIP". While the export runs, "Download ZIP" SHALL be disabled and read "Preparing…", and the dialog SHALL stay open: Cancel and × SHALL be disabled, and Escape SHALL not close it.

The database call SHALL be `vitally_export_season`, with no arguments.
- It SHALL refuse with `FORBIDDEN`, as its first check, anyone who is not active staff whose acting person is a site coordinator of the workspace (capability `site-coordinators`). A refused call SHALL return no case data and record nothing.
- It SHALL then refuse with `NOT_CLEARED` a site coordinator who is not cleared for the current season (capability `volunteer-clearance`). The refused call SHALL return no case data and record nothing.
- It SHALL export only the workspace's current season. It SHALL take no season argument.
- It SHALL NOT be refused for open work. Open cases, open follow-ups and claimed help requests SHALL be exported as they stand.

On success:
- the file SHALL download;
- the dialog SHALL close;
- the page SHALL say "Season exported";
- the page's Last export line SHALL show the exporter and the time from the answer.

On `FORBIDDEN`, the page SHALL read Season settings again.

#### Scenario: A site coordinator exports mid-season
- **WHEN** a site coordinator in season 2026 opens the dialog while two cases are still at Preparation in progress, and presses Download ZIP
- **THEN** a ZIP downloads holding both cases, the dialog closes, the page says "Season exported", and the page reads "Last export: <their name> · <now>"

#### Scenario: An admin who is not a site coordinator calls the export
- **WHEN** a staff member with the Admin role who is not a site coordinator calls `vitally_export_season` directly
- **THEN** it is refused with `FORBIDDEN`, the answer holds no case data, and no export is recorded

#### Scenario: An uncleared site coordinator calls the export
- **WHEN** a site coordinator whose SC certificate is not confirmed this season calls `vitally_export_season`
- **THEN** it is refused with `NOT_CLEARED`, the answer holds no case data, and no export is recorded

#### Scenario: A preparer or a client calls the export
- **WHEN** a staff member with only the Preparer role, or a signed-in client, calls `vitally_export_season`
- **THEN** it is refused with `FORBIDDEN`, and no export is recorded

#### Scenario: A site coordinator cancels
- **WHEN** a site coordinator opens the dialog and presses Cancel
- **THEN** nothing downloads and no export is recorded
