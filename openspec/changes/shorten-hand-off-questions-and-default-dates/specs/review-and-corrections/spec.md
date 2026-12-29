## MODIFIED Requirements

### Requirement: Sending a return to review requires the preparer questionnaire
`SUBMIT_REVIEW` and `RESUBMIT_REVIEW` SHALL each carry a preparer questionnaire. The database SHALL refuse the action with `VALIDATION` unless all four answers are valid, and a refused action SHALL change nothing: no stage move, no new preparation version, no stored answer, no history line. The answers are:
1. "Intake confirmed by", who confirmed the intake information with the preparer: `client`, `spouse` or `other`. `other` SHALL require a name of 1 to 120 characters, and the name SHALL be absent otherwise. "Way of interviewing", how they confirmed it: `phone`, `in_person`, `text`, `email` or `video`;
2. "Shaded area of the 13614-C completed", which SHALL be true;
3. "PA State return: State Forgiveness set to Y", which SHALL be true on every case;
4. "Date ready for review in TaxSlayer", the date the return was marked ready to review in TaxSlayer (TSO), a calendar date with no time.

The form SHALL ask them under the quoted labels, and SHALL label the name "Name". It SHALL sit inline in "Your next step", never in a dialog, and SHALL fill in today's date for answer 4. `RESUBMIT_REVIEW` SHALL still require its `resolution` text. A payload with any key outside these SHALL be refused.

#### Scenario: A complete questionnaire sends the return to review
- **WHEN** the case's preparer, on a case at Filing in progress (preparing), answers client / phone, ticks both confirmations, keeps today's date and records that preparation is complete
- **THEN** the case moves to Pending review (`review_ready`) at the next preparation version, and the answers are stored for that version

#### Scenario: An unticked State Forgiveness confirmation is refused
- **WHEN** the preparer sends `SUBMIT_REVIEW` with `stateForgivenessSet` false
- **THEN** the database refuses it with `VALIDATION`, and the case's stage, revision and preparation version are unchanged

#### Scenario: Other needs a name
- **WHEN** the preparer answers `other` for who confirmed the intake and gives no name
- **THEN** the database refuses the action with `VALIDATION`

#### Scenario: The old empty payload is refused
- **WHEN** a browser sends `SUBMIT_REVIEW` with an empty payload
- **THEN** the database refuses it with `VALIDATION`

#### Scenario: The date defaults to today
- **WHEN** the preparer opens "Your next step" on a case at Filing in progress (preparing)
- **THEN** the preparer form is shown inline, and its TaxSlayer date input holds the browser's current local date

### Requirement: Approving a review requires the reviewer questionnaire
`APPROVE_REVIEW` SHALL carry a reviewer questionnaire. The database SHALL refuse the approval with `VALIDATION`, changing nothing, unless:
1. "Date completed in TaxSlayer", the date the return was marked completed in TaxSlayer (TSO), is given;
2. "PA forgiveness (Schedule SP)" is `eligible` or `not_eligible`;
3. "Went over the return?" is yes or no. When yes, "Date", the date gone over, SHALL be given, and "How" (`in_person`, `phone`, `video` or `other`) MAY be given. When no, neither SHALL be present;
4. "Way to sign Form 8879" is `portal` ("E-sign", in the TaxSlayer Customer Portal) or `in_person` ("In person");
5. an appointment to sign, a date and time to the minute, is given when answer 4 is `in_person` and the case's intake answer `service` is not `same_day`, and is absent otherwise.

The form SHALL ask them under the quoted labels. Remarks SHALL be optional free text of at most 2000 characters. On a case at Review in progress (`reviewing`), the form SHALL sit inline in "Your next step", directly above the Approve button, never in a dialog. It SHALL fill in today's date for answer 1.

#### Scenario: A complete reviewer questionnaire approves the review
- **WHEN** the case's reviewer gives today's date, eligible, yes with today's date and phone, and portal, and approves
- **THEN** the case moves to Ready to exit (`review_approved`), and the answers are stored for that review attempt

#### Scenario: The form is above Approve
- **WHEN** the reviewer opens "Your next step" on a case at Review in progress
- **THEN** the reviewer questionnaire is shown inline, and the Approve button follows it, with no dialog

#### Scenario: Yes without the date is refused
- **WHEN** the reviewer answers yes to going over the return and gives no date
- **THEN** the database refuses the approval with `VALIDATION`, and the review attempt stays active

#### Scenario: An in-person signing on a drop-off case needs an appointment
- **WHEN** the case's `service` is `drop_off` and the reviewer chooses in person with no appointment
- **THEN** the database refuses the approval with `VALIDATION`

#### Scenario: A same-day case signs in person without an appointment
- **WHEN** the case's `service` is `same_day` and the reviewer chooses in person
- **THEN** the form asks no appointment, and the database accepts the approval without one and refuses one that is sent

#### Scenario: An appointment with seconds is refused
- **WHEN** the reviewer sends an appointment of `2026-11-02T14:30:15`
- **THEN** the database refuses the approval with `VALIDATION`

### Requirement: Going over the return is prefilled from the contact log
When the reviewer form opens, it SHALL look in the case's contact log for entries with purpose "go over tax return" (`go_over_return`) and outcome reached, in either direction. If there is one, the form SHALL start with going over the return answered yes, and with the date and how taken from the entry with the latest contact time:
- the date is that contact time's date in America/New_York;
- how is in person, phone or video for those methods, and other for text or email.

If there is none, the date SHALL start at the current date in America/New_York, and going over the return and how SHALL start unanswered. A reached contact for any other purpose, or a go-over contact with any other outcome, SHALL NOT count.

When a reached go-over contact is logged while the form is open, a starting date the reviewer has not changed SHALL become that contact's date, with yes and how filled in as above. Whatever the reviewer already answered or changed SHALL stay.

A starting date the reviewer has not changed SHALL NOT count as unsaved input when they leave the case page. The date SHALL be sent only when the answer is yes. The reviewer SHALL be able to change every prefilled answer, and the database SHALL check a prefilled answer exactly like a typed one.

#### Scenario: A logged go-over call prefills yes
- **WHEN** the case's contact log holds an outgoing phone call on 10/14/2026 at 3:05 PM, purpose go over tax return, outcome reached, and the reviewer opens the approval form
- **THEN** the form shows yes, 2026-10-14 and Phone

#### Scenario: The latest of two is used
- **WHEN** the log holds a reached go-over phone call on 10/12 and a reached go-over in-person visit on 10/15
- **THEN** the form shows yes, 2026-10-15 and In person

#### Scenario: The client wrote in
- **WHEN** the only go-over entry is an incoming email, which the log stores as reached
- **THEN** the form shows yes, its date, and Other

#### Scenario: Another purpose prefills nothing
- **WHEN** the only reached contact has purpose request documents, and another go-over call has outcome no answer
- **THEN** going over the return and how start unanswered, and the date holds today's date in New York

#### Scenario: The starting date is New York's
- **WHEN** the log holds no reached go-over contact, and the reviewer opens the approval form at 10:30 PM on 10/19/2026 in New York, when it is already 10/20 in UTC
- **THEN** the date holds 2026-10-19

#### Scenario: A contact logged while the form is open
- **WHEN** the approval form is open with its starting date unchanged, and a reached go-over phone call of 10/17/2026 is logged
- **THEN** the form shows yes, 2026-10-17 and Phone

#### Scenario: A changed date stays when a contact is logged
- **WHEN** the reviewer has changed the date to 2026-10-18, and a reached go-over phone call of 10/17/2026 is then logged
- **THEN** the date still holds 2026-10-18

#### Scenario: The starting date is not unsaved input
- **WHEN** the reviewer opens the approval form, changes nothing and leaves the case page
- **THEN** ViTally does not ask "Leave without saving?"

#### Scenario: No with the starting date
- **WHEN** the reviewer answers no and leaves the starting date as it is
- **THEN** the approval is accepted, and no go-over date is stored

### Requirement: The sign-8879 answer defaults from the client's service
The reviewer form SHALL preselect answer 4 from the case's intake answer `service`: `same_day` SHALL preselect in person, `online` SHALL preselect the Customer Portal, and `drop_off` or no answer SHALL preselect nothing. The reviewer SHALL be able to choose either option on any case. The database SHALL accept either for any `service`.

#### Scenario: Online defaults to the Customer Portal
- **WHEN** the reviewer opens the approval form on a case whose `service` is `online`
- **THEN** "E-sign" is selected

#### Scenario: Drop-off has no default
- **WHEN** the reviewer opens the approval form on a case whose `service` is `drop_off`
- **THEN** neither signing option is selected

#### Scenario: Online may still sign in person
- **WHEN** a case's `service` is `online` and the reviewer chooses in person with an appointment
- **THEN** the approval is accepted

### Requirement: The reviewer questionnaire records the Exit Form results
The reviewer questionnaire SHALL hold three optional Exit Form groups: Federal, State, and Local (the form's "Other Tax"). Federal and State SHALL appear at most once each. Local SHALL accept up to five entries, at most one per type. A group that is present SHALL have a filing method (`efile` or `paper`) and a result (`refund`, `owe` or `none`).

In the form, Federal, State and each Local type SHALL be a collapsible group, closed until the reviewer opens it. A group the reviewer filled in SHALL stay open when the form is shown again after a refusal. Each group's debit date SHALL start at the current date in America/New_York plus seven days, and the reviewer SHALL be able to change it. Each group SHALL have a "Clear this section" button that empties every other field in that group and puts its debit date back to that starting date, so a group filled in by mistake can be left out again.

A starting debit date SHALL NOT count as an answer: by itself it SHALL NOT open its group, put the group into the questionnaire, or count as unsaved input when the reviewer leaves the case page. A debit date SHALL be sent only for an amount owed by direct debit.

A refund or an amount owed SHALL carry an amount from 0.00 to 999,999.99 with at most two decimal places. A result of `none` SHALL carry no amount. A refund SHALL say direct deposit or check. An amount owed SHALL say direct debit, with a debit date, or mail check.

Each Local entry SHALL have a type: `NPT`, `BIRT`, `EET`, `SIT` or `PAIBWTR`, shown with those labels (PAIBWTR is the Philadelphia Wage Tax refund petition). Tax year, date, client number and taxpayer name SHALL NOT be asked; they come from the case.

The Exit Form SHALL store only the payment method (direct deposit, check, direct debit or mail check), the amounts and the debit date. It SHALL NEVER store an account number, a routing number or any other banking detail. This revises historical ruling R28, which allowed no refund, banking or amount field in the review workflow. Any group that breaks these rules, or that carries any key outside them, SHALL refuse the approval with `VALIDATION`.

#### Scenario: No Exit Form groups at all
- **WHEN** the reviewer fills in answers 1 to 5 and no Exit Form group
- **THEN** the approval is accepted

#### Scenario: The groups start closed
- **WHEN** the reviewer opens the approval form
- **THEN** Federal, State, and the Local groups NPT, BIRT, EET, SIT and PAIBWTR are each collapsed, and each opens on its own

#### Scenario: A group chosen by mistake can be cleared
- **WHEN** the reviewer picks "Paper" in the Local EET group by mistake and presses its "Clear this section" button
- **THEN** every field in that group is empty again except its debit date, which holds its starting date, and approving with no other Exit Form group is accepted

#### Scenario: A refund needs its amount and how it is paid
- **WHEN** the Federal group says e-file and refund with no amount
- **THEN** the database refuses the approval with `VALIDATION`

#### Scenario: Two Local entries of different types
- **WHEN** the reviewer adds a Local NPT entry (e-file, owe 120.00, mail check) and a Local BIRT entry (paper, none)
- **THEN** the approval is accepted and both entries are stored

#### Scenario: The same Local type twice is refused
- **WHEN** the reviewer adds two Local entries of type `SIT`
- **THEN** the database refuses the approval with `VALIDATION`

#### Scenario: Banking details are refused
- **WHEN** the Federal group says refund by direct deposit and also carries an `accountNumber` or a `routingNumber`
- **THEN** the database refuses the approval with `VALIDATION`, and nothing is stored

#### Scenario: A direct debit needs its date
- **WHEN** the State group says owe 45.50 by direct debit with no debit date
- **THEN** the database refuses the approval with `VALIDATION`

#### Scenario: The debit date starts a week from today
- **WHEN** the reviewer opens the approval form at 10:30 PM on 10/19/2026 in New York, when it is already 10/20 in UTC, and chooses Owe and Direct debit in the State group
- **THEN** its debit date holds 2026-10-26, and the reviewer can change it

#### Scenario: Untouched groups stay out
- **WHEN** the reviewer opens the approval form and fills in no Exit Form group
- **THEN** every group is closed, leaving the case page does not ask "Leave without saving?", and an approval stores no group

#### Scenario: Clearing puts the debit date back
- **WHEN** the reviewer changes the debit date of the State group and presses its "Clear this section" button
- **THEN** its debit date holds the starting date again

#### Scenario: A refund stores no debit date
- **WHEN** the reviewer approves with a Federal group of e-file and a refund of 120.00 by check
- **THEN** the stored Federal group has no debit date

### Requirement: Staff see the answers on the case page, and clients never do
Every staff member who can open a case SHALL see, in its Case details' review, the preparer answers for each preparation version and the reviewer answers for each approved attempt. A version or attempt with no stored questionnaire SHALL read "No questionnaire was recorded for this version."

The answers SHALL be named in the forms' words: "Intake confirmed by", "Way of interviewing", "Shaded area of the 13614-C completed", "PA State return: State Forgiveness set to Y", "Date ready for review in TaxSlayer", "Date completed in TaxSlayer", "PA forgiveness", "Went over the return" and "Way to sign Form 8879".

While a case is at Review in progress (`reviewing`) and its current version is not its first, "Your next step" SHALL show the reviewer the previous preparer answers next to the current ones, under the same names, and SHALL mark each answer that changed.

A client session SHALL be able to read neither questionnaire table: row-level security SHALL return no rows to an applicant, and the client adapter SHALL never request them. The client SHALL learn only how and when they will sign (capability `case-lifecycle`), never an answer, amount or payment method.

#### Scenario: The office sees a reviewer's answers
- **WHEN** an office persona opens an approved case
- **THEN** the review panel shows the completed date, PA forgiveness, going over, the signing method and appointment, the Exit Form groups and the remarks

#### Scenario: The reviewer compares two submissions
- **WHEN** the reviewer opens a resubmitted case at Review in progress whose confirmation method changed from phone to in person
- **THEN** "Your next step" shows both versions' answers side by side, with "Way of interviewing" marked as changed

#### Scenario: A client session reads nothing
- **WHEN** a signed-in applicant selects from `preparer_questionnaires` and `reviewer_questionnaires` for their own case
- **THEN** both queries return no rows

#### Scenario: A case reviewed before this change
- **WHEN** staff open a case whose review was approved before the questionnaires existed
- **THEN** that attempt reads "No questionnaire was recorded for this version."
