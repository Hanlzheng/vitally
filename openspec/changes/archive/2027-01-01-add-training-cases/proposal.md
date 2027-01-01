## Why

Volunteers need practice cases on the training site by January 3, 2027, and more as they use them up. Today the only tool that builds cases runs on a local stack and replaces its previous set. Entering each case by hand is slow, and the cases would not match a fixed set of papers and answer keys.

## What Changes

- A new admin command, `tools/admin/training-cases.mjs`, adds copies of six practice scenarios to the training project.
- Each scenario is one JSON file that the team can correct without touching code. Names, addresses and employers come from lists.
- A copy starts waiting for a preparer, or at Pending review.
- The command is a dry run unless `--apply` is given. The same seed never makes a duplicate, and running it again deletes nothing.
- It creates two fictional staff members, Practice Office and Practice Preparer, whose accounts can't sign in.
- It writes a local CSV with what is needed to produce each case's papers.
- It refuses any project but the training project, and any season but 2027.
- The setup guide gains the commands, instructions for the person running training, and a note for next year.

Not included: a migration, any screen change, closing or deleting cases, client-account cases, the papers and answer keys themselves, and the client folder link.

## Capabilities

### New Capabilities

- `training-cases`: where and when the command may run, what each copy contains and how copies differ, the two practice staff accounts, re-runs, and the CSV.

### Modified Capabilities

None.

## Impact

- **New files:** five modules and seven data files under `tools/admin/`, and two test files.
- **Changed code:** `actAs` and `callRpc` move from `seed-cases.mjs` to a shared file, and `seed-cases.mjs` still exports them. The local seed behaves as before.
- **Database:** no migration. It uses existing RPCs, and the private function that the roster command already uses to add staff.
- **Site:** no change, and nothing to deploy.
- **Training site:** two more people on the Roster and in every update's audience.
- **Documents:** `docs/setup.md` and `docs/developer/backend.md`.
