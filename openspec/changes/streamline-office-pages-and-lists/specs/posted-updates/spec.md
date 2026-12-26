## ADDED Requirements

### Requirement: Web addresses in an update's message are links
In the Notifications panel and in the preview, each `https://` address in an update's message SHALL be a link, for both types. The link SHALL show the whole address, open it in a new tab, and carry `rel="noopener noreferrer"`. An address SHALL end at a space or at the first character that cannot be in a web address. Closing punctuation, English or Chinese, SHALL stay outside the link, and so SHALL a closing bracket the address did not open. Everything else in the message SHALL be shown as the text that was typed, and no other kind of address SHALL become a link. A long address SHALL wrap rather than widen the page.

#### Scenario: An address in a sentence
- **WHEN** an office notice says "Sign up at https://example.org/shifts."
- **THEN** the panel shows a link reading "https://example.org/shifts", with the full stop after it as text

#### Scenario: Chinese text around an address
- **WHEN** a message says "请看https://example.org/a。谢谢"
- **THEN** the link is "https://example.org/a", and "。谢谢" is text

#### Scenario: Something that isn't https
- **WHEN** a message holds "javascript:alert(1)", "http://example.org" and "<b>now</b>"
- **THEN** none of them is a link or markup, and each shows as typed

## MODIFIED Requirements

### Requirement: The Post an update screen writes updates and shows a live preview
A ceiling admin, cleared or not, SHALL have a "Post an update" link in the sidebar and a screen titled "Post an update". Its New update form SHALL have:
- Type (IRS policy update or Office notice), Title and Message, with a note that web addresses starting with https:// become links;
- "Link to the IRS source (optional)", shown for IRS policy updates only;
- "Who sees it": All volunteers or Chosen roles, with a checkbox for each of the five roles when Chosen roles is picked;
- "Keep at the top until", a date that cannot be before today;
- "Ask volunteers to confirm they have read it";
- Save draft and Post update.

Where there is room, the form and the Preview SHALL be side by side; otherwise the Preview SHALL be under the form. The Posted updates table SHALL show every column and action without scrolling sideways, as short lines where it doesn't fit. A Preview SHALL show the update as volunteers will see it, updated as the admin types, with a line naming the audience and whether confirmation is asked. When an existing update is edited, the form SHALL be filled with it and SHALL offer Cancel. A posted update's form SHALL also offer "Ask everyone to read it again". A successful save SHALL clear the form and show a confirmation message. A failed save SHALL keep what was typed. When an edit is refused with `CONFLICT` because another admin saved the update first, the screen SHALL read the update again, keep what was typed, take the update's current revision and status for the next save, and say "Another admin changed this update" with their current title and message. Saving again SHALL replace their version with the typed one; Cancel SHALL leave theirs. This SHALL hold for draft, posted and unpublished edits.

#### Scenario: Enter in the title
- **WHEN** an admin presses Enter in the Title box
- **THEN** the update is saved as a draft, and nothing is posted

#### Scenario: Post an update
- **WHEN** an admin fills in an IRS policy update to All volunteers that asks for confirmation, and presses Post update
- **THEN** it is posted, the form is cleared, a message says it was posted, and it appears at the top of the Posted updates table

#### Scenario: Another admin saved first
- **WHEN** two admins edit the same posted or unpublished update, the first saves, and then the second saves
- **THEN** the second save is refused, the second admin's text stays in the form beside the first admin's title and message, and saving again replaces the first admin's version

#### Scenario: The preview follows the form
- **WHEN** an admin types a title
- **THEN** the preview shows that title without a save

#### Scenario: A volunteer has no link
- **WHEN** a staff member without `admin` in `people.capabilities` looks at the sidebar
- **THEN** there is no Post an update link, and the screen is not available to them
