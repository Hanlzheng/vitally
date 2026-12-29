# Brainstorm: the reviewer keeps the case through corrections

Agreed with Hailey on 2026-12-27, while brainstorming issue #162 ("who sees which case"). This change was split off from it and merges first.

## Background

- Today `REQUEST_CORRECTIONS` clears the case's reviewer. When the preparer resubmits, the case goes to Pending review, and any eligible reviewer can claim it.
- #162 will show a volunteer only the cases they work on. If the reviewer were still cleared at corrections, the person who wrote the findings would lose the case the moment they sent it back.

## Q1. What does the reviewer see while the preparer corrects the case?

Offered: (a) the reviewer loses the case and any reviewer claims it again, or (b) the reviewer can read it until someone claims it again.

Hailey: **neither.** The reviewer stays assigned.

- While the preparer corrects the case, the reviewer can read it but not edit it.
- When the preparer resubmits, it goes straight back to the same reviewer at Review in progress. It does not go to the waiting list, nobody claims it again, and no other reviewer can claim it.
- An admin can reassign the reviewer while the case is in corrections.
- If at resubmission the reviewer is no longer cleared, active or able to review, the case goes to Pending review for anyone eligible to claim.
- Cases already in corrections with no reviewer when this ships also go to Pending review, as today.
- Check what else assumes the reviewer is empty during corrections: Workload counts, roster removal, deactivation, Start next season, the reviewer's work board tab, and the spec scenario "Another reviewer can claim it".

## Q2. One change or two?

Its own small change, merged before #162. Then #162 can simply say "current preparer or current reviewer". Nothing found in the code needs the two to ship together.

## Q3. How strict is "read but not edit"?

Hailey, on approving the design: read-only is enforced in the RPCs, not only on screen. It covers the contact log, labels, contact details, materials and document cards, and the artifacts list what each person can still do at each stage.

## What the check of the code found

| Place | Finding |
|---|---|
| `open_work` (roster removal, Deactivate, role changes) | Already counts any case that isn't closed where the person is the reviewer. A kept reviewer is refused with `OPEN_WORK`, "reviewing client N". No code change; a new test. |
| Start next season | Refuses while any case is open, whoever holds it. No change. |
| Workload | Counts Review only at Review in progress. The counts can stay, but the reviewer's row must list the case, or an admin has nowhere to reassign it from. |
| `ASSIGN_CASE` | Allows a held reviewer only at Review in progress, and hands over the active review. In corrections there is no active review. |
| Client withdrawal | The notice names the reviewer first, then the preparer. With a kept reviewer it would name the wrong person during corrections. |
| Work board | The tab follows the stage, so the case stays under Waiting for preparation, with the reviewer named. Search and "Mine" find it for the reviewer. |
| Catalog guard | A function that gives someone work must lock their roster entry before checking them. Resubmit now gives the reviewer work, so the guard must list it. |
| Seed and setup guide | Both say the corrections case has no reviewer. |

## Calls I made, approved with the design

- The Workload's Review and Open numbers do not change: a case in corrections is the preparer's work. The reviewer's row lists it as waiting for corrections.
- An earlier review attempt keeps the name of the person who made it, even after an admin reassigns the reviewer.
- Rows already in the database are left alone.

## Out of scope

Who can see which case (#162), Accepted and Closed cases, and a "My cases" tab (#110).
