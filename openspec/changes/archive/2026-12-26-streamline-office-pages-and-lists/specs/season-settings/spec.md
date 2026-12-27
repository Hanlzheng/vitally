## RENAMED Requirements

- FROM: `### Requirement: Season settings has a Season export card with the last export`
- TO: `### Requirement: Season settings exports the season and shows the last export`
- FROM: `### Requirement: Season settings has a Service card that pauses ViTally`
- TO: `### Requirement: Season settings has a button that pauses ViTally`

## MODIFIED Requirements

### Requirement: Season settings holds the site hours and the coverage targets
Season settings SHALL have a "Site hours" card after the season card. The hours and the coverage targets SHALL be stored once per workspace and kept across seasons, with its own revision and its own Save.

**Site hours:**
- One row per weekday, Monday to Sunday, each either closed or open. A closed day SHALL say "Closed", and an open day's times SHALL be readable in full.
- An open day has an open hour and a close hour, whole hours in America/New_York, with 0 ≤ open < close ≤ 24.
- The same week SHALL apply to every date. There are no one-off closures.
- A workspace whose site hours were never saved SHALL have every day closed.

**Coverage targets** (capability `volunteer-schedule`):
- preparers needed, reviewers needed, and greeters or intakers needed on site;
- each a whole number from 0 to 9;
- defaults 2, 1 and 1.

The page SHALL NOT show or change the targets. Saving the site hours SHALL send the targets the page read, unchanged.

A site coordinator SHALL see the rows, the hour pickers and Save. Any other workspace admin SHALL see the same values as text, such as "Saturday · 10 am – 4 pm" and "Tuesday · Closed", with no inputs. The save SHALL be refused with `VALIDATION`, naming the field, for:
- an open day whose close hour is not after its open hour;
- an hour outside 0–24;
- a weekday key outside Monday to Sunday;
- a target outside 0–9 or not a whole number.

Changing site hours SHALL NOT change or remove any shift.

#### Scenario: Setting site hours
- **WHEN** a site coordinator opens Tuesday and Thursday from 5 pm to 8 pm and Saturday from 10 am to 4 pm, and presses Save
- **THEN** the card shows those hours with every other day closed, and the Schedule shows three columns on Tuesdays and six on Saturdays

#### Scenario: A close hour before the open hour
- **WHEN** a site coordinator sets Saturday to open at 4 pm and close at 10 am, and presses Save
- **THEN** the save is refused naming Saturday's hours, and nothing changes

#### Scenario: The defaults
- **WHEN** an admin opens Season settings in a workspace that never saved this card
- **THEN** every day reads Closed, nothing on the page names a target, and the Schedule counts 2 preparers, 1 reviewer and 1 on site as needed

#### Scenario: An admin who is not a site coordinator
- **WHEN** a staff member with the Admin role who is not a site coordinator opens Season settings
- **THEN** the site hours are shown as text with no inputs and no Save for the card

#### Scenario: Saving hours keeps the targets
- **WHEN** a workspace's stored targets are 3, 2 and 1, and a site coordinator changes Saturday's hours and presses Save
- **THEN** the hours change and the stored targets are still 3, 2 and 1

### Requirement: Season settings exports the season and shows the last export
Season settings SHALL end with one row of buttons, not cards: "Export this season…", "Start next season…" (capability `season-rollover`) and "Pause service", each only for the people who may use it. Under the row SHALL be one line: "Last export: <name> · <Mon D, h:mm am/pm>" (New York time) for the latest export of the current season (capability `season-export`), or "No export yet this season." when there is none.

Every workspace admin SHALL see the line. A cleared site coordinator SHALL also see "Export this season…". A site coordinator who is not cleared SHALL see "Finish your setup for this season to export." instead. Any other workspace admin SHALL see no button.

#### Scenario: A site coordinator before any export
- **WHEN** a site coordinator opens Season settings in a season with no export
- **THEN** the page says "No export yet this season." and offers "Export this season…"

#### Scenario: An admin who is not a site coordinator
- **WHEN** site coordinator Dana Wu exported at 3:05 pm on Nov 27, and an Admin who is not a site coordinator then opens Season settings
- **THEN** the page reads "Last export: Dana Wu · Nov 27, 3:05 pm" and has no export button

#### Scenario: An uncleared site coordinator
- **WHEN** a site coordinator who is not cleared opens Season settings
- **THEN** the page shows the Last export line and "Finish your setup for this season to export.", and no "Export this season…"

#### Scenario: After the next season starts
- **WHEN** a season was exported, and a site coordinator then starts the next season
- **THEN** Season settings shows "No export yet this season." for the new season

### Requirement: Season settings has a button that pauses ViTally
For a site coordinator only, the row of buttons at the end of Season settings SHALL hold "Pause service". Any other workspace admin SHALL NOT see it. Confirming its dialog SHALL pause the workspace, and the site coordinator's window SHALL then show the paused screen with "Resume service".

#### Scenario: A site coordinator pauses from Season settings
- **WHEN** a site coordinator presses "Pause service" and then the dialog's "Pause service"
- **THEN** the workspace is paused, and their window shows the paused screen with "Resume service"

#### Scenario: An admin who is not a site coordinator
- **WHEN** a staff member with the Admin role who is not a site coordinator opens Season settings
- **THEN** there is no "Pause service"
