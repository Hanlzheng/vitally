## MODIFIED Requirements

### Requirement: Only a site coordinator starts the next season, by one, after typing the year
For a site coordinator (capability `site-coordinators`), Season settings SHALL offer "Start next season…". Any other workspace admin SHALL NOT see it.

The button SHALL open a dialog titled "Start the <season + 1> season". The dialog SHALL say that:
- site coordinators keep their sign-in;
- every other staff account loses it;
- the new roster starts with only the person starting it.

It SHALL remind: "Export this season's roster and cases first if you need them." No export SHALL be required. It SHALL have one field, "Type <season + 1> to confirm", and its confirm button SHALL stay disabled until the field equals that year.

The database call SHALL be `vitally_start_next_season`, sent:
- an action id;
- the season the page read;
- the typed year.

It SHALL check, in this order:
1. Take the workspace lock, before it locks the caller's own membership.
2. Refuse anyone who is not an active site coordinator of the workspace with `FORBIDDEN`, writing nothing and storing no receipt.
3. Return the stored result for a repeated action id.
4. Refuse with `CONFLICT` when the workspace's current season is not the season sent.
5. Refuse with `VALIDATION` when the typed year is not that season + 1, or when the new season would be past 2100.

The season SHALL move forward by exactly one.

#### Scenario: A site coordinator opens the dialog
- **WHEN** a site coordinator in season 2026 presses "Start next season…"
- **THEN** the dialog is titled "Start the 2027 season", reminds them to export, and its confirm button is disabled until they type 2027

#### Scenario: An admin who is not a site coordinator
- **WHEN** a staff member with the Admin role who is not a site coordinator opens Season settings, or calls `vitally_start_next_season` directly
- **THEN** the page shows no "Start next season…" button, the call is refused with `FORBIDDEN`, and nothing changes

#### Scenario: The wrong year
- **WHEN** a site coordinator in season 2026 sends the typed year 2028
- **THEN** it is refused with `VALIDATION`, and the season stays 2026

#### Scenario: The season already moved
- **WHEN** two site coordinators read season 2026, and one starts 2027 before the other confirms
- **THEN** the second is refused with `CONFLICT`, their page reads Season settings again, closes the dialog, and says "The season has already moved."

#### Scenario: A retry after a lost reply
- **WHEN** a successful call is sent again with the same action id
- **THEN** it returns the first result, not `CONFLICT`, and the season moved once
