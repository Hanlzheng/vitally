# training-banner Specification

## Purpose
A slim strip that tells everyone on a training copy of ViTally to use made-up information only. It follows one setting in the site's public configuration.

## Requirements

### Requirement: A training site says so on every page
When the site's `public-config.json` holds `"training": true`, every page SHALL show a strip across the top: the landing page, sign-in, client pages, staff pages, and the setup, error and paused screens. Staff pages SHALL say "Training site. Use made-up information only." Pages for visitors and clients SHALL say it in their chosen language: in 简体 "培训网站，请只填虚构信息。", and in 繁體 the text generated from it. When the setting is missing or is anything but `true`, there SHALL be no strip.

#### Scenario: A client in 简体
- **WHEN** a client whose language is 简体 opens their application on the training site
- **THEN** the strip reads "培训网站，请只填虚构信息。"

#### Scenario: Changing language
- **WHEN** a visitor on sign-in switches to 繁體
- **THEN** the strip changes to 繁體 with the page

#### Scenario: A staff page
- **WHEN** a volunteer signs in on the training site
- **THEN** the strip reads "Training site. Use made-up information only."

#### Scenario: The setting is missing
- **WHEN** `public-config.json` has no `training` key
- **THEN** no page shows the strip

### Requirement: The training strip covers nothing
The strip SHALL be plain text with no button. It SHALL stay at the top while the page scrolls, and SHALL NOT cover, or be covered by, the side menu, its button, a page's header or a page's controls, at any width from 360 px, with the side menu open or closed. The one exception is the very bottom of a staff page, where the page's footer pushes the side menu up, as it does without the strip. It SHALL NOT be printed.

#### Scenario: The side menu on a phone
- **WHEN** a volunteer opens the side menu at 390 px on the training site
- **THEN** the strip, the menu's button and every item of the menu can be seen and pressed

#### Scenario: Printing
- **WHEN** a client prints their summary on the training site
- **THEN** the printed pages do not hold the strip

### Requirement: govitally.org is marked as a training site
The committed `public-config.json`, which govitally.org serves, SHALL hold `"training": true` until PCDC starts using the site with real clients.

#### Scenario: The hosted site
- **WHEN** anyone opens govitally.org
- **THEN** the strip shows
