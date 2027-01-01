## 1. Shared helpers and the target check (plan.md Task 1)

- [x] 1.1 Move `actAs` and `callRpc` to `tools/admin/act-as.mjs`, add `callRpcsTogether`, and keep the exports of `seed-cases.mjs`
- [x] 1.2 Write the failing tests for the training target, then add `tools/admin/training-target.mjs`

## 2. Scenario files and the plan of copies (plan.md Task 2)

- [x] 2.1 Write the failing unit tests for the files, the choice of copies, the arguments and the CSV
- [x] 2.2 Add `lists.json` and the six scenario files
- [x] 2.3 Add `tools/admin/training-plan.mjs`
- [x] 2.4 Run `npm test`, and commit

## 3. The practice staff (plan.md Task 3)

- [x] 3.1 Write the failing database tests: setup, second run, ban, deactivated account, wrong site coordinator
- [x] 3.2 Add `tools/admin/training-staff.mjs`
- [x] 3.3 Run `database-quick.yml` until green

## 4. Building the cases and the command (plan.md Task 4)

- [x] 4.1 Write the failing database tests: dry run, both starts, claims, re-run, stop and resume, more copies, changed answers, refusals, CSV
- [x] 4.2 Add `tools/admin/training-cases.mjs` with its command line
- [x] 4.3 Run `database-quick.yml` until green

## 5. Documents and final checks (plan.md Task 5)

- [x] 5.1 Add "Practice cases for training" to `docs/setup.md`: commands, training instructions, next-year note
- [x] 5.2 Add the modules to `docs/developer/backend.md`
- [ ] 5.3 Run the local checks, push, and get a green full CI run on the final commit
