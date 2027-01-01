## Context

- The training site is the hosted project `wsidbnuvkrvknesrqswp`, in season 2027. A separate production project will exist later, and the guard must never accept it.
- `assertClassroomTarget` approves whatever project the operator's settings name. Changing those settings could point it at production, so on its own it isn't enough.
- RPCs act as `auth.uid()`. Staff RPCs need an active membership, an active account, and clearance for the season.
- Hosted tools already create accounts through the Auth admin API and add staff with `vitally_private.add_staff_member` (`roster.mjs`).
- The intake stores no employer and no amounts.

## Goals / Non-Goals

**Goals:**
- Practice cases that volunteers can claim at once, each matched to a set of papers.
- Repeatable runs: predictable, no duplicates, and safe to finish after a stop.
- Scenario facts that a non-developer can correct.

**Non-Goals:**
- A migration, a screen change or a badge for the practice staff.
- Closing or deleting practice cases.
- Producing the papers or answer keys.
- Support for other seasons or tax years.

## Decisions

### D1: The target is fixed in code
- **Choice:** `training-target.mjs` holds the project ref `wsidbnuvkrvknesrqswp` and the season 2027. It first compares the ref with the operator's setting, then runs `assertClassroomTarget`, which ties that setting to the API address and the database. The season, the pause state, migration 079 and the two labels are checked on the connection before anything is written.
- **Why:** pointing the settings at production can't pass. There is no `--target` option.
- **Rejected:** reading the project from `public-config.json`, which will name production later. A marker in the database would need a migration.

### D2: Scenarios are JSON files
- **Choice:** `tools/admin/training/scenario-<id>-<name>.json`, plus `lists.json` for names, addresses, phone numbers and employers. A unit test checks every file against the real 2026 catalogue.
- **Why:** the facts can be corrected without code. Scenario values are in plan.md, "Scenario facts".

### D3: How a copy is chosen
- **Choice:** a copy is identified by seed, scenario, start and copy number (1 to 20). Every value comes from those four, never from how many copies were asked for. Sets rotate, so any run of copies is balanced. Names are dealt without repeats inside one seed.
- **Why:** a larger N adds copies and changes none.

### D4: Re-runs use the receipts
- **Choice:** each step's action id is derived from the copy's identity and the step's name. Before a step, the command looks for a stored receipt with that id and skips the step if there is one. The last step's receipt marks a copy as finished.
- **Why:** no duplicates, and a stopped run carries on, with no record kept outside the database.
- **Someone acted on an unfinished copy:** before each step the command checks that the case is at the stage, and with the preparer, that the step expects. If not, it sets the copy aside: it writes nothing to it, names it in the output, leaves it out of the CSV and goes on.
- **Changed answers:** before writing, stored answers of existing copies are compared with the files. If any differ, the run is refused and asks for a new seed. Amounts aren't stored on a case, so correcting them only changes the CSV.
- **Rejected:** replaying the calls. A replay must match the first request exactly, and the revision and the hand-off date may differ on a later day.

### D5: The order of steps
- **Choice:** one transaction per step, so the history keeps its order. A waiting copy gets its labels and documents before screening is finished, so volunteers can't claim it half-built.
- **One exception:** a Pending review copy finishes screening and is claimed by Practice Preparer in the same transaction, so that no volunteer can claim it in between. Those two history lines share one time and may show in either order.
- **Date:** the hand-off date is today in New York, or January 1, 2027 if that is later.

### D6: The practice accounts
- **Choice:** `practice-office@vitally.invalid` (Admin; VSC and IT&QR) and `practice-preparer@vitally.invalid` (Preparer; VSC, IT&QR and Basic). Each is created already banned, and the command checks the ban in `auth.users` before going on.
- **Roles:** saved with `vitally_save_volunteer`, acting as the site coordinator named by `--site-coordinator <person key>`. They are saved only when something is missing.
- **Deactivated account:** refused with a message. The command never reactivates.
- **Rejected:** keeping them deactivated between runs. Practice Preparer holds open work, which blocks Deactivate.

### D7: The CSV
- **Choice:** `.vitally-runs/training-cases/seed-<seed>.csv`, written with the shared `toCsv`. It lists every finished copy of that seed, whatever this run asked for, and is also written when a run stops part-way.
- **Left out:** Social Security, employer ID and bank numbers. What the papers show instead is decided outside this change.

### D8: The dry run only reads
- **Choice:** it runs in a read-only transaction, makes the same checks as a real run, and prints each copy as new, unfinished or already there. It creates no account and no file.

## Risks / Trade-offs

- [A correction sends a case back to Practice Preparer, who can't act] → The instructions tell an Admin to reassign it.
- [Scenario facts are tax content we haven't verified] → Hailey corrected them on January 1, 2027. They stay in data files, and answers can still change until the first `--apply`.
- [A volunteer claims a copy while it is being built] → D5 rules this out.
- [A run stops part-way] → The output names the copy and the step. The same command finishes it.
- [Two practice people in every audience count] → Accepted, and in the instructions.
- [The tool has a direct database connection] → It writes only through RPCs, `add_staff_member` and the Auth admin API.

## Migration Plan

1. Merge. Nothing is deployed, and no migration is applied.
2. Hailey runs the dry run against the training site, reads the plan, then adds `--apply`.
3. To undo: an Admin closes the unwanted cases. The command removes nothing.

## Open Questions

None.
