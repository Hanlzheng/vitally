## MODIFIED Requirements

### Requirement: A case moves through the main chain of stages
A case SHALL be in exactly one of these stages. Each stage's key, as stored, and its staff name are:

| Key | Staff name |
|---|---|
| `draft` | Draft |
| `received` | Request sent |
| `screening` | Screening in progress |
| `awaiting_documents` | Waiting for documents |
| `preparation_ready` | Pending intake / filing |
| `preparing` | Filing in progress (preparing) |
| `corrections_required` | Corrections in progress |
| `review_ready` | Pending review |
| `reviewing` | Review in progress |
| `review_approved` | Ready to exit |
| `on_hold` | Hold |
| `ready_to_efile` | Ready to e-file |
| `efiled` | by filing method: Both e-filed (both returns e-filed), E-filed, PA on paper (federal e-filed, state on paper), E-filed, federal on paper (federal on paper, state e-filed); E-filed for a case e-filed before filing methods existed |
| `rejected` | Rejected |
| `accepted` | by filing method: Accepted (both e-filed), Accepted, PA on paper (federal e-filed, state on paper), Accepted, federal on paper (federal on paper, state e-filed), Paper (both on paper) |
| `closed` | Closed, followed by its reason's staff name when it has one (for example "Closed · Duplicate") |

The database SHALL refuse any other stage. The moves along the chain SHALL be:

| Move | From | To | Who |
|---|---|---|---|
| Submit, by a client | Draft | Request sent | the client |
| Submit, by the office (Add a case) | Draft | Screening in progress | an admin |
| Start screening | Request sent | Screening in progress | an admin |
| The intake check | Screening in progress | Pending intake / filing | an admin |
| Ask for documents | Screening in progress, Pending intake / filing | Waiting for documents | an admin |
| Verify the last open request | Waiting for documents; Hold from Waiting for documents | the stage the documents were asked from | an admin |
| Put on hold | Waiting for documents, Ready to exit | Hold | an admin |
| Got in touch | Hold | the stage it came from | an admin |
| Claim preparation | Pending intake / filing, no preparer | Filing in progress | a preparer |
| Send to review | Filing in progress | Pending review | the preparer |
| Claim review | Pending review, no reviewer | Review in progress | a reviewer who did not prepare it |
| Ask for corrections | Review in progress | Corrections in progress | the reviewer |
| Resubmit | Corrections in progress | Review in progress with the same reviewer, or Pending review when there is none who can take it (capability `review-and-corrections`) | the preparer |
| Approve | Review in progress | Ready to exit | the reviewer |
| Mark ready to e-file | Ready to exit | Ready to e-file | an admin |
| Mark e-filed | Ready to e-file | E-filed, or Accepted when no e-filed return is left waiting | an admin |
| Record filing result | E-filed | E-filed, Rejected or Accepted | an admin |
| Record filing result, for a return still waiting | Rejected | Rejected | an admin |
| Return to signing | Rejected, every return answered | Ready to exit | an admin |
| Withdraw | Request sent through Review in progress, and a Hold from Waiting for documents | Closed (withdrawn) | the case's client |
| Close unsigned cases (season end) | Ready to exit; Hold from Ready to exit | Closed (dismissed) | an admin |

Every other move along the chain SHALL be refused as not available.

Closing SHALL stay one move to Closed, by an admin, with a reason (see "A closed case records why it closed"). It SHALL be allowed from Request sent, Screening in progress, Waiting for documents, Pending intake / filing, Filing in progress, Corrections in progress, Pending review, Review in progress, Hold (whatever it came from) and Rejected, and from a draft the office owns. At Ready to exit and Ready to e-file it SHALL be allowed only with reason `withdrawn`, after the client contacts PCDC; any other reason SHALL be refused as not available. The season-end close (see "An admin closes unsigned cases at season end") is a separate move and SHALL be the only way to close a case at Ready to exit with reason `dismissed`. Closing SHALL be refused from E-filed, Accepted and Closed. A case SHALL receive its client number when it leaves Draft for any stage but Closed, including when the office's submit moves it straight to Screening in progress.

#### Scenario: The intake check waits for screening
- **WHEN** an admin records the intake check on a case at Request sent
- **THEN** it is refused as not available, and the case stays at Request sent

#### Scenario: An office case starts in screening
- **WHEN** an admin submits a case entered with Add a case
- **THEN** the case is at Screening in progress, with a client number

#### Scenario: A volunteer can't start screening or mark e-filing
- **WHEN** a preparer or reviewer tries to start screening, ask for documents, put a case on hold, mark ready to e-file, mark e-filed, record a filing result or return a case to signing
- **THEN** each is refused as forbidden, and nothing is recorded

#### Scenario: Closing after review is refused
- **WHEN** an admin tries to close a case at E-filed or Accepted with any reason, or at Ready to exit or Ready to e-file with any reason but Withdrawn
- **THEN** it is refused as not available

#### Scenario: Withdrawn before filing
- **WHEN** an admin closes a case at Ready to exit or Ready to e-file with reason Withdrawn
- **THEN** the case is Closed

#### Scenario: Closing during screening
- **WHEN** an admin closes a case at Screening in progress, with a reason
- **THEN** the case is Closed

#### Scenario: Closing a held signer
- **WHEN** an admin closes a Hold that came from Ready to exit, with reason Dismissed
- **THEN** the case is Closed

#### Scenario: Both on paper goes straight to Accepted
- **WHEN** an admin marks a case at Ready to e-file as filed with both returns on paper
- **THEN** the case is Accepted, with the staff name "Paper", and it never shows at E-filed

#### Scenario: Resubmitting returns to the reviewer
- **WHEN** the preparer resubmits a case at Corrections in progress whose reviewer is cleared and can review
- **THEN** the case is at Review in progress with that reviewer

### Requirement: A client may withdraw their own application
The client SHALL be offered **Withdraw this application** / 撤回此申请 on their progress page while the case is at Request sent, Screening in progress, Waiting for documents, a Hold that came from Waiting for documents, Pending intake / filing, Filing in progress, Corrections in progress, Pending review or Review in progress.

Its dialog SHALL require the box "I want to withdraw this application. My return will not be filed." / "我要撤回此申请。我的报税表将不会被递交。" to be ticked. The database SHALL refuse the move without it.

The move SHALL:
- close the case with reason `withdrawn`, cancelling open document requests and follow-ups as Close does;
- add the client's history line "You withdrew your application. Your return was not filed." / "您已撤回申请。您的报税表未递交。";
- add the staff history sentence "the client withdrew the application".

It SHALL have no undo. Only the case's own client SHALL be able to withdraw it, and no staff persona SHALL withdraw on a client's behalf through this move.

At Draft the button SHALL not be offered. At Ready to exit, a Hold that came from Ready to exit, Ready to e-file and Rejected, the client SHALL have no Withdraw button. The button SHALL be replaced by "To withdraw now, contact PCDC." / "如需撤回，请联系 PCDC。". After the client contacts PCDC, an admin closes the case with reason `withdrawn`. At E-filed, Accepted and Closed, the client SHALL see neither the button nor the line.

When the client withdraws a case at Filing in progress, Corrections in progress or Review in progress, an office follow-up with purpose `withdrawal_notice` SHALL open (capability `office-follow-up`). Follow-ups SHALL show it as "The client withdrew; tell <name> to stop work.", naming the case's preparer (or, at Review in progress, its reviewer). At Corrections in progress it SHALL name the preparer, although the case still has a reviewer. Withdrawing at any other stage SHALL open no follow-up.

When an admin closes a case before filing with Close, an office follow-up with purpose `withdrawal_notice` SHALL open, because a reviewed return that hasn't been transmitted is left in TaxSlayer. Closing before filing means with reason `withdrawn` at Ready to exit or Ready to e-file, or with any reason at a Hold that came from Ready to exit. Follow-ups SHALL show it as:
- "The client withdrew; make sure the return is not transmitted in TaxSlayer." for reason `withdrawn`;
- "The case was closed before filing; make sure the return is not transmitted in TaxSlayer." for any other reason when no return was filed;
- "The case was closed after a return was filed; make sure the rejected return is not transmitted again in TaxSlayer." for any other reason when a return was already filed before the case went back to signing (see "A close after a filing says what was filed").

Each notice SHALL stay open until someone resolves it, like any other follow-up. Closing a Hold that came from Waiting for documents SHALL open no notice. The season-end close of unsigned cases SHALL open no notice: its confirmation states once that none of the returns will be transmitted.

#### Scenario: Withdrawing before preparation
- **WHEN** a client at Pending intake / filing withdraws, ticking the box
- **THEN** the case is Closed with reason `withdrawn`, the client reads "You withdrew this application. Your return was not filed.", and no follow-up opens

#### Scenario: Withdrawing during preparation
- **WHEN** a client whose case Alex Rivera is preparing withdraws
- **THEN** the case is Closed, and Follow-ups shows "The client withdrew; tell Alex Rivera to stop work." until the office resolves it

#### Scenario: Too late for the button
- **WHEN** a client opens a case at Ready to exit
- **THEN** there is no Withdraw button, and the page says "To withdraw now, contact PCDC."

#### Scenario: Only the client
- **WHEN** a staff persona tries to withdraw a case
- **THEN** it is refused as forbidden, and nothing is recorded
- **AND WHEN** a different client tries to withdraw it
- **THEN** it is refused as not found, because that client can't see the case, and nothing is recorded

#### Scenario: Withdrawn after signing
- **WHEN** the client of a case at Ready to e-file contacts PCDC and an admin closes the case with reason Withdrawn
- **THEN** the case is Closed with reason `withdrawn`, and Follow-ups shows "The client withdrew; make sure the return is not transmitted in TaxSlayer." until the office resolves it

#### Scenario: A signer who can't be reached is closed before filing
- **WHEN** an admin closes a Hold that came from Ready to exit with reason Dismissed
- **THEN** the case is Closed, and Follow-ups shows "The case was closed before filing; make sure the return is not transmitted in TaxSlayer." until the office resolves it

#### Scenario: No line once filed
- **WHEN** a client opens a case at E-filed or Accepted
- **THEN** there is neither a Withdraw button nor "To withdraw now, contact PCDC."

#### Scenario: Closed before the second filing
- **WHEN** a case whose Pennsylvania return was accepted and federal return rejected is returned to signing, put on hold, and an admin closes the Hold with reason Dismissed
- **THEN** the case is Closed, and Follow-ups shows "The case was closed after a return was filed; make sure the rejected return is not transmitted again in TaxSlayer." until the office resolves it

#### Scenario: Withdrawing during corrections
- **WHEN** a client withdraws a case at Corrections in progress whose preparer is Alex Rivera and whose reviewer is Morgan Lee
- **THEN** Follow-ups shows "The client withdrew; tell Alex Rivera to stop work."

#### Scenario: Withdrawing during review
- **WHEN** a client withdraws a case at Review in progress whose reviewer is Morgan Lee
- **THEN** Follow-ups shows "The client withdrew; tell Morgan Lee to stop work."
