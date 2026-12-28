## Why

Form 13614-C Rev. 10-2026 no longer asks whether a client worked in another state, so for tax year 2026 staff learn about a possible second state return only from the W-2s. Staff also have to ask every client whether one bank account may be used for federal, state and city taxes. PCDC wants the intake to ask both before the 2027 season opens on February 1. Issue #334.

## What Changes

**Which states the client worked in (new, tax year 2026 on)**
- A required question right after "Did you live in two or more states": PA, NJ, DE, NY, another state, did not work, or not sure. The client can choose several.
- It covers the spouse when a joint return is possible.
- "Another state" opens an optional text.

**One bank account for all taxes (new, tax year 2026 on)**
- A required question, shown when the client chose direct deposit for a refund or a bank account for a balance due: Yes, No (a different account or method), or not sure.
- A hint says it is a preference, not permission to take money, and that staff confirm the amount and date before any payment.
- No routing or account number is asked for or stored.

**Where the answers show**
- Staff see them in "What the client told us", with "Not sure" flagged, and the season export includes them.
- They never print on the draft 13614-C or the preparer's editing copy, not even as a "Not sure" line.

**What stays the same**
- Tax year 2025: every question, text and draft.
- Cases already submitted: nothing is filled in, and no later step is blocked. Staff see "Not answered".

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `client-intake`: the two PCDC questions from tax year 2026, when they show, and submitted cases without them.
- `draft-13614c`: PCDC's own questions never print.
- `staff-case-work`: "Not sure" is flagged in an answer with several choices.
- `season-export`: the two answers are exported.

## Impact

- Content: `docs/intake-questions/` (both versions), `src/intake-catalogue-data.mjs`, `src/zh-hant.mjs`.
- Code: `tools/build-intake-catalogue.mjs` (OR in a show-if, the sub-step lists), `src/draft-form.mjs`, `src/staff-views.mjs`, `src/sample-data.mjs`.
- Database: one generated catalogue migration, with the next free number when the PR opens. No hand-written SQL.
- Deploy: the migration goes to hosted just before the merge (design, Migration Plan).
- Checks: unit, `build:hant -- --check`, database, sign-in with the tax-year-2026 browser test, and the story.
