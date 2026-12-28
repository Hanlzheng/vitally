import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scheduleScreen, shiftDrawer, removeShiftDialogBody, shiftLabel, checkInDrawer, removeCheckInDialogBody } from "../src/schedule-views.mjs";
import { nyToday, addDays, dayLabel, isoWeekday, weekDates, weekLabel, weekdayPlural, ROLE_LABELS } from "../src/volunteer-schedule.mjs";
import { staffScreen, dialog } from "../src/views.mjs";
import { cleared } from "./support/clearance.mjs";

// Fictional people only. 2027-02-06 is a Saturday, open 10 am to 4 pm.
const shift = (over = {}) => ({
  shiftId: "s-1",
  revision: 1,
  volunteerId: "p-rowan",
  name: "Rowan Diaz",
  role: "preparer",
  startHour: 10,
  endHour: 13,
  ...over,
});

const adminDay = (over = {}) => ({
  date: "2027-02-06",
  weekday: 6,
  hours: { open: 10, close: 16 },
  anyOpen: true,
  targets: { preparersNeeded: 2, reviewersNeeded: 1, onSiteNeeded: 1 },
  settingsRevision: 2,
  canEdit: true,
  canEditSettings: false,
  shifts: [
    shift({ shiftId: "s-rowan", endHour: 16, flags: [], counts: "preparer" }),
    shift({ shiftId: "s-hana", volunteerId: "p-hana", name: "Hana Lee", endHour: 14, flags: [], counts: "preparer" }),
    shift({ shiftId: "s-ari", volunteerId: "p-ari", name: "Ari Shah", role: "reviewer", endHour: 16, flags: [], counts: "reviewer" }),
    shift({ shiftId: "s-wen", volunteerId: "p-wen", name: "Wen Zhou", role: "greeter", endHour: 16, flags: [], counts: "onSite" }),
    shift({
      shiftId: "s-kai",
      volunteerId: "p-kai",
      name: "Kai Moss",
      role: "intaker",
      startHour: 12,
      endHour: 14,
      flags: ["notCleared", "noSignIn"],
      counts: null,
    }),
    shift({
      shiftId: "s-lia",
      volunteerId: "p-lia",
      name: "Lia Ruiz",
      role: "reviewer",
      startHour: 14,
      endHour: 17,
      flags: ["roleRemoved", "outsideSiteHours"],
      counts: null,
    }),
  ],
  candidates: [
    { volunteerId: "p-ari", name: "Ari Shah", roles: ["reviewer"], usualDays: ["tue"], cleared: true, works: "on_site", signedIn: true },
    { volunteerId: "p-hana", name: "Hana Lee", roles: ["preparer", "reviewer"], usualDays: ["sat"], cleared: true, works: "on_site", signedIn: true },
    { volunteerId: "p-wen", name: "Wen Zhou", roles: ["greeter"], usualDays: ["sat", "sun"], cleared: false, works: "on_site", signedIn: false },
  ],
  ...over,
});

const viewerDay = (over = {}) => ({
  ...adminDay(),
  canEdit: false,
  canEditSettings: false,
  shifts: adminDay().shifts.slice(0, 4).map(({ flags, counts, ...rest }) => rest),
  candidates: undefined,
  ...over,
});

const state = (day, over = {}) => ({
  screen: "schedule",
  schedule: { date: day?.date ?? "2027-02-06", day, days: day ? { [day.date]: day } : {}, failed: [], seeking: false, drawer: null },
  busy: false,
  ...over,
});

// The day's header and the page's, apart.
const dayHead = (html) => html.match(/<div class="schedule-day-head">[\s\S]*?<\/div><\/div>/)?.[0] ?? "";
const pageHead = (html) => html.match(/<div class="page-intro page-header">[\s\S]*?<section/)?.[0] ?? "";
const buttonOf = (html, id) => html.match(new RegExp(`<button[^>]*data-shift-id="${id}"[\\s\\S]*?</button>`))?.[0] ?? "";

test("schedule: an admin day has its hours, one column per hour, a bar per shift and Add shift", () => {
  const html = scheduleScreen(state(adminDay()));
  assert.match(html, /<h1>Schedule<\/h1>/);
  assert.doesNotMatch(html, /class="overline"/);
  assert.match(dayHead(html), /<h3 id="schedule-day">Saturday, February 6<\/h3><span[^>]*>Open 10 am – 4 pm<\/span>/);
  assert.match(dayHead(html), /<button type="button" class="btn primary" data-action="open-add-shift"[^>]*>\+ Add shift</);
  const hours = [...html.matchAll(/class="schedule-hour[^"]*" data-hour="(\d+)"/g)].map((m) => Number(m[1]));
  // Lia's shift runs to 5 pm, an hour after the close, so the grid does too.
  assert.deepEqual(hours, [10, 11, 12, 13, 14, 15, 16]);
  assert.match(html, />10 am</);
  assert.match(html, />3 pm</);
  // Every shift is a button, by name order, with its spoken label.
  const shifts = [...html.matchAll(/<button type="button" class="schedule-shift[^"]*" data-action="open-shift" data-shift-id="([^"]+)"/g)].map(
    (m) => m[1],
  );
  assert.deepEqual(shifts, ["s-ari", "s-hana", "s-kai", "s-lia", "s-rowan", "s-wen"]);
  // The role, the hours and the tags are in the label and the tooltip, not on the bar.
  assert.match(buttonOf(html, "s-rowan"), /aria-label="Rowan Diaz, Preparer, 10 am to 4 pm" title="Rowan Diaz, Preparer, 10 am to 4 pm"/);
  assert.match(
    buttonOf(html, "s-kai"),
    /aria-label="Kai Moss, Intaker, 12 pm to 2 pm, Not cleared, No sign-in" title="Kai Moss, Intaker, 12 pm to 2 pm, Not cleared, No sign-in"/,
  );
  for (const id of shifts) {
    assert.match(buttonOf(html, id), /<span class="schedule-bar"><\/span>/);
    assert.equal(buttonOf(html, id).replace(/<[^>]*>/g, ""), "", id);
  }
  // Rows carry the volunteer, cells the hour, and a shift spans its hours.
  assert.match(html, /class="schedule-row" data-volunteer-id="p-hana"/);
  assert.match(html, /data-shift-id="s-hana"[^>]*style="grid-column: 2 \/ span 4"/);
  // A shift past the close is drawn whole.
  assert.match(html, /data-shift-id="s-lia"[^>]*style="grid-column: 6 \/ span 3"/);
  // The grid scrolls in its own box, a region named apart from the section.
  assert.match(html, /class="schedule-scroll" role="region" aria-label="Shifts"/);
  assert.match(html, /<section class="panel schedule-panel" aria-labelledby="schedule-week">/);
});

test("schedule: no Coverage row and no line about gaps, on any day", () => {
  const today = nyToday(Date.now());
  for (const day of [
    adminDay(),
    viewerDay(),
    adminDay({ shifts: [] }),
    checkInDay([checkIn()]),
    closedMonday(),
    closedMonday({ anyOpen: false }),
    adminDay({ date: today }),
  ])
    assert.doesNotMatch(scheduleScreen(state(day)), /coverage|\bgaps?\b|more preparer/i);
});

test("schedule: the week's heading, its arrows and Today", () => {
  const html = scheduleScreen(state(adminDay()));
  assert.match(html, /<h2 id="schedule-week">February 1 – 7<\/h2>/);
  assert.match(html, /data-action="schedule-prev" aria-label="Previous week">‹</);
  assert.match(html, /data-action="schedule-next" aria-label="Next week">›</);
  assert.match(html, /data-action="schedule-today" >Today</);
  assert.doesNotMatch(html, /Previous day|Next day/);
  const across = scheduleScreen(state(adminDay({ date: "2027-01-02" })));
  assert.match(across, /<h2 id="schedule-week">December 28 – January 3<\/h2>/);
});

// The strip's buttons, in order: { date, html, text (what is seen), label }.
const stripOf = (html) =>
  [...html.matchAll(/<button type="button" class="schedule-strip-day[^"]*" id="schedule-date-([\d-]+)"[\s\S]*?<\/button>/g)].map((m) => ({
    date: m[1],
    html: m[0],
    text: [...m[0].matchAll(/>([^<]+)</g)].map((part) => part[1]),
    label: m[0].match(/aria-label="([^"]*)"/)?.[1],
  }));
const weekState = (chosen, days, over = {}) =>
  state(days[chosen] ?? null, { schedule: { date: chosen, day: days[chosen] ?? null, days, failed: [], seeking: false, drawer: null, ...over } });

test("schedule strip: seven days in order, each with its count, Closed or Not loaded", () => {
  const at = (date, over) => ({ [date]: adminDay({ date, weekday: isoWeekday(date), ...over }) });
  const days = {
    ...at("2027-02-01", { hours: null, shifts: adminDay().shifts.slice(0, 2), checkIns: [checkIn()] }),
    ...at("2027-02-02", { shifts: [] }),
    ...at("2027-02-04", { shifts: adminDay().shifts.slice(0, 1) }),
    ...at("2027-02-06"),
    ...at("2027-02-07", { hours: null, shifts: [] }),
  };
  const strip = stripOf(scheduleScreen(weekState("2027-02-06", days, { failed: ["2027-02-03"] })));
  assert.deepEqual(strip.map((entry) => entry.date), weekDates("2027-02-06"));
  assert.deepEqual(strip.map((entry) => entry.text), [
    ["Mon", "1", "Closed", "2 shifts"],
    ["Tue", "2", "0 shifts"],
    ["Wed", "3", "Not loaded"],
    ["Thu", "4", "1 shift"],
    ["Fri", "5"],
    ["Sat", "6", "6 shifts"],
    ["Sun", "7", "Closed"],
  ]);
  assert.deepEqual(strip.map((entry) => entry.label), [
    "Monday, February 1, closed, 2 shifts, 1 check-in",
    "Tuesday, February 2, 0 shifts",
    "Wednesday, February 3, not loaded",
    "Thursday, February 4, 1 shift",
    "Friday, February 5",
    "Saturday, February 6, 6 shifts",
    "Sunday, February 7, closed",
  ]);
  for (const entry of strip) {
    assert.ok(entry.html.includes(`data-action="schedule-select" data-date="${entry.date}"`), entry.date);
    assert.ok(entry.html.includes(`aria-pressed="${entry.date === "2027-02-06"}"`), entry.date);
    assert.doesNotMatch(entry.html, /aria-current/);
  }
  // A viewer hears no check-ins.
  const seen = { "2027-02-01": { ...days["2027-02-01"], canEdit: false } };
  assert.equal(stripOf(scheduleScreen(weekState("2027-02-01", seen)))[0].label, "Monday, February 1, closed, 2 shifts");
});

test("schedule strip: today is marked, whichever day is chosen", () => {
  const today = nyToday(Date.now());
  const other = weekDates(today).find((date) => date !== today);
  const strip = stripOf(scheduleScreen(weekState(other, { [today]: adminDay({ date: today }) })));
  assert.deepEqual(strip.filter((entry) => entry.html.includes('aria-current="date"')).map((entry) => entry.date), [today]);
  assert.deepEqual(strip.filter((entry) => entry.html.includes('aria-pressed="true"')).map((entry) => entry.date), [other]);
  assert.equal(strip.find((entry) => entry.date === today).label, `${dayLabel(today)}, today, 6 shifts`);
  assert.ok(scheduleScreen(weekState(other, {})).includes(`<h2 id="schedule-week">${weekLabel(today)}</h2>`));
});

test("schedule: Add shift and Add check-in are in the day's header, not the page's, and off while busy", () => {
  const today = nyToday(Date.now());
  const html = scheduleScreen(state(checkInDay([], { date: today })));
  assert.match(
    dayHead(html),
    /class="btn primary" data-action="open-add-shift" >\+ Add shift<\/button><button type="button" class="btn secondary" data-action="add-check-in" >\+ Add check-in</,
  );
  assert.doesNotMatch(pageHead(html), /Add shift|Add check-in|page-actions/);
  const busy = dayHead(scheduleScreen(state(checkInDay([], { date: today }), { busy: true })));
  assert.match(busy, /data-action="open-add-shift"  disabled>/);
  assert.match(busy, /data-action="add-check-in"  disabled>/);
});

test("schedule: no tag is in the grid; the outline is only for Not cleared, No sign-in and Role removed", () => {
  const html = scheduleScreen(
    state(
      checkInDay(
        [checkIn({ state: "missed", checkedOutAt: null, flags: { noCheckOut: true, notScheduled: true, corrected: true, outsideSiteHours: true } })],
        {
          shifts: [
            shift({ shiftId: "s-late", startHour: 14, endHour: 17, flags: ["outsideSiteHours"] }),
            shift({ shiftId: "s-1", endHour: 11, flags: ["notCleared"] }),
            shift({ shiftId: "s-2", startHour: 11, endHour: 12, flags: ["noSignIn"] }),
            shift({ shiftId: "s-3", startHour: 12, endHour: 13, flags: ["roleRemoved", "outsideSiteHours"] }),
            shift({ shiftId: "s-hana", volunteerId: "p-hana", name: "Hana Lee", flags: [] }),
          ],
        },
      ),
    ),
  );
  assert.doesNotMatch(html, /class="badge|schedule-tags/);
  // The name cell holds the name and nothing else.
  assert.match(rowOf(html, "p-rowan"), /<span class="schedule-name">Rowan Diaz<\/span>/);
  for (const id of ["s-1", "s-2", "s-3"]) assert.match(buttonOf(html, id), /class="schedule-shift role-preparer flagged"/, id);
  for (const id of ["s-late", "s-hana"]) assert.match(buttonOf(html, id), /class="schedule-shift role-preparer"/, id);
  // Each stays in the tooltip and the spoken label.
  assert.match(buttonOf(html, "s-late"), /aria-label="Rowan Diaz, Preparer, 2 pm to 5 pm, Outside site hours" title="Rowan Diaz, Preparer, 2 pm to 5 pm, Outside site hours"/);
  assert.match(buttonOf(html, "s-3"), /title="Rowan Diaz, Preparer, 12 pm to 1 pm, Role removed, Outside site hours"/);
  const [bar] = barsIn(html);
  assert.match(bar, /class="check-in-bar"/);
  assert.match(bar, /title="Rowan Diaz, checked in 9:52 am – no check-out, No check-out, Not scheduled, Corrected, Outside site hours"/);
});

// The grid's hours, and which of them are closed.
const hoursOf = (html) => [...html.matchAll(/class="schedule-hour( closed)?" data-hour="(\d+)"/g)].map((m) => (m[1] ? "closed " : "") + m[2]);
const cellsOf = (row) => [...row.matchAll(/class="schedule-cell( closed)?" data-hour="(\d+)"/g)].map((m) => (m[1] ? "closed " : "") + m[2]);

test("schedule: the hours stretch to a shift outside the open ones, which are marked closed, with nothing beside the name", () => {
  const early = { startHour: 7, endHour: 8 };
  for (const day of [adminDay({ shifts: [shift({ ...early, flags: ["outsideSiteHours"] })] }), viewerDay({ shifts: [shift(early)] })]) {
    const html = scheduleScreen(state(day));
    const stretched = ["closed 7", "closed 8", "closed 9", "10", "11", "12", "13", "14", "15"];
    assert.deepEqual(hoursOf(html), stretched);
    const row = rowOf(html, "p-rowan");
    assert.deepEqual(cellsOf(row), stretched);
    assert.match(row, /<span class="schedule-name">Rowan Diaz<\/span>/);
    assert.match(row, /class="schedule-shift role-preparer"[^>]*style="grid-column: 2 \/ span 1"/);
    // The site's own hours stay in the day's header.
    assert.match(html, /Open 10 am – 4 pm/);
  }
});

test("schedule: a day inside its open hours has no closed hour", () => {
  const html = scheduleScreen(state(checkInDay([checkIn({ checkedInAt: ny("10:00"), checkedOutAt: ny("16:00"), endsAt: ny("16:00") })])));
  assert.deepEqual(hoursOf(html), ["10", "11", "12", "13", "14", "15"]);
  assert.doesNotMatch(html, /class="schedule-(cell|hour) closed"/);
});

test("schedule: the colour key names the five roles when the day has a shift", () => {
  const key = (day) => scheduleScreen(state(day)).match(/<ul class="schedule-key"[\s\S]*?<\/ul>/)?.[0] ?? "";
  for (const day of [adminDay(), viewerDay()]) {
    assert.deepEqual([...key(day).matchAll(/<li class="role-(\w+)">/g)].map((m) => m[1]), Object.keys(ROLE_LABELS));
    assert.equal(key(day).replace(/<[^>]*>/g, " ").trim().replace(/\s+/g, " "), Object.values(ROLE_LABELS).join(" "));
  }
  assert.equal(key(adminDay({ shifts: [] })), "");
  assert.equal(key(checkInDay([checkIn()], { shifts: [] })), "");
});

test("schedule: a day with no shifts says so, with a grid only for its check-ins", () => {
  const none = scheduleScreen(state(adminDay({ shifts: [], checkIns: [] })));
  assert.match(none, /No shifts on this day\./);
  assert.doesNotMatch(none, /schedule-grid|schedule-scroll/);
  assert.match(none, /\+ Add shift/);
  const checkedIn = scheduleScreen(state(checkInDay([checkIn()], { shifts: [] })));
  assert.match(checkedIn, /No shifts on this day\./);
  assert.match(checkedIn, /schedule-grid[\s\S]*check-in-bar/);
});

test("schedule: the hours stretch to an admin's check-ins, and never for a viewer", () => {
  const at = (from, to) => hoursOf(scheduleScreen(state(checkInDay([checkIn({ checkedInAt: ny(from), checkedOutAt: ny(to), endsAt: ny(to) })]))));
  const open = ["10", "11", "12", "13", "14", "15"];
  assert.deepEqual(at("09:52", "16:05"), ["closed 9", ...open, "closed 16"]);
  assert.deepEqual(at("08:00", "09:30"), ["closed 8", "closed 9", ...open]);
  // One that has only just begun, with no length yet, at the close.
  assert.deepEqual(at("16:00", "16:00"), [...open, "closed 16"]);
  // Up to midnight, which ends the day.
  const late = checkIn({ checkedInAt: ny("22:00"), checkedOutAt: null, state: "missed", endsAt: ny("00:00", "2027-02-07") });
  assert.deepEqual(hoursOf(scheduleScreen(state(checkInDay([late])))).at(-1), "closed 23");
  assert.deepEqual(hoursOf(scheduleScreen(state(viewerDay({ checkIns: [checkIn()] })))), open);
});

test("schedule: a non-admin day has names and bars only: no tags, no Add buttons, and shifts that open nothing", () => {
  const html = scheduleScreen(state(viewerDay()));
  assert.match(html, /<h1>Schedule<\/h1>/);
  assert.match(html, /Rowan Diaz/);
  assert.doesNotMatch(html, /Add shift|Add check-in/);
  assert.doesNotMatch(html, /open-shift/);
  assert.doesNotMatch(html, /<button[^>]*class="schedule-shift/);
  assert.doesNotMatch(html, /Not cleared|No sign-in|Role removed|Outside site hours|flagged/);
  assert.match(
    html,
    /<span class="schedule-shift role-preparer" style="grid-column: 2 \/ span 6" title="Rowan Diaz, Preparer, 10 am to 4 pm"><span class="schedule-bar"><\/span><span class="sr-only">Rowan Diaz, Preparer, 10 am to 4 pm<\/span><\/span>/,
  );
});

test("schedule: an admin's shift carries edge handles for drag; a viewer's carries none", () => {
  const html = scheduleScreen(state(adminDay()));
  const button = (id) => html.split("<button").find((part) => part.includes(`data-action="open-shift" data-shift-id="${id}"`)).split("</button>")[0];
  assert.match(button("s-hana"), /data-edge="start"[\s\S]*data-edge="end"/);
  // A shift running past the close can be shortened to it. Its start has no
  // handle: moving that alone would still leave it outside the open hours.
  assert.match(button("s-lia"), /data-edge="end"/);
  assert.doesNotMatch(button("s-lia"), /data-edge="start"/);
  // One wholly outside them has neither: only the drawer can move it.
  const early = scheduleScreen(state(adminDay({ shifts: [shift({ startHour: 7, endHour: 8, flags: ["outsideSiteHours"] })] })));
  assert.doesNotMatch(early, /data-edge/);
  assert.match(html, /class="schedule-cell" data-hour="10"/);
  assert.doesNotMatch(scheduleScreen(state(viewerDay())), /data-edge/);
  assert.match(html, /class="schedule-grid can-drag"/);
  assert.doesNotMatch(scheduleScreen(state(viewerDay())), /can-drag/);
});

test("schedule: a closed day says so with no grid", () => {
  const html = scheduleScreen(state(adminDay({ date: "2027-02-08", weekday: 1, hours: null, shifts: [] })));
  assert.match(html, /The site is closed on Mondays\./);
  assert.doesNotMatch(html, /schedule-grid/);
  assert.doesNotMatch(html, /Add shift/);
  assert.doesNotMatch(html, /schedule-closed-shifts/);
});

// #275: a weekday closed after shifts were saved on it.
const closedMonday = (over = {}) =>
  adminDay({
    date: "2027-02-08",
    weekday: 1,
    hours: null,
    shifts: [
      shift({ shiftId: "s-wen", volunteerId: "p-wen", name: "Wen Zhou", role: "greeter", startHour: 17, endHour: 20, flags: ["outsideSiteHours"], counts: null }),
      shift({ shiftId: "s-ari-late", volunteerId: "p-ari", name: "Ari Shah", role: "reviewer", startHour: 18, endHour: 21, flags: ["outsideSiteHours"], counts: null }),
      shift({ shiftId: "s-ari", volunteerId: "p-ari", name: "Ari Shah", role: "reviewer", startHour: 10, endHour: 12, flags: ["notCleared", "outsideSiteHours"], counts: null }),
    ],
    ...over,
  });

test("schedule: a closed day lists its shifts for an admin, as buttons with no tags on them, by name then start", () => {
  const html = scheduleScreen(state(closedMonday()));
  assert.match(html, /The site is closed on Mondays\.<\/p>[\s\S]*<ul class="schedule-closed-shifts"/);
  assert.doesNotMatch(html, /schedule-grid/);
  assert.doesNotMatch(html, /Add shift/);
  const list = html.match(/<ul class="schedule-closed-shifts"[\s\S]*?<\/ul>/)?.[0] ?? "";
  assert.deepEqual([...list.matchAll(/data-shift-id="([^"]+)"/g)].map((m) => m[1]), ["s-ari", "s-ari-late", "s-wen"]);
  const ari = list.match(/<button[^>]*data-shift-id="s-ari"[\s\S]*?<\/button>/)?.[0] ?? "";
  assert.match(ari, /data-action="open-shift"/);
  assert.match(ari, /aria-label="Ari Shah, Reviewer, 10 am to 12 pm, Not cleared, Outside site hours"/);
  assert.match(ari, /<span class="schedule-shift-name">Ari Shah<\/span>[\s\S]*>Reviewer<[\s\S]*>10 am – 12 pm</);
  assert.match(ari, /title="Ari Shah, Reviewer, 10 am to 12 pm, Not cleared, Outside site hours"/);
  assert.doesNotMatch(list, /style=|data-edge|badge/);
  // The outline is for Not cleared, not for being outside the site's hours.
  assert.match(ari, /class="schedule-shift role-reviewer flagged"/);
  assert.match(list, /class="schedule-shift role-greeter"/);
});

test("schedule: a closed day shows its shifts to a viewer as text, with no tags", () => {
  const html = scheduleScreen(state(closedMonday({ canEdit: false })));
  assert.match(html, /The site is closed on Mondays\./);
  const list = html.match(/<ul class="schedule-closed-shifts"[\s\S]*?<\/ul>/)?.[0] ?? "";
  assert.match(list, /<span class="schedule-shift role-greeter"[^>]*><span class="schedule-swatch"><\/span><span class="schedule-shift-name">Wen Zhou<\/span>/);
  assert.match(list, /5 pm – 8 pm/);
  assert.doesNotMatch(list, /<button|badge/);
});

test("schedule: a closed day's shifts come before its check-ins, and stay below the no-site-hours notice", () => {
  const html = scheduleScreen(state(closedMonday({ checkIns: [checkIn({ checkInId: "ci-ari", volunteerId: "p-ari", name: "Ari Moss" })] })));
  assert.match(html, /class="schedule-closed-shifts"[\s\S]*class="check-in-list"/);
  const none = scheduleScreen(state(closedMonday({ anyOpen: false })));
  assert.match(none, /Set site hours in Season settings first\.[\s\S]*class="schedule-closed-shifts"/);
});

test("schedule: a closed day has a button to the next open day, before its shifts and check-ins", () => {
  const monday = closedMonday({ checkIns: [checkIn({ checkInId: "ci-ari", volunteerId: "p-ari", name: "Ari Moss" })] });
  const tuesday = adminDay({ date: "2027-02-09", weekday: 2 });
  const closed = (date) => adminDay({ date, weekday: isoWeekday(date), hours: null, shifts: [] });
  const html = scheduleScreen(weekState("2027-02-08", { "2027-02-08": monday, "2027-02-09": tuesday }));
  assert.match(
    html,
    /The site is closed on Mondays\.<\/p><button type="button" class="btn secondary" data-action="schedule-next-open" data-date="2027-02-09">Go to Tuesday, February 9<\/button><ul class="schedule-closed-shifts"[\s\S]*class="check-in-list"/,
  );
  // The week's last open day is past: the button goes to next week's.
  const sunday = scheduleScreen(weekState("2027-02-14", { "2027-02-09": tuesday, "2027-02-14": closed("2027-02-14"), "2027-02-08": closed("2027-02-08") }));
  assert.match(sunday, /data-action="schedule-next-open" data-date="2027-02-16">Go to Tuesday, February 16</);
  // A nearer day that hasn't loaded may be open: no button, whether it is still being read or failed.
  const nearer = ["2027-02-09", "2027-02-10", "2027-02-11", "2027-02-12"];
  const saturday = { "2027-02-08": monday, "2027-02-13": adminDay({ date: "2027-02-13" }) };
  assert.doesNotMatch(scheduleScreen(weekState("2027-02-08", saturday)), /schedule-next-open/);
  assert.doesNotMatch(scheduleScreen(weekState("2027-02-08", saturday, { failed: nearer })), /schedule-next-open/);
  const loaded = { ...saturday, ...Object.fromEntries(nearer.map((date) => [date, closed(date)])) };
  assert.match(scheduleScreen(weekState("2027-02-08", loaded)), /Go to Saturday, February 13/);
  // No weekday is open: no button, for an admin or a viewer.
  for (const canEdit of [true, false])
    assert.doesNotMatch(scheduleScreen(weekState("2027-02-08", { "2027-02-08": closedMonday({ anyOpen: false, canEdit }) })), /schedule-next-open/);
});

test("schedule: Add check-in is on a closed today and a closed past day, with no Add shift", () => {
  const today = nyToday(Date.now());
  for (const date of [today, addDays(today, -7)]) {
    const html = scheduleScreen(state(adminDay({ date, weekday: isoWeekday(date), hours: null, shifts: [] })));
    assert.ok(html.includes(`The site is closed on ${weekdayPlural(isoWeekday(date))}.`));
    assert.match(dayHead(html), /\+ Add check-in/);
    assert.doesNotMatch(html, /Add shift/);
  }
});

test("shift drawer: a closed day's shift opens with its own hours and Remove shift", () => {
  const html = shiftDrawer(
    state(closedMonday(), {
      schedule: {
        day: closedMonday(),
        drawer: { mode: "edit", shiftId: "s-wen", revision: 1, volunteerId: "p-wen", name: "Wen Zhou", role: "greeter", startHour: 17, endHour: 20 },
      },
    }),
  );
  assert.match(html, /<select id="shift-start"[^>]*><option value="17" selected>5 pm<\/option><\/select>/);
  assert.match(html, /<select id="shift-end"[^>]*><option value="20" selected>8 pm<\/option><\/select>/);
  assert.match(html, /data-action="remove-shift"/);
  // It says why the hours can't change, and how to move it.
  assert.match(html, /<p class="shift-note muted">The site is closed this day, so this shift can't move to other hours here\. To move it, remove it and add it on an open day\.<\/p>/);
  // Not on an open day, nor for a new shift.
  const open = adminDay();
  const edit = { mode: "edit", shiftId: "s-lia", revision: 1, volunteerId: "p-lia", name: "Lia Ruiz", role: "reviewer", startHour: 14, endHour: 17 };
  assert.doesNotMatch(shiftDrawer(state(open, { schedule: { day: open, drawer: edit } })), /shift-note/);
  const add = { mode: "add", shiftId: null, revision: null, volunteerId: null, name: null, role: null, startHour: 10, endHour: 13 };
  assert.doesNotMatch(shiftDrawer(state(open, { schedule: { day: open, drawer: add } })), /shift-note/);
});

test("schedule: no site hours asks for them, with a Season settings link only for a site coordinator", () => {
  const none = { hours: null, anyOpen: false, shifts: [] };
  const admin = scheduleScreen(state(adminDay(none)));
  assert.match(admin, /Set site hours in Season settings first\./);
  assert.doesNotMatch(admin, /data-action="open-season-settings"/);
  assert.doesNotMatch(admin, /schedule-grid/);
  const coordinator = scheduleScreen(state(adminDay({ ...none, canEditSettings: true })));
  assert.match(coordinator, /Set site hours in Season settings first\./);
  assert.match(coordinator, /data-action="open-season-settings"[^>]*>Season settings</);
});

test("schedule: loading, a day that failed, and a closed today while the next open day is looked for", () => {
  const view = (over) => scheduleScreen(state(null, { schedule: { date: "2027-02-06", day: null, failed: [], seeking: false, ...over } }));
  assert.match(view({}), /Loading the schedule/);
  assert.match(view({ failed: ["2027-02-03"] }), /Loading the schedule/);
  assert.match(view({ failed: ["2027-02-06"] }), /This day couldn&#39;t load\./);
  const seeking = view({ day: closedMonday(), seeking: true });
  assert.match(seeking, /Loading the schedule/);
  assert.doesNotMatch(seeking, /The site is closed/);
});

test("shift label: name, role and hours", () => {
  assert.equal(shiftLabel(shift()), "Rowan Diaz, Preparer, 10 am to 1 pm");
});

const drawerState = (drawer, day = adminDay()) => state(day, { dialog: "shift", schedule: { date: day.date, day, drawer } });

test("shift drawer: Add shift lists usual-day volunteers first, with their roles and tags", () => {
  const html = shiftDrawer(drawerState({ mode: "add", volunteerId: null, role: null, startHour: 10, endHour: 13 }));
  const names = [...html.matchAll(/name="volunteerId" value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(names, ["p-hana", "p-wen", "p-ari"]);
  assert.match(html, /Hana Lee[\s\S]*Usually here Saturdays/);
  assert.match(html, /Preparer, Reviewer/);
  assert.match(html, /Wen Zhou[\s\S]*Not cleared[\s\S]*No sign-in/);
  // No volunteer yet: no role to choose.
  assert.match(html, /<select id="shift-role" name="role"[^>]*disabled/);
});

test("shift drawer: start and end are limited to the open hours, roles to the volunteer's", () => {
  const html = shiftDrawer(drawerState({ mode: "add", volunteerId: "p-hana", role: "preparer", startHour: 10, endHour: 13 }));
  const select = (name) => html.match(new RegExp(`<select id="shift-${name}"[\\s\\S]*?</select>`))[0];
  const values = (name) => [...select(name).matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);
  assert.deepEqual(values("start"), ["10", "11", "12", "13", "14", "15"]);
  assert.deepEqual(values("end"), ["11", "12", "13", "14", "15", "16"]);
  assert.deepEqual(values("role"), ["preparer", "reviewer"]);
  assert.match(select("start"), /<option value="10" selected>10 am</);
  assert.match(select("end"), /<option value="13" selected>1 pm</);
  assert.match(html, /name="volunteerId" value="p-hana" checked/);
  assert.match(html, /data-action="save-shift"/);
  assert.doesNotMatch(html, /Remove shift/);
});

test("shift drawer: editing a shift past the close still shows its saved hours (Review Focus 2)", () => {
  const day = adminDay();
  const lia = day.shifts.find((entry) => entry.shiftId === "s-lia");
  const html = shiftDrawer(
    drawerState(
      { mode: "edit", shiftId: "s-lia", revision: 1, volunteerId: "p-lia", role: "reviewer", startHour: lia.startHour, endHour: lia.endHour },
      day,
    ),
  );
  assert.match(html, /2 pm – 5 pm/);
  assert.match(html, /<select id="shift-start"[\s\S]*?<option value="14" selected>2 pm</);
  assert.match(html, /<select id="shift-end"[\s\S]*?<option value="17" selected>5 pm</);
  // Its role stays offered though the roster no longer holds it.
  assert.match(html, /<select id="shift-role"[\s\S]*?<option value="reviewer" selected>Reviewer</);
  assert.match(html, /Outside site hours/);
  assert.match(html, /data-action="remove-shift"[^>]*>Remove shift</);
  // An edit keeps its volunteer: no picker.
  assert.doesNotMatch(html, /name="volunteerId"/);
});

test("shift drawer: it says in words why a shift is flagged", () => {
  const notes = (over, day = {}) => {
    const flagged = shift({ role: "reviewer", ...over });
    const html = shiftDrawer(drawerState({ mode: "edit", shiftId: "s-1", revision: 1, volunteerId: "p-rowan", name: "Rowan Diaz", role: "reviewer", startHour: 10, endHour: 13 }, adminDay({ shifts: [flagged], ...day })));
    return [...html.matchAll(/<li><strong>([^<]*)<\/strong> ([^<]*)<\/li>/g)].map((m) => m[1] + " " + m[2]);
  };
  assert.deepEqual(notes({ flags: ["outsideSiteHours", "roleRemoved", "noSignIn", "notCleared"] }), [
    "Not cleared. This volunteer isn&#39;t cleared to work yet. The Roster says what is missing.",
    "No sign-in. This volunteer has no sign-in, so they can&#39;t see this shift.",
    "Role removed. Reviewer is no longer one of this volunteer&#39;s roles.",
    "Outside site hours. The site is open 10 am – 4 pm this day.",
  ]);
  assert.deepEqual(notes({ flags: ["outsideSiteHours"] }, { weekday: 1, hours: null }), ["Outside site hours. The site is closed on Mondays."]);
  assert.deepEqual(notes({ flags: [] }), []);
});

test("remove shift: the shared confirmation names the volunteer", () => {
  const day = adminDay();
  const html = dialog(
    state(day, {
      dialog: "remove-shift",
      dialogContext: { shiftId: "s-hana" },
      principal: { access: "staff", clearance: cleared({ isAdmin: true }) },
    }),
  );
  assert.match(html, /Remove Hana Lee&#39;s shift\?/);
  assert.match(html, /data-action="confirm-remove-shift"/);
  assert.match(html, /data-action="close-dialog"/);
  assert.match(removeShiftDialogBody(state(day, { dialogContext: { shiftId: "s-hana" } })), /confirm-remove-shift/);
});

test("the shift drawer renders in the shared dialog", () => {
  const html = dialog(
    drawerState({ mode: "add", volunteerId: null, role: null, startHour: 10, endHour: 13 }),
  );
  assert.match(html, /<h2 id="modal-title">Add shift<\/h2>/);
  assert.match(html, /id="shift-form"/);
});

test("staffScreen: a cleared schedule viewer on the schedule sees it; one who is not gets the board", () => {
  const principal = (scheduleViewer) => ({
    userId: "u1",
    access: "staff",
    personId: "p-rowan",
    personName: "Rowan Diaz",
    clearance: { ...cleared({ capabilities: ["prepare"] }), scheduleViewer },
  });
  const base = {
    people: [{ id: "p-rowan", name: "Rowan Diaz", capabilities: ["prepare"] }],
    cases: [],
    lists: { cases: "ready", schedule: "ready" },
    boardFilters: {},
  };
  const html = staffScreen({ ...state(viewerDay()), ...base, principal: principal(true) });
  assert.match(html, /<h1>Schedule<\/h1>/);
  assert.match(html, /data-action="open-schedule"[^>]*aria-current="page"/);
  const not = staffScreen({ ...state(viewerDay()), ...base, principal: principal(false) });
  assert.doesNotMatch(not, /<h1>Schedule<\/h1>/);
  assert.doesNotMatch(not, /open-schedule/);
  assert.match(not, /Work board/);
});

// ---- Check-ins on the admin Schedule (change add-volunteer-check-in, Task 6) ----

// New York is UTC-5 on 2027-02-06. Fictional people only.
const ny = (hm, date = "2027-02-06") => new Date(`${date}T${hm}:00-05:00`).toISOString();
const checkIn = (over = {}) => ({
  checkInId: "ci-rowan",
  revision: 1,
  volunteerId: "p-rowan",
  name: "Rowan Diaz",
  checkedInAt: ny("09:52"),
  checkedOutAt: ny("13:10"),
  endsAt: ny("13:10"),
  state: "out",
  minutes: 198,
  flags: { noCheckOut: false, notScheduled: false, corrected: false, outsideSiteHours: false },
  correctedByName: null,
  ...over,
});
const barsIn = (html) => [...html.matchAll(/<button[^>]*class="check-in-bar[^"]*"[\s\S]*?<\/button>/g)].map((m) => m[0]);
// One volunteer's row of the grid, up to the next row.
const rowOf = (html, volunteerId) => {
  const at = html.indexOf(`data-volunteer-id="${volunteerId}"`);
  const from = html.lastIndexOf('<div class="schedule-row', at);
  const next = html.indexOf('<div class="schedule-row', at);
  return html.slice(from, next === -1 ? undefined : next);
};
const checkInDay = (checkIns, over = {}) =>
  adminDay({ shifts: [shift({ shiftId: "s-rowan", flags: [], counts: "preparer" })], checkIns, ...over });

test("schedule: admin bar under its shift", () => {
  const html = scheduleScreen(state(checkInDay([checkIn()])));
  const row = rowOf(html, "p-rowan");
  const bars = barsIn(row);
  assert.equal(bars.length, 1);
  // A thin bar with no text, from 9:52 am in hours that start at 9 am.
  assert.equal(bars[0].replace(/<[^>]*>/g, ""), "");
  assert.match(bars[0], /<span class="check-in-line"><\/span>/);
  assert.match(bars[0], /style="grid-row: 1; --from: 12\.38; --long: 47\.14"/);
  // Under the shift, in the same row.
  assert.ok(row.indexOf("schedule-shift") < row.indexOf("check-in-bar"));
});

test("schedule: unscheduled row", () => {
  const html = scheduleScreen(
    state(
      checkInDay([
        checkIn({
          checkInId: "ci-ari",
          volunteerId: "p-ari",
          name: "Ari Moss",
          checkedInAt: ny("11:00"),
          checkedOutAt: null,
          endsAt: ny("12:30"),
          state: "open",
          flags: { noCheckOut: false, notScheduled: true, corrected: false, outsideSiteHours: false },
        }),
      ]),
    ),
  );
  const row = rowOf(html, "p-ari");
  assert.match(row, /Ari Moss/);
  const [bar] = barsIn(row);
  // Still open, which looks different from a finished one.
  assert.match(bar, /class="check-in-bar open"/);
  assert.match(bar, /aria-label="Ari Moss, checked in 11:00 am – now, Not scheduled" title="Ari Moss, checked in 11:00 am – now, Not scheduled"/);
  // Rows stay ordered by name: Ari Moss before Rowan Diaz.
  assert.ok(html.indexOf('data-volunteer-id="p-ari"') < html.indexOf('data-volunteer-id="p-rowan"'));
});

test("schedule: missed", () => {
  const html = scheduleScreen(
    state(
      checkInDay([
        checkIn({
          checkedInAt: ny("10:05"),
          checkedOutAt: null,
          endsAt: ny("13:00"),
          state: "missed",
          flags: { noCheckOut: true, notScheduled: false, corrected: false, outsideSiteHours: false },
        }),
      ]),
    ),
  );
  const [bar] = barsIn(html);
  assert.match(bar, /aria-label="Rowan Diaz, checked in 10:05 am – no check-out, No check-out" title="Rowan Diaz, checked in 10:05 am – no check-out, No check-out"/);
});

test("schedule: closed day lists check-ins for admins", () => {
  const monday = checkIn({
    checkInId: "ci-ari",
    volunteerId: "p-ari",
    name: "Ari Moss",
    checkedInAt: ny("11:00", "2027-02-08"),
    checkedOutAt: ny("12:00", "2027-02-08"),
    endsAt: ny("12:00", "2027-02-08"),
    flags: { noCheckOut: false, notScheduled: true, corrected: false, outsideSiteHours: true },
  });
  const html = scheduleScreen(state(adminDay({ date: "2027-02-08", weekday: 1, hours: null, shifts: [], checkIns: [monday] })));
  assert.match(html, /The site is closed on Mondays\./);
  assert.doesNotMatch(html, /schedule-grid/);
  const list = html.match(/<ul class="check-in-list">[\s\S]*?<\/ul>/)?.[0] ?? "";
  assert.match(list, /<li>/);
  assert.match(list, /Ari Moss/);
  assert.match(list, /11:00 am – 12:00 pm/);
  assert.match(list, /title="Ari Moss, checked in 11:00 am – 12:00 pm, Not scheduled, Outside site hours"/);
  assert.doesNotMatch(list, /badge/);
  assert.match(list, /data-action="open-check-in"/);
  // No site hours at all: the list stays below that message too.
  const none = scheduleScreen(state(adminDay({ hours: null, anyOpen: false, shifts: [], checkIns: [monday] })));
  assert.match(none, /Set site hours in Season settings first\.[\s\S]*class="check-in-list"/);
});

test('schedule: each bar is a button with data-action="open-check-in"', () => {
  const html = scheduleScreen(state(checkInDay([checkIn()])));
  const [bar] = barsIn(html);
  assert.match(bar, /^<button type="button" class="check-in-bar"/);
  assert.match(bar, /data-action="open-check-in"/);
  assert.match(bar, /data-check-in-id="ci-rowan"/);
  assert.match(bar, /aria-label="Rowan Diaz, checked in 9:52 am – 1:10 pm" title="Rowan Diaz, checked in 9:52 am – 1:10 pm"/);
});

test("schedule: a row with no check-in has no second line, and check-ins close together take a line each", () => {
  const at = (id, from, to) => checkIn({ checkInId: id, checkedInAt: ny(from), checkedOutAt: ny(to), endsAt: ny(to) });
  const lines = (...checkIns) => barsIn(scheduleScreen(state(checkInDay(checkIns)))).map((bar) => Number(bar.match(/grid-row: (\d+)/)[1]));
  assert.deepEqual(lines(at("a", "10:00", "12:00"), at("b", "13:00", "15:00")), [1, 1]);
  assert.deepEqual(lines(at("a", "10:00", "10:05"), at("b", "10:10", "12:00")), [1, 2]);
  const none = scheduleScreen(state(checkInDay([])));
  assert.doesNotMatch(none, /check-in-track|has-check-ins/);
  assert.match(scheduleScreen(state(checkInDay([checkIn()]))), /class="schedule-row has-check-ins" data-volunteer-id="p-rowan"/);
});

test("schedule: Add check-in on today and past, not future", () => {
  const today = nyToday(Date.now());
  const on = (date, over = {}) => scheduleScreen(state(checkInDay([], { date, ...over })));
  assert.match(on(today), /data-action="add-check-in"[^>]*>\+ Add check-in</);
  assert.match(on(addDays(today, -1)), /\+ Add check-in/);
  assert.doesNotMatch(on(addDays(today, 1)), /Add check-in/);
  assert.match(on(addDays(today, 1)), /\+ Add shift/);
  // Beside Add shift.
  assert.match(on(today), /\+ Add shift[\s\S]*\+ Add check-in/);
  // A closed day still takes a check-in.
  assert.match(on(today, { hours: null }), /\+ Add check-in/);
});

test("schedule: read-only has no check-ins", () => {
  const today = nyToday(Date.now());
  const stray = checkIn({
    checkInId: "ci-ari",
    volunteerId: "p-ari",
    name: "Ari Moss",
    flags: { noCheckOut: false, notScheduled: true, corrected: false, outsideSiteHours: false },
  });
  const html = scheduleScreen(state(viewerDay({ date: today, checkIns: [checkIn(), stray] })));
  assert.equal(html, scheduleScreen(state(viewerDay({ date: today }))));
  assert.doesNotMatch(html, /check-in-bar/);
  assert.doesNotMatch(html, /Add check-in/);
  assert.doesNotMatch(html, /Ari Moss/);
  const closed = scheduleScreen(state(viewerDay({ date: today, hours: null, checkIns: [stray] })));
  assert.doesNotMatch(closed, /check-in-list|Ari Moss|Add check-in/);
});

const checkInDrawerState = (drawer, day = checkInDay([checkIn()])) =>
  state(day, {
    dialog: "check-in",
    dialogContext: { checkInId: drawer.checkInId },
    schedule: { date: day.date, day, drawer: null, checkInDrawer: drawer },
  });

test("drawer: corrected and missed notes", () => {
  const missed = checkIn({
    checkedInAt: ny("10:05"),
    checkedOutAt: null,
    endsAt: ny("13:00"),
    state: "missed",
    flags: { noCheckOut: true, notScheduled: false, corrected: true, outsideSiteHours: false },
    correctedByName: "Sam Lee",
  });
  const html = checkInDrawer(
    checkInDrawerState(
      { mode: "edit", checkInId: "ci-rowan", revision: 1, volunteerId: "p-rowan", name: "Rowan Diaz", checkedIn: "10:05", checkedOut: null },
      checkInDay([missed]),
    ),
  );
  assert.match(html, /<li><strong>Corrected<\/strong> by Sam Lee\.<\/li>/);
  assert.match(html, /<li><strong>No check-out\.<\/strong> Counted to 1 pm\.<\/li>/);
  assert.match(html, /data-action="remove-check-in"[^>]*>Remove check-in</);
  assert.match(html, /data-action="save-check-in"/);
  // Checked out is empty.
  assert.match(html, /<select id="check-in-out"[\s\S]*?<option value="" selected>/);
  // The other two, on a closed day.
  const stray = checkInDrawer(
    checkInDrawerState(
      { mode: "edit", checkInId: "ci-rowan", revision: 1, volunteerId: "p-rowan", name: "Rowan Diaz", checkedIn: "09:52", checkedOut: "13:10" },
      checkInDay([checkIn({ flags: { noCheckOut: false, notScheduled: true, corrected: false, outsideSiteHours: true } })], { weekday: 1, hours: null }),
    ),
  );
  assert.match(stray, /<strong>Not scheduled\.<\/strong> This volunteer has no shift this day\./);
  assert.match(stray, /<strong>Outside site hours\.<\/strong> The site is closed on Mondays\./);
  // Neither note on a plain one.
  const plain = checkInDrawer(
    checkInDrawerState({ mode: "edit", checkInId: "ci-rowan", revision: 1, volunteerId: "p-rowan", name: "Rowan Diaz", checkedIn: "09:52", checkedOut: "13:10" }),
  );
  assert.doesNotMatch(plain, /schedule-notes|Corrected|No check-out\./);
});

test("drawer: an off-step saved time stays selected, in 5-minute steps", () => {
  const html = checkInDrawer(
    checkInDrawerState({ mode: "edit", checkInId: "ci-rowan", revision: 1, volunteerId: "p-rowan", name: "Rowan Diaz", checkedIn: "09:52", checkedOut: "13:10" }),
  );
  const select = (id) => html.match(new RegExp(`<select id="${id}"[\\s\\S]*?</select>`))[0];
  assert.match(select("check-in-in"), /<option value="09:52" selected>9:52 am</);
  assert.match(select("check-in-in"), /<option value="09:50">9:50 am</);
  assert.match(select("check-in-in"), /<option value="09:55">9:55 am</);
  assert.match(select("check-in-out"), /<option value="13:10" selected>1:10 pm</);
  // An edit keeps its volunteer.
  assert.doesNotMatch(html, /name="volunteerId"/);
});

test("drawer: Checked out offers midnight once, as the day's end", () => {
  for (const checkedOut of [null, "13:10"]) {
    const html = checkInDrawer(
      checkInDrawerState({ mode: "edit", checkInId: "ci-rowan", revision: 1, volunteerId: "p-rowan", name: "Rowan Diaz", checkedIn: "09:52", checkedOut }),
    );
    const select = (id) => html.match(new RegExp(`<select id="${id}"[\\s\\S]*?</select>`))[0];
    const out = select("check-in-out");
    const midnight = [...out.matchAll(/<option value="([^"]*)"[^>]*>12:00 am[^<]*</g)];
    assert.equal(midnight.length, 1, `${checkedOut}: one midnight option`);
    assert.match(out, /<option value="24:00">12:00 am \(midnight\)</);
    assert.doesNotMatch(out, /value="00:00"/);
    assert.match(out, /<option value=""[^>]*>Not checked out</);
    // Checked in still starts at midnight, unlabelled.
    assert.match(select("check-in-in"), /<option value="00:00">12:00 am</);
  }
});

test("drawer: Add check-in picks a volunteer, usual days first", () => {
  const html = checkInDrawer(
    checkInDrawerState({ mode: "add", checkInId: null, revision: null, volunteerId: null, name: null, checkedIn: "10:00", checkedOut: null }, adminDay()),
  );
  const names = [...html.matchAll(/name="volunteerId" value="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(names, ["p-hana", "p-wen", "p-ari"]);
  assert.doesNotMatch(html, /Remove check-in/);
  assert.match(html, /<span>Checked in<\/span>/);
  assert.match(html, /<span>Checked out<\/span>/);
});

test("the check-in drawer and its Remove confirmation render in the shared dialog", () => {
  const drawer = { mode: "add", checkInId: null, revision: null, volunteerId: null, name: null, checkedIn: "10:00", checkedOut: null };
  const html = dialog(checkInDrawerState(drawer, adminDay()));
  assert.match(html, /<h2 id="modal-title">Add check-in<\/h2>/);
  assert.match(html, /id="check-in-form"/);
  assert.match(html, /VOLUNTEERS · SCHEDULE/);
  const ari = checkIn({ checkInId: "ci-ari", volunteerId: "p-ari", name: "Ari Moss" });
  const remove = dialog(
    state(checkInDay([ari]), {
      dialog: "remove-check-in",
      dialogContext: { checkInId: "ci-ari" },
      principal: { access: "staff", clearance: cleared({ isAdmin: true }) },
    }),
  );
  assert.match(remove, /Remove Ari Moss&#39;s check-in\?/);
  assert.match(remove, /data-action="confirm-remove-check-in" data-check-in-id="ci-ari"/);
  assert.match(removeCheckInDialogBody(state(checkInDay([ari]), { dialogContext: { checkInId: "ci-ari" } })), /confirm-remove-check-in/);
});

// ---- the role colours (change show-schedule-by-week, design D8) ----------

// Machado, Oliveira and Fernandes 2009, severity 1, on linear RGB.
const VISION = {
  normal: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
const times = (matrix, v) => matrix.map((row) => row.reduce((sum, n, i) => sum + n * v[i], 0));
const linear = (hex) =>
  [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
const oklab = (rgb) =>
  times(
    [[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]],
    times([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]], rgb).map(Math.cbrt),
  );

test("schedule: the five role colours can be told apart in every kind of vision, and stand out on white", () => {
  const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
  const colors = Object.keys(ROLE_LABELS).map((role) => [role, css.match(new RegExp(`--vt-role-${role}: (#[0-9a-f]{6});`))?.[1]]);
  for (const [role, hex] of colors) {
    assert.ok(hex, role);
    const [r, g, b] = linear(hex);
    assert.ok(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) >= 3, `${role} on white`);
    assert.ok(css.includes(`.schedule-panel .role-${role} {\n  --role: var(--vt-role-${role});\n}`), `${role} is used`);
  }
  for (const [vision, matrix] of Object.entries(VISION)) {
    const seen = colors.map(([role, hex]) => [role, oklab(times(matrix, linear(hex)).map((c) => Math.min(1, Math.max(0, c))))]);
    seen.forEach(([role, a], i) => {
      for (const [other, b] of seen.slice(i + 1)) {
        const distance = 100 * Math.hypot(...a.map((n, at) => n - b[at]));
        assert.ok(distance >= 15, `${vision}: ${role} and ${other} are ${distance.toFixed(1)} apart`);
      }
    });
  }
});
