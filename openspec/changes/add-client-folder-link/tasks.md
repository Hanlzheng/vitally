## 1. The migration

- [ ] 1.1 Confirm that 079 is still the next free number on `main`
- [ ] 1.2 Write the failing database tests: who gets the link at each stage, the writes, the accepted addresses, the search for the address
- [ ] 1.3 Add the table and the three functions to the catalog, clearance, visibility, past-season, pause and signature tests
- [ ] 1.4 Write migration 079

## 2. The site's reads and writes

- [ ] 2.1 Read the client folder with the case, and add the two writes to the store
- [ ] 2.2 Save, clear, show and hide in the controller: the pinned revision, a refused address, a conflict, a lost reply
- [ ] 2.3 Turn the two-state visibility test into a database suite file, and drop its three CI steps

## 3. The case pages

- [ ] 3.1 Draw the Client folder panel on both case pages
- [ ] 3.2 Wire the form, the buttons and the messages
- [ ] 3.3 Add the five history sentences

## 4. Browser test and documentation

- [ ] 4.1 Browser test: set while the preparer types, open in a new tab, Accepted, shown again, reassigned, cleared
- [ ] 4.2 Update the developer guide and the roadmap

## 5. Checks

- [ ] 5.1 `npm test`, `npm run build:hant -- --check`, `npx openspec validate --all`
- [ ] 5.2 Recheck the migration number against `main` and the open PRs
- [ ] 5.3 A full CI run on the final commit: `checks`, `database`, `sign-in` and both `story` legs
- [ ] 5.4 Look at the story's screenshots from the run
