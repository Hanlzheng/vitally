## MODIFIED Requirements

### Requirement: The draft comes in English and 繁體
The draft Form 14446 SHALL be offered in English and in Traditional Chinese, as "View Draft Form 14446" and "繁體中文版" on the client's summary page, next to the Print button, and in the "Draft 14446" menu on the staff answers panel (capability `staff-case-work`). No Simplified Chinese 14446 SHALL be offered. On a Simplified Chinese screen, the Traditional Chinese form SHALL be the Chinese option. Building either language SHALL write no message to the browser console.

#### Scenario: The summary page in Simplified Chinese
- **WHEN** a client using Simplified Chinese opens 9.2
- **THEN** the 14446 buttons offer English and 繁體中文版, and no 简体中文版

#### Scenario: The Traditional Chinese draft
- **WHEN** staff choose 繁體中文 in "Draft 14446" for a case
- **THEN** the draft opens PCDC's Traditional Chinese 14446, with page 3 filled and its typed signatures readable

#### Scenario: A quiet console
- **WHEN** a client opens either draft
- **THEN** no message appears in the browser console
