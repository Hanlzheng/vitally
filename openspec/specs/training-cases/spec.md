# training-cases Specification

## Purpose
Volunteers practise on the training site with fictional cases, each matched to a set of papers. An admin command adds those cases. This capability says where and when the command may run, what each case contains, how copies differ, how running it again behaves, and what it writes for the person making the papers.

## Requirements

### Requirement: The command runs only on the training project in season 2027
The training cases command SHALL run only when the approved hosted target is the project `wsidbnuvkrvknesrqswp`, named in the code. It SHALL refuse every other target before opening a connection, whatever the operator's settings say. It SHALL refuse, and write nothing, when the workspace's current season is not 2027, when ViTally is paused, when migration 079 is not applied, or when a label a chosen scenario uses doesn't exist.

#### Scenario: Another hosted project
- **WHEN** the operator's settings consistently name and confirm a different hosted project
- **THEN** the command is refused as a rejected target, and no connection is opened

#### Scenario: Another season
- **WHEN** the workspace's current season is 2026 or 2028
- **THEN** the command is refused with a message naming season 2027, and nothing is written

#### Scenario: A missing label
- **WHEN** a chosen scenario uses the label City Tax and the workspace has no label of that name
- **THEN** the command is refused with a message naming the label, and nothing is written

### Requirement: A dry run unless asked to write
Without `--apply`, the command SHALL write nothing to the database, to sign-in accounts or to disk. It SHALL make the same checks as a real run, and print each copy it would create with its scenario, set, start, name, address and employer, and whether the copy is new, unfinished or already there.

#### Scenario: A first dry run
- **WHEN** the operator runs the command without `--apply` on a workspace with no practice staff
- **THEN** it prints the copies as new, and no case, account, Roster entry or file is created

#### Scenario: The dry run matches the real run
- **WHEN** the operator runs the dry run and then the same command with `--apply`
- **THEN** the cases created are the ones the dry run printed

### Requirement: Scenario files are valid fictional intakes
Each scenario SHALL be one data file whose answers pass the tax-year-2026 intake, including the work-state and same-bank-account questions, with no required answer missing. Each SHALL have two or three fixed sets of amounts, and every set of a scenario SHALL name the same amounts. The files SHALL hold no Social Security number, no email address, and only phone numbers from 215-555-0100 to 215-555-0199.

There SHALL be six scenarios:
1. a single kitchen worker in Philadelphia with one W-2 that shows overtime, no tips, Mandarin, labelled City Tax;
2. a married couple with two children, Cantonese, two W-2s and one 1099-INT;
3. a retired widow with the senior wording, drop-off, with an SSA-1099, a 1099-R and a 1099-INT;
4. a single person who lives in Philadelphia and works in New Jersey, one W-2 with Pennsylvania tax withheld, labelled City Tax and Multi-state;
5. a college student with one W-2 and a 1098-T whose scholarship is smaller than the tuition, who answers "Not sure" to whether someone can claim them;
6. a single parent whose one child lived with them all year, one W-2 and a 1099-G that has not arrived.

#### Scenario: Every file is checked
- **WHEN** the unit tests run
- **THEN** each scenario in each of its sets has no missing and no invalid answer for tax year 2026

#### Scenario: A mistake in a file
- **WHEN** a scenario file has an answer the 2026 intake refuses
- **THEN** the command is refused before connecting, with a message naming the file and the question

### Requirement: Copies differ and are repeatable
The command SHALL add 1 to 20 copies of each chosen scenario. Each copy SHALL get its name, address, phone number, employer and set of amounts from the seed, the scenario, the start and the copy's number, and from nothing else. Copies under one seed SHALL NOT share a client name. A client's name SHALL NOT hold a copy number. Each case's Additional notes SHALL name its packet (scenario and set) and its employers.

#### Scenario: The same seed
- **WHEN** the plan is made twice with the same seed and options
- **THEN** both plans are identical

#### Scenario: More copies
- **WHEN** the plan for 5 copies is compared with the plan for 3 under the same seed
- **THEN** the first 3 copies of each scenario are the same in both

#### Scenario: The packet on the case
- **WHEN** a preparer opens a copy of scenario 1 with set B
- **THEN** its Additional notes read "Practice packet 1-B. Employer: " followed by the employer's name

### Requirement: A copy is ready to claim
Every copy SHALL be an office case with no client account, created and advanced only through the public RPCs, acting as Practice Office and Practice Preparer. It SHALL have no client folder link and no document request, and SHALL send no email. A copy SHALL start in one of two ways:
- **Waiting for a preparer:** screened, with every document it needs at Received. In scenario 6 the 1099-G SHALL NOT be received.
- **At Pending review:** prepared by Practice Preparer, with every document it needs at Verified, the volunteer section of the 13614-C filled in, and the preparer's hand-off form sent.

Scenario 6 SHALL have no Pending review copies. A volunteer SHALL NOT be able to claim a copy before it is complete.

#### Scenario: A waiting copy
- **WHEN** a waiting copy has been added, and a cleared preparer opens Unclaimed
- **THEN** the copy is listed, and the preparer can claim it

#### Scenario: A Pending review copy
- **WHEN** a Pending review copy has been added, and a cleared reviewer opens Unclaimed
- **THEN** the copy is listed with Practice Preparer as its preparer, and the reviewer can claim it

#### Scenario: The missing document
- **WHEN** a preparer claims a copy of scenario 6
- **THEN** its 1099-G is not received, and the preparer can request it

#### Scenario: Scenario 6 at Pending review
- **WHEN** the operator asks for Pending review copies of scenario 6
- **THEN** the command is refused before connecting

### Requirement: Practice staff cannot sign in
The command SHALL create two staff members if they don't exist: Practice Office with the Admin role, and Practice Preparer with the Preparer role, each with the confirmed certificates the role needs in the current season. Their addresses SHALL end in `.invalid`, and their accounts SHALL be banned from signing in before they are added to the workspace. Roles SHALL be saved acting as the site coordinator the operator names. The command SHALL refuse a name that isn't an active site coordinator, and SHALL refuse when a practice account is deactivated. It SHALL change no other person.

#### Scenario: A valid code doesn't work
- **WHEN** a correct one-time code is generated for Practice Preparer's address and submitted
- **THEN** sign-in is refused and no session is given

#### Scenario: A second run
- **WHEN** the command runs again and both people are set up
- **THEN** there are still exactly two practice staff, and neither their Roster entry nor their account has changed

#### Scenario: Not a site coordinator
- **WHEN** the operator names a staff member who is not a site coordinator
- **THEN** the command is refused, and nothing is written

### Requirement: Running again never duplicates or deletes
The command SHALL delete nothing. Running it again with the same seed SHALL create only copies that don't exist yet, and SHALL finish any copy an earlier run left unfinished. It SHALL leave a finished copy as it is, whatever volunteers have done with it. When someone else has moved an unfinished copy on, the command SHALL write nothing to it, SHALL report it with its client number, and SHALL go on with the other copies. When a stored copy's answers differ from the files, the command SHALL be refused before writing and SHALL say to use a new seed.

#### Scenario: The same command twice
- **WHEN** the same command with `--apply` runs twice
- **THEN** the second run creates no case and changes none

#### Scenario: A run that stopped
- **WHEN** a run stops part-way through a copy and the same command runs again
- **THEN** that copy is finished, and no second case exists for it

#### Scenario: Someone acted on an unfinished copy
- **WHEN** a run stopped part-way through a copy, an Admin finished its screening and a volunteer claimed it, and the same command runs again
- **THEN** that case is unchanged, the output names it and says what to do, and the other copies are added

#### Scenario: More copies later
- **WHEN** a seed was run with 2 copies, a volunteer has claimed one, and the seed runs again with 4 copies
- **THEN** 2 cases are added for each chosen scenario, and the claimed case is unchanged

#### Scenario: Answers changed in a file
- **WHEN** a scenario's answers are edited after its copies were created, and the same seed runs again
- **THEN** the command is refused and asks for a new seed, and nothing is written

### Requirement: The command writes a CSV for the papers
After a run with `--apply`, including one that stopped part-way, the command SHALL write `.vitally-runs/training-cases/seed-<seed>.csv` and print its full path. That folder SHALL be ignored by git. The file SHALL have one row for each finished copy of the seed, including copies from earlier runs: client number, scenario, set, start, the client's name, date of birth, address and phone number, the spouse's and household members' names and dates of birth, each employer's name and address, and every amount in the set. An amount another scenario uses SHALL be blank. The file SHALL hold no Social Security, employer ID or bank account number.

#### Scenario: The rows match the cases
- **WHEN** a run with `--apply` has finished
- **THEN** each row's client number, name and address are those of the case with that client number

#### Scenario: A later run with fewer scenarios
- **WHEN** a seed was run for every scenario and runs again for scenario 1 only
- **THEN** the CSV still lists that seed's copies of every scenario
