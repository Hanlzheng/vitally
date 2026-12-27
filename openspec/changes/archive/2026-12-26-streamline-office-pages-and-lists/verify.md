# Verification Report

**Change**: `streamline-office-pages-and-lists`
**Verified at**: `2026-12-27 02:22` (New York)
**Verifier**: Claude Opus 5.6 (controller), following `openspec instructions verify` by hand (the `openspec-verify-change` skill is not installed)

**Precheck:** 21 commits on the branch since `origin/main`, and 18 ticked tasks in `tasks.md`. Both are above zero, so verify proceeds.

---

## 1. Structural Validation (`openspec validate --all`)

- [x] Every item is valid

```text
Totals: 33 passed, 0 failed (33 items)
```

The only messages are "Requirement text is very long" warnings.

---

## 2. Task Completion (`tasks.md`)

- [x] Every `- [ ]` is now `- [x]`.

**Checks on the final code, `80fbc3d`:**

| Check | Where | Result |
|---|---|---|
| `ci.yml`: checks, database, sign-in (with "Tax year 2026 intake and drafts"), story (chrome-client), story (firefox-client) | [run 52041696049](https://github.com/jin-yu-yang/vitally/actions/runs/52041696049) | every job passed on its first attempt |

An earlier run, [52019656368](https://github.com/jin-yu-yang/vitally/actions/runs/52019656368) on `5e2daa0`, also passed on its first attempt.

The local database, sign-in and story suites were not run (no local Docker here): the CI run on this commit stands in for them. No file under `supabase/` changed.

**Test counts**, against `main`'s run on `805ec6c` ([51998617712](https://github.com/jin-yu-yang/vitally/actions/runs/51998617712)):

| Suite | Before | After |
|---|---|---|
| Unit | 3015 | 3086 |
| Database | 1142 | 1142 |
| Sign-in | 32 | 34 |
| Tax year 2026 | 4 | 4 |
| Story | 61 | 61 |

**The story's main phase** took 769 s (chrome-client) and 734 s (firefox-client). `main` took 777 s and 764 s. The limit is 900 s.

**Screenshots reviewed** from both runs' artifacts, at 390 and 720 px, a sample of each changed page: Follow-ups, All cases, the case page (Intake answers with the draft menus, Documents, Follow-up), Post an update, Season settings, the Roster behind Add a volunteer, and the Notifications panel. On the case page the help line under "Resolve this task" and "Request this document" still touches the button, as the last change's `verify.md` already noted for the first.

**Sweep** on an in-memory store with fictional data, long names and five labels: 360, 390, 720, 1024, 1280 and 1920 px, side menu open and closed, training strip on and off. No sideways scroll and nothing cut off on the changed pages. The Workload tab, which this change leaves as it is, still scrolls sideways inside its box on a phone.

**Draft menus and pop-up blockers:** in the installed Chrome 159, with its blocker on and a control tab blocked, all five choices opened one tab with the PDF, by mouse, Enter and Space. In Playwright's Firefox 159, also with its blocker on, each opened one tab; the PDF was built, but Playwright's Firefox does not show it in the tab.

**Phones by tap:** tried in Playwright's Chromium and WebKit with touch. Not tried on a real iPhone.

---

## 3. Delta Spec Sync State

| Capability | Sync state | Notes |
|---|---|---|
| `training-banner` | ✗ needs sync | A new capability |
| `client-intake`, `draft-14446`, `my-profile`, `posted-updates`, `season-export`, `season-rollover`, `season-settings`, `service-pause`, `sign-in-accounts`, `staff-case-work`, `staff-page-layout`, `volunteer-roster` | ✗ needs sync | Added, changed or renamed requirements |

Archive does the sync (CLAUDE.md lifecycle step 8). `/opsx:sync` was not run.

---

## 4. Design / Specs Coherence Spot Check

| Sample | design.md | specs | Gap |
|---|---|---|---|
| A searched name is never stored | D7 | `staff-case-work`, "Reloading after a name search" | none; D7's reason was corrected in `2e291d3` |
| Coverage numbers kept, not shown | D2 | `season-settings` | none |
| One compact layout for three lists | D5 | `staff-page-layout` | the stage on Follow-ups' grey line was added in `4193e27` |
| Draft menus open the tab inside the press | D10 | `staff-case-work`, `draft-14446`, `client-intake` | D10's order of events was corrected in `411cc9b` |

**Drift found and fixed:** the final review found one canonical scenario this change made untrue with no delta (`sign-in-accounts`, where "Signed in as" shows) and four delta sentences that didn't match the screens. All were corrected in `4193e27`.

---

## 5. Implementation Signal

- [x] No unstaged files in the worktree, apart from this report
- [x] Every commit is pushed

**Commit range**: `805ec6c..80fbc3d`

---

## 6. Front-Door Routing Leak Detector (warning, non-blocking)

- [x] The eight files in `docs/superpowers/specs/` predate the schema. This change adds and edits nothing under `docs/superpowers/`.

---

## 7. Deferred Manual Dogfood vs Automated Test Equivalence

`plan.md` has no `[~]` rows.

---

## Overall Decision

- [x] ✅ PASS

**Next step**: retrospective, archive, then the pull request.
