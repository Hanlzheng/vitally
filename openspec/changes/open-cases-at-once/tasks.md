## 1. Read faster

- [x] 1.1 `src/read-together.mjs`: named reads started together, six at once, today's first error
- [x] 1.2 `getCase` and `listCases` use it, after their checks
- [x] 1.3 Time before and after at a simulated 100 ms per read

## 2. Open at once

- [x] 2.1 Controller: the opening state, the last choice wins, late refreshes dropped
- [x] 2.2 Controller: failed, gone and already-held cases
- [x] 2.3 A row's action, and a dialog opened from a row, go to the row's case only
- [x] 2.4 The opening page, the progress pointer and the screen-reader status

## 3. Browser test, docs and checks

- [ ] 3.1 Browser test: slow, failed, second click, going back, presses while opening; screenshots at 390 and 1280 px
- [ ] 3.2 Front-end guide
- [ ] 3.3 `npm test` and a full CI run
