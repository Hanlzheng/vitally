## MODIFIED Requirements

### Requirement: Someone with one side or none works as before
A cleared staff member with one side SHALL work on that side, with no workspace switch. Someone with neither side who does not see every case (capability `case-visibility`) SHALL get the Work board page with no board on it: "You don't work on client cases in ViTally, so none are listed here. Your schedule and updates are in the menu." It SHALL have no tabs, search or filters, and the window SHALL ask for no case. The side is a view choice: the database SHALL keep checking every capability on every action, and the side SHALL grant nothing.

#### Scenario: An Intaker lands in the office
- **WHEN** a cleared Intaker (`receive_documents`, `assist`) who is not a Preparer or Reviewer signs in
- **THEN** they see Follow-ups and no workspace switch

#### Scenario: Admin only
- **WHEN** a cleared Admin who is not a Preparer or Reviewer signs in
- **THEN** they see Follow-ups and All cases, as before, and no workspace switch

#### Scenario: Preparer or Reviewer only
- **WHEN** a cleared Reviewer with no office capability signs in
- **THEN** they see the Work board, as before, and no workspace switch

#### Scenario: No capabilities
- **WHEN** a cleared Greeter signs in
- **THEN** they see that note on the Work board page, no case, and no workspace switch

### Requirement: An Intaker's Follow-ups lists only what they can act on
For a staff member on the office side who does not see every case (capability `case-visibility`), Follow-ups SHALL list only:
- with `assist`: help requests that are open, or assigned to them;
- with `receive_documents`: every case waiting for documents that has an open document request, whether or not the client has an account, with the **Find a client** box above the list (capability `case-visibility`).

The kind filter SHALL offer only those kinds. A help request assigned to them SHALL open the office case page when it names a case. An open help request's row and a documents row SHALL NOT link to the case.

A documents row SHALL show the client number, name, language, the documents still missing, the phone masked until revealed, the best time and note for contact, how long the case has waited, and the last contact, or "No contact yet". It SHALL offer **Log contact**, and **Documents**, which opens the client's documents. **Record document received** SHALL be offered there only for a client without an account. A person who sees every case SHALL keep the queue they had: the full one with effective `admin`, and for a site coordinator without it, the rows their roles gave them before.

#### Scenario: Help taken by someone else
- **WHEN** an Intaker opens Follow-ups and one help request is open, one is assigned to them, and one is assigned to someone else
- **THEN** Follow-ups lists the first two and not the third

#### Scenario: Documents from a client with an account
- **WHEN** an Intaker opens Follow-ups and two cases wait for documents with an open request, one office-owned and one whose client has an account
- **THEN** Follow-ups lists both, both can be called and logged on, and only the office-owned one offers Record document received

#### Scenario: What a documents row says
- **WHEN** Lena Ortiz's case has waited six days for a W-2 and a 1099-INT, and Morgan Lee phoned yesterday with no answer
- **THEN** the row names both documents, says six days, and shows that call's time, method, outcome and Morgan Lee's name

#### Scenario: A site coordinator who is an Intaker
- **WHEN** a site coordinator whose only role is Intaker opens Follow-ups
- **THEN** it lists the rows it listed before, each opening its case, with no Find a client box

#### Scenario: The admin's queue is unchanged
- **WHEN** an Admin opens Follow-ups
- **THEN** it lists every kind of row it listed before
