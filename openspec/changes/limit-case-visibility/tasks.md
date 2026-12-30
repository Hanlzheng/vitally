## 1. The first migration: read functions and the signal

- [x] 1.1 Take the two migration numbers from `main` (077 and 078; `main` ends at 076) and confirm `keep-reviewer-through-corrections` is merged
- [x] 1.2 Add `--through <file>` to the migration tool, with its tests
- [x] 1.3 Write the failing tests for the five read functions, the helpers and the signal
- [x] 1.4 Write the first migration

## 2. The second migration: narrower reads and writes

- [x] 2.1 Write the failing visibility test: each role on every case-data table, over a case's whole life
- [x] 2.2 Write the failing tests for `NOT_FOUND`, retries, claim races, read-only finished cases, help requests, and an Intaker's contacts with clients waiting for documents
- [x] 2.3 Update the catalog guards: the shared rule in every policy, and every callable function classified
- [x] 2.4 Write the second migration
- [x] 2.5 Convert the existing database tests that act as a volunteer on someone else's case

## 3. The site's reads and live updates

- [x] 3.1 Narrow the store's list read for volunteers and add the five new reads
- [x] 3.2 Subscribe to the signal, and read the lists and the open case again
- [x] 3.3 Close a page whose case is gone; keep the confirmation after an action that ended access
- [x] 3.4 Write `tests/rollout-case-visibility.mjs` and the CI step that runs it at both migrations

## 4. The Work board and the case page

- [x] 4.1 Draw waiting cases, drop "Everyone / Mine" for volunteers, add the finished-cases line and the Greeter's note
- [x] 4.2 Make finished cases read-only for their volunteers; show the help request holder what they can do
- [x] 4.3 Say who may have taken a case when a claim is refused
- [x] 4.4 Name the board's tabs "Preparation" and "Review" at every width

## 5. Follow-ups for Intakers

- [x] 5.1 List open help requests and clients waiting for documents from their functions
- [x] 5.2 Add the documents row: missing documents, masked phone, last contact, Log contact and correcting one's own entry
- [x] 5.3 Add Find a client, the client's documents and Record document received

## 6. Browser story and documentation

- [x] 6.1 Browser tests: the waiting list updates live, an open case closes after reassignment, an Intaker chases and records a document, a help request is claimed and resolved
- [x] 6.2 Update the developer guide, the setup guide (hosted order), the roadmap line and the demo script (the on-screen notes about names stay as the specs word them)

## 7. Checks

- [ ] 7.1 `npm test`, `npm run build:hant -- --check`, `npx openspec validate --all`
- [ ] 7.2 A full CI run on the final commit: `checks`, `database` with both migration states, `sign-in` and both `story` legs
- [ ] 7.3 Look at the story's screenshots from the run
- [ ] 7.4 Record the follow-ups: "My cases" in #110, and removing the two-state CI step after the hosted deploy
