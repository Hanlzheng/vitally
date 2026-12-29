## 1. Starting dates

- [ ] 1.1 Failing unit tests: both defaults (with a New York evening that is already the next day in UTC), a debit date alone, a cleared box, and that a starting date is no unsaved input, opens no group and sends no group, and gives way to a go-over contact logged while the form is open (design D1 to D4, D9)
- [ ] 1.2 `debitDateDefault` and the empty-group rule in `src/questionnaires.mjs` (D2, D3)
- [ ] 1.3 `clearField` in `src/form-values.mjs`, used by "Clear this section" in `src/app.mjs` (D4)
- [ ] 1.4 The reviewer form draws both dates; the Return to signing… dialog's groups stay empty (D1)

## 2. Labels

- [ ] 2.1 The form labels and the signing option (D5)
- [ ] 2.2 The read-only answers and the submission comparison (D6)
- [ ] 2.3 The five refusals that no longer match their question, with a test (D7)
- [ ] 2.4 Update the tests and the `empty-states` fixture; search for leftovers (D8)

## 3. Story and docs

- [ ] 3.1 The story checks the starting dates, the closed groups and "Clear this section" on the reviewer form
- [ ] 3.2 `docs/demo-script.md` and `docs/developer/frontend.md`

## 4. Checks

- [ ] 4.1 `npm test` and `npx openspec validate --all` locally
- [ ] 4.2 Merge `main` once PR #340 is in it, and run full CI on the final commit; review the story's screenshots of both forms; link the run in `verify.md`
