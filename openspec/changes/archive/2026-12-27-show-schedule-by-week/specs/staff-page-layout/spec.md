## MODIFIED Requirements

### Requirement: Every staff page has one header
Every staff page past the setup screen SHALL start with one header holding the page's title as its only level-1 heading, the check-in control (capability `volunteer-check-in`), and the page's actions if it has any, except that All cases SHALL have Add a case, and the Roster Add a volunteer, at the right of the filter menus, and the Schedule SHALL have Add shift and Add check-in in the chosen day's header. A long client name in the case page's title SHALL NOT be cut off; when it doesn't fit beside the check-in control, the control SHALL go under it. Season settings, Post an update, Volunteers, My profile, Schedule, All cases and the case page SHALL show no capitals line and no intro sentence. The work board SHALL show the line "Volunteer workspace" and Follow-ups "Office workspace" above the title (the work board's is for screen readers only while its list is compact), and neither SHALL show an intro sentence. Add a case SHALL keep its line, intro and way back.

#### Scenario: Season settings
- **WHEN** an admin opens Season settings
- **THEN** its header shows the title and the check-in control, with no line above the title

#### Scenario: The work board
- **WHEN** a volunteer opens the work board
- **THEN** "Work board" appears as a heading once

#### Scenario: A long name on a phone
- **WHEN** a volunteer opens the case of "Maximiliana Alexandrovna Featherstonehaugh-Montgomery" at 360 px
- **THEN** the whole name shows across the full width, with the check-in control under it
