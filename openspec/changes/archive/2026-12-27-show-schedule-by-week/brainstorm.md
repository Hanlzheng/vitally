# The Schedule as a week: what was agreed

Source: `ui-cleanup-brief.md` and `ui-cleanup-preview.html` (kept outside the repo, in `D:/dev/ui-cleanup/`), Change 3. Hailey approved both, and on 2026-12-27 asked for the work to go through to the pull request, with a question only if something would be lost. The brief wins over the preview and over a canonical spec. Changes 1 and 2 merged as #329 and #332.

## Background

The Schedule shows one day, reached a day at a time. It writes the role and the hours inside each shift, which makes every hour at least 88 px wide, and ends with a Coverage row whose numbers nobody sets on a page any more. The week has to be pieced together by pressing Next.

## Decisions

- **Q1. Front end only?** Yes. `vitally_schedule_day` answers one date, so a week is seven reads, started together.
- **Q2. Which week?** Monday to Sunday in New York, as "Your shifts this week" already has it and as the preview draws it.
- **Q3. What do ‹ and › do?** They move a week and keep the weekday. A day is one press on the strip. Today goes to today itself, also when it is closed.
- **Q4. Today is closed when the page opens?** The next open day opens. After the week's last open day that is a day of next week, so next week is shown. Only opening does this. Pressing Today or a closed day shows that day, with a button to the next open day.
- **Q5. What does the strip say on a closed day that has shifts?** "Closed" and the count, so a shift saved before the day closed can still be found. Its label also says how many check-ins an admin has there.
- **Q6. Where do the flag tags go?** Under the volunteer's name, once each. The flagged bar has a dashed outline, so with two shifts it is clear which one. The bar's tooltip and label name its own tags.
- **Q7. Which text stays in the grid?** Shifts carry none. Check-in bars keep their times and tags, which are what they are for. A shift with none of its hours open has no bar to read, so it stays beside the name with its role and hours in words, and so do the shifts listed on a closed day. Both have the role's colour.
- **Q8. The colours?** The preview's Reviewer green and Intaker pink look the same with red-green colour blindness (distance 3.7 in OKLab x 100; 17 between the closest pair is reachable). Greeter amber, Intaker raspberry, Preparer violet, Reviewer sky blue, Admin near-black: at least 17 apart in normal, protan, deutan and tritan vision, and each at least 3:1 on white.
- **Q9. What is re-read, and when?** A save re-reads the day it was for. A live change to a shift or a check-in re-reads its date, and any day of the week that still shows it. New site hours, a workspace change, focus and coming back online re-read the week, because any day may have changed. Pressing a day that is already loaded reads nothing.
- **Q10. One day fails?** The other six show. The failed day says so on the strip and in its place. The page's Try again, or pressing the day, reads it again.
- **Q11. What happens to the coverage numbers?** They stay stored, Season settings sends them back unchanged, and the day read still returns them. No page shows or uses them after this change.

## Approaches considered

1. **Keep the grid's markup, restyle it, and hold the week beside the day (chosen).** `state.schedule.day` stays the chosen day, so dragging, both drawers and their rules work as they are.
2. **Rebuild the rows as the preview does**, one button per row. It loses a second shift in a row, dragging and the check-in bars.
3. **A new read that answers a week.** One request instead of seven, but it is a database change, which this change rules out.

## What the preview leaves out, and where each function goes

Taken from the code on `main` (8517623). Everything here is kept.

### Moving about
1. Opens on New York's date, whatever the viewer's time zone.
2. Any past or future day can be reached; past days stay editable for admins.
3. "Set site hours in Season settings first." when no weekday is open, with the link for a site coordinator only.
4. Loading and failed states, the banner and its Try again.

### The day
5. One column per open hour, one row per volunteer, by name; two shifts of one person in one row.
6. For admins, also a row for someone who checked in without a shift.
7. A shift partly outside open hours is drawn up to the edge, with no drag handle on that side.
8. A shift wholly outside open hours stays by the name and opens its drawer.
9. A closed day lists its shifts, and for admins its check-ins, with their tags; each opens its drawer.
10. The tags Not cleared, No sign-in, Role removed, Outside site hours.
11. "No shifts on this day."
12. The grid scrolls inside its own box when it doesn't fit, and the keyboard can reach the box.

### Changing shifts (admins)
13. Drag across empty hours to add; drag either end to resize; saved at once. A press that doesn't move adds nothing. A redraw or a change of day mid-drag cancels it. A drag doesn't open the drawer.
14. + Add shift, with the volunteer picker (usual days first, roles, tags), role, start and end.
15. Pressing a shift opens its drawer, with Remove shift and its question; the note on a closed day's shift.
16. Refusals in words, the conflict message, and the same action id after a lost answer.
17. Buttons are off while a save is out.

### Check-ins (admins)
18. Bars placed by the minute under the shift, with their times and the tags No check-out, Not scheduled, Corrected, Outside site hours.
19. A check-in wholly outside open hours stays by the name.
20. + Add check-in on today and past days, on closed days too and when no site hours are set; not on future days.
21. The check-in drawer: five-minute steps, an odd minute kept, Corrected by, the missed check-out note, Remove check-in.

### Who sees what
22. Volunteers read only: no tags, no check-ins, no Add buttons, no drag, no drawer. The database leaves out volunteers with no sign-in.
23. An uncleared viewer's Schedule, with its own realtime channel only while on it.
24. Live changes and re-reads on focus.
25. The check-in control in the page header.

### Dropped because the brief says so
- The Coverage row and "N of M hours have gaps".
- The role and hours written inside each bar. Both are in the tooltip, the drawer and the screen-reader label; the axis and the colour key show them too.
- ‹ Prev and Next › moving one day.

## Amended after the build (2026-12-27)

Hailey reviewed the built page in the pull request and asked for a cleaner grid. This replaces Q6, Q7 and items 8, 10, 18 and 19 above where they differ. Design D12 has the details.

1. No tags on the grid or in a closed day's list. Each stays in the tooltip, the screen-reader label and the drawer, which says in words why.
2. The dashed outline only for Not cleared, No sign-in and Role removed.
3. No box beside a name. The hours stretch to shifts and check-ins outside site hours, and the closed ones are shaded. Dragging still can't put a shift there.
4. A check-in is a thin bar with no text. An open one looks different. It opens its drawer, from 24 px on a computer and 44 px on a phone.
5. A row without a check-in is one line high.
6. A normal 10 am to 4 pm day with check-ins fits at 390 px.
