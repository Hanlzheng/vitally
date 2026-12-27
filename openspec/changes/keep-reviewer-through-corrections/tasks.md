## 1. Database

- [ ] 1.1 Write the failing database tests: the kept reviewer, the resubmission's two outcomes, read-only in the RPCs, reassigning during corrections, the withdrawal notice, and `OPEN_WORK` (removal, and unticking the Reviewer role during corrections)
- [ ] 1.2 Update the two catalog guards (`tests/database-catalog.mjs`, `tests/database-clearance.mjs`)
- [ ] 1.3 Write the migration (number taken from `main`; planned 074)
- [ ] 1.4 Update the existing tests and the seed test that expect no reviewer during corrections or a second claim after it
- [ ] 1.5 Run the affected database files with `database-quick.yml` until green

## 2. Case page and contact log

- [ ] 2.1 Add `canEditCase` and use it for labels, contact details, materials and document cards
- [ ] 2.2 Show the contact log read-only to the reviewer during corrections
- [ ] 2.3 Show the reviewer's sentence in Your next step, and the new confirmation after a resubmit

## 3. Workload and Follow-ups

- [ ] 3.1 List a case in corrections, uncounted, in its reviewer's Workload row, with Reassign
- [ ] 3.2 Name the preparer in the withdrawal notice from corrections

## 4. Browser story and documentation

- [ ] 4.1 Update the story: the reviewer reads the case during corrections, and gets it back without claiming
- [ ] 4.2 Update `docs/developer/database.md` and `docs/setup.md`

## 5. Checks

- [ ] 5.1 `npm test`, `npm run build:hant -- --check`, `npx openspec validate --all`
- [ ] 5.2 A full CI run on the final commit: `checks`, `database`, `sign-in` and both `story` legs
- [ ] 5.3 Look at the story's screenshots from the run
