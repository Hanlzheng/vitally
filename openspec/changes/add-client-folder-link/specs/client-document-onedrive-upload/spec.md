## MODIFIED Requirements

### Requirement: Staff screens carry no OneDrive folder link

Staff screens SHALL NOT link to the client documents upload URL. The link is upload-only; staff open the OneDrive folder themselves. A case's own client folder link (capability `client-folder-link`) is a different link, and SHALL be the only OneDrive link a staff case page shows.

#### Scenario: A reported upload on the staff checklist
- **WHEN** a card is `sent` or a document request is awaiting verification
- **THEN** the staff screen shows when it was reported, with no "Open upload folder" link

#### Scenario: Both links are set
- **WHEN** the workspace has a client documents upload link, and a preparer opens a case with a client folder link
- **THEN** the case page links to the case's folder and not to the upload link
