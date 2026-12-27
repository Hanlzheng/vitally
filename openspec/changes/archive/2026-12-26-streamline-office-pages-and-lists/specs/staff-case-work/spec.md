## ADDED Requirements

### Requirement: The case page offers each draft form as one menu
Staff who can open a case's drafts SHALL have two menus on its Intake answers: "Draft 13614-C", with English, 简体中文 and 繁體中文, and "Draft 14446", with English and 繁體中文. Choosing a language SHALL open that draft in a new tab, with the waiting page, the file name and the errors the drafts have. The menus SHALL follow the keyboard rules of the filter menus (capability `staff-page-layout`), and a screen reader SHALL hear the form and the language of each choice. On a phone the two menus SHALL be side by side.

#### Scenario: Opening a Chinese draft
- **WHEN** a preparer opens "Draft 13614-C" and chooses 繁體中文
- **THEN** the 繁體 draft of the case opens in one new tab, and the keyboard is back on the menu's button

#### Scenario: Form 14446 has no 简体
- **WHEN** a preparer opens "Draft 14446"
- **THEN** it offers English and 繁體中文 only

#### Scenario: A screen reader
- **WHEN** a screen reader reaches the third choice of "Draft 13614-C"
- **THEN** it says "Draft 13614-C, 繁體中文"

## MODIFIED Requirements

### Requirement: The work board finds a case from one small box
The work board SHALL have a search box with a magnifier button inside it and no separate Find button. Enter or the magnifier SHALL search. It SHALL accept a client's name, a client number of the current season or an Application ID, and SHALL find a case in any stage, whether or not a tab lists it. Its placeholder SHALL name all three.

A name SHALL be matched by any part of it, in any letter case, with accents ignored, and with the first and last names in either order. A Chinese name SHALL be found by one character or more, with or without a space, family name first or last. Digits, with or without "#", SHALL be a client number. Up to three letters SHALL be looked for in names only.

The search SHALL look only at cases the window already lists for this person. The search text SHALL NOT go into the page's address, and a searched name SHALL NOT be kept after a reload. While a search is on, the board SHALL say "Search results" and offer Clear search.

#### Scenario: A closed case
- **WHEN** a volunteer types a closed case's Application ID and presses Enter
- **THEN** the case shows under "Search results"

#### Scenario: The magnifier
- **WHEN** they type "1044" and press the magnifier
- **THEN** this season's client #1044 shows

#### Scenario: Part of a name
- **WHEN** a volunteer types "garc" and José García's case is in filing
- **THEN** García's case shows under "Search results"

#### Scenario: Accents and order
- **WHEN** they type "garcia jose"
- **THEN** the same case shows

#### Scenario: A Chinese name
- **WHEN** a client's first name is 华 and last name 李, and a volunteer types "李华"
- **THEN** their case shows

#### Scenario: Reloading after a name search
- **WHEN** a volunteer searches for "garcia" and reloads the page
- **THEN** the board shows its tab with no search, and neither the address nor the window's saved state holds the name

### Requirement: A viewer who works on the case can reveal the phone
When the chosen persona may see the case's contact details, the mask SHALL carry an eye icon and SHALL reveal the full number on pointer hover, on keyboard focus and on a tap. The persona may see them when it has `admin` or `followup`, or when it is the case's preparer or reviewer. The notes that explain it SHALL use words that hold on a phone too, such as "select a number to see it". After the viewer clicks or taps the mask, the full number SHALL stay shown until focus leaves it, so it can be selected and copied. It SHALL be hidden again once focus leaves. There SHALL be no copy button. The full number SHALL be present only as page text, never in a `title`, `aria-label` or any other attribute. Screen readers SHALL read the full number.

#### Scenario: Hover reveals the number
- **WHEN** Alex has claimed the case and moves the pointer over the masked phone
- **THEN** `(215) 555-0123` is shown in place of the mask

#### Scenario: Keyboard focus reveals the number
- **WHEN** Sam tabs to the masked phone on any case
- **THEN** the full number is shown while the mask has focus

#### Scenario: A click keeps the number shown until focus leaves
- **WHEN** Alex clicks the masked phone on a case Alex prepares and moves the pointer away
- **THEN** the full number stays shown
- **AND WHEN** focus moves elsewhere
- **THEN** the mask shows again

#### Scenario: A realtime update keeps a revealed number revealed
- **WHEN** Alex has the masked phone focused, so the number is revealed, and a realtime update redraws the case page
- **THEN** the mask still has focus and the full number stays shown

#### Scenario: No attribute carries the number
- **WHEN** the case page is rendered for a viewer who may see the number
- **THEN** no attribute in the page contains the phone's digits beyond the last four

#### Scenario: Tapping on a phone
- **WHEN** Alex taps the masked phone of a case Alex prepares, on a touch screen
- **THEN** the full number shows and stays until they tap elsewhere
