## MODIFIED Requirements

### Requirement: Staff see one paused screen in place of every page
While their workspace is paused, a staff window SHALL show only the paused screen (and the training strip on a training site, capability `training-banner`), in English: "ViTally is paused", who paused it and when, that staff should use the paper forms until a site coordinator turns ViTally back on, and that input not saved before the pause wasn't kept. There SHALL be no reason field. The window SHALL keep the sign-out control and draw no sidebar, list or page. A site coordinator's paused screen SHALL also show "Resume service".

#### Scenario: A preparer's window when the pause lands
- **WHEN** a preparer has a case open and a site coordinator pauses the workspace
- **THEN** the preparer's window shows the paused screen with the pauser's name and the time, and the case page is gone

#### Scenario: A site coordinator resumes
- **WHEN** a site coordinator presses "Resume service" on the paused screen
- **THEN** the workspace is resumed, and their window loads again on their home screen

#### Scenario: A preparer has no resume
- **WHEN** a preparer sees the paused screen
- **THEN** there is no "Resume service"

### Requirement: Clients see that ViTally is temporarily unavailable
While their workspace is paused, a client window SHALL show only this (and the training strip on a training site, capability `training-banner`), in the client's language: "ViTally is temporarily unavailable. Anything you've already saved is safe. We'll restore service as soon as we can." In 简体: "ViTally 暂时无法使用。您已保存的资料不会丢失。我们会尽快恢复服务。" The 繁體 text SHALL be generated from the 简体. It SHALL NOT show a phone number, who paused it, or any mention of paper or Airtable. The language switcher and sign-out SHALL stay.

#### Scenario: A client in 简体
- **WHEN** a client whose language is 简体 has their application open and the workspace is paused
- **THEN** the window shows "ViTally 暂时无法使用。您已保存的资料不会丢失。我们会尽快恢复服务。" and nothing else from the application

#### Scenario: A client switches to 繁體
- **WHEN** that client switches to 繁體 on the paused screen
- **THEN** the generated 繁體 text is shown
