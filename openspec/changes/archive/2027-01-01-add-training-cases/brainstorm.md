# Brainstorm: add-training-cases

Agreed with Hailey on 2026-12-31, in conversation. Based on `main` at 19a14eb.

## Background

Volunteers practise on the training site, which is the current hosted project, now in season 2027 (tax year 2026). They claim cases there. Training needs a supply of practice cases by January 3, and more later. `tools/admin/seed-cases.mjs` builds cases only on a local stack, and replaces its previous set each time.

## Settled from the start

- Each scenario is one data file of fictional answers, valid for the tax-year-2026 intake.
- The command adds N copies of a scenario and can be run again. It deletes nothing.
- Copies differ: each has its own name, address and employer from lists. Each scenario has two or three fixed sets of amounts, never random ones.
- The choice is seeded. The same seed gives the same cases, and the dry run prints them.
- No copy number in a client's name. The client number tells copies apart.
- A copy waits for a preparer, or is at Pending review, prepared by a fictional "Practice Preparer" who cannot sign in.
- It acts through the public RPCs as staff. Office cases only. No email, no invitation.
- It runs only on the training project, by name, and only in season 2027. Dry run unless `--apply`.
- No SSNs, real people, real emails or real phone numbers.
- `seed-cases.mjs` stays local-only.
- Only Hailey runs it against the training site.

## Questions answered from the code

**Q1. Who adds the cases?** A second fictional person, "Practice Office", with the Admin role.
- Only the `admin` capability can create an assisted case and finish screening.
- Rejected: the real site coordinator, because every history would name them. Rejected: giving Practice Preparer both roles.
- Only a site coordinator can give the Admin role, so a named site coordinator saves both people's roles and certificates once.

**Q2. How do the two people show?** Both are active and cleared on the Roster, and both count in posted updates' audiences. Neither is on the schedule grid, but admins see both when choosing someone for a shift. Practice Preparer has a Workload row and is offered in Assign. Their names mark them; a badge would need a migration and isn't worth one.

**Q3. Case visibility (#363).** Confirmed. `waits_for` offers waiting copies to cleared Preparers and Reviewers, and Pending review copies to cleared Reviewers who took no part in preparing them. If a reviewer asks for corrections, the case goes back to Practice Preparer, so an Admin reassigns it. That is an instruction, not code.

**Q4. Document states.** Waiting copies have every needed document at Received. Pending review copies have them Verified, with the volunteer section of the 13614-C and the preparer's hand-off form filled in. The checklist never blocks a hand-off; only document requests do.

**Q5. Client folder link (#365).** Empty. Only SharePoint and OneDrive hosts are accepted, so a made-up link could reach a stranger's site or a Microsoft sign-in page.

**Q6. Migration.** None.

## Decisions A to D

- **A. Scenario 6.** An open request can't exist on a case that waits for a preparer or a reviewer. So it waits for a preparer with the 1099-G not received and no request, and the preparer makes the request. It has no Pending review copies. Rejected: starting at Waiting for documents, which preparers can't claim.
- **B. Which papers go with a case.** The intake has no employer and no amounts. A line in Additional notes names the packet and the employer, and a local CSV lists what the papers need.
- **C. Running it again.** The same seed never makes duplicates. A stopped run is finished by the same command. A larger N adds only the extra copies. A new seed adds a fresh batch.
- **D. The project.** `wsidbnuvkrvknesrqswp`, hard-coded.

## Hailey's changes

- Scenario 1 has no tips: a kitchen worker with one W-2 that shows overtime.
- Scenario 4 has City Tax beside Multi-state.
- Scenario 3's "signs on paper" goes in the answer key.
- The CSV holds client number, scenario, set, name, address, phone, employer, every amount in the set, and household members' names. It stays out of git.
- The training instructions say: an Admin reassigns a case sent back to Practice Preparer; the two people count in every update's audience and never read it; don't assign cases to Practice Preparer.
- Both accounts have `.invalid` addresses and are banned in Supabase, with a test.
- The setup guide has a next-year note.

## Found while planning

- Start next season is refused while any case is open, so leftover practice cases must be closed first.
- The preparer's "ready for review" date can't be before January 1 of the season (`check_taxslayer_date`).
- All history rows written in one transaction share one time and can show in any order, so a case is not built in one transaction.
