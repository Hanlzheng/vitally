// The Schedule: a week's strip and one of its days (change
// show-schedule-by-week), a row per volunteer with a shift that day, a column
// per hour. A workspace admin (the read's own `canEdit`) gets what is wrong
// with a shift, "+ Add shift" and a button on every shift, and (change
// add-volunteer-check-in, design D7) the day's check-ins as bars, "+ Add
// check-in" and their drawer; anyone else reads names, roles and hours.
// Staff text, English only. Pure: `state.schedule.days` holds the week's
// `vitally_schedule_day` answers by date, `state.schedule.day` the chosen one.
import { esc, button, confirmBody, loadingLine, unloadedLine } from "./ui.mjs";
import {
  ROLE_LABELS,
  hourLabel,
  dayLabel,
  weekdayPlural,
  weekDates,
  weekLabel,
  nextOpenDate,
  orderCandidates,
  scheduleRows,
  nyToday,
} from "./volunteer-schedule.mjs";
import { pageHeader, checkInControl } from "./page-header.mjs";
import { barLabel, barPlacement, checkInHours, checkInLines, checkInTags, timeOptions, missedNote } from "./volunteer-check-in.mjs";

// What is wrong with a shift, in the order the database gives them.
export const FLAG_TAGS = Object.freeze({
  notCleared: "Not cleared",
  noSignIn: "No sign-in",
  roleRemoved: "Role removed",
  outsideSiteHours: "Outside site hours",
});

const roleLabel = (role) => ROLE_LABELS[role] ?? String(role ?? "");
const hoursText = (start, end) => `${hourLabel(start)} – ${hourLabel(end)}`;
const disabled = (busy) => (busy ? " disabled" : "");

// The ones about the volunteer outline the shift's bar; being outside site
// hours shows by where the bar is.
const OUTLINED = ["notCleared", "noSignIn", "roleRemoved"];

const flagTags = (shift) => Object.keys(FLAG_TAGS).filter((flag) => (shift?.flags ?? []).includes(flag)).map((flag) => FLAG_TAGS[flag]);
const tagList = (tags) =>
  tags.length ? `<span class="schedule-tags">${tags.map((tag) => `<span class="badge amber">${esc(tag)}</span>`).join("")}</span>` : "";

/** What a shift button says to a screen reader: "Rowan Diaz, Preparer, 10 am to 1 pm" (then its tags). */
export const shiftLabel = (shift, tags = []) =>
  [shift.name, roleLabel(shift.role), `${hourLabel(shift.startHour)} to ${hourLabel(shift.endHour)}`, ...tags].join(", ");

// The grid's column for an hour: the names take the first.
const column = (hour, hours) => hour - hours.open + 2;

const SWATCH = `<span class="schedule-swatch"></span>`;

// One shift: a button for an admin, text for anyone else. On the grid it spans
// its hours and holds only its role's bar. In a closed day's list (`shown`, the
// grid's hours, null) it is in words, with its name. What is wrong with it is
// in its tooltip and spoken label only; the drawer says it in full.
function shiftElement(shift, admin, { shown = null, hours = null } = {}) {
  const label = esc(shiftLabel(shift, admin ? flagTags(shift) : []));
  const style = shown ? ` style="grid-column: ${column(shift.startHour, shown)} / span ${shift.endHour - shift.startHour}"` : "";
  const outlined = admin && OUTLINED.some((flag) => (shift.flags ?? []).includes(flag));
  const cls = `schedule-shift role-${esc(shift.role)}${outlined ? " flagged" : ""}`;
  const inner = shown
    ? `<span class="schedule-bar"></span>`
    : `${SWATCH}<span class="schedule-shift-name">${esc(shift.name)}</span><span class="schedule-role">${esc(
        roleLabel(shift.role),
      )}</span><span class="schedule-time">${esc(hoursText(shift.startHour, shift.endHour))}</span>`;
  if (!admin) return `<span class="${cls}"${style} title="${label}">${inner}${shown ? `<span class="sr-only">${label}</span>` : ""}</span>`;
  // The edge zones a pointer drags to change the hours; keyboard users change
  // them in the drawer. An edge only where dragging it alone can leave the
  // shift inside the open hours.
  const edges = shown
    ? `${
        shift.endHour > hours.open && shift.endHour <= hours.close
          ? `<span class="schedule-edge start" data-edge="start" aria-hidden="true"></span>`
          : ""
      }${
        shift.startHour >= hours.open && shift.startHour < hours.close
          ? `<span class="schedule-edge end" data-edge="end" aria-hidden="true"></span>`
          : ""
      }`
    : "";
  return `<button type="button" class="${cls}" data-action="open-shift" data-shift-id="${esc(
    shift.shiftId,
  )}"${style} aria-label="${label}" title="${label}">${inner}${edges}</button>`;
}

// ---- check-ins (change add-volunteer-check-in, design D7) ----------------

/** What a check-in button says to a screen reader: "Ari Moss, checked in 9:52 am – 1:10 pm" (then its tags). */
export const checkInLabel = (checkIn, tags = checkInTags(checkIn?.flags ?? {})) =>
  [checkIn.name, `checked in ${barLabel(checkIn)}`, ...tags].join(", ");

const percent = (n) => Number(n.toFixed(2));

// One check-in: a button, an admin's only. On the grid (`placement`) it is a
// thin bar with no text, on its line of the row's track; `--from` and `--long`
// are percentages of the hours shown, for the stylesheet to place the bar and
// its press area. In the closed day's list it is in words.
function checkInBar(checkIn, placement = null, line = 1) {
  const label = esc(checkInLabel(checkIn));
  const style = placement ? ` style="grid-row: ${line}; --from: ${percent(placement.left)}; --long: ${percent(placement.width)}"` : "";
  const inner = placement
    ? `<span class="check-in-line"></span>`
    : `<span class="check-in-name">${esc(checkIn.name)}</span><span class="check-in-time">${esc(barLabel(checkIn))}</span>`;
  return `<button type="button" class="check-in-bar${checkIn.state === "open" ? " open" : ""}" data-action="open-check-in" data-check-in-id="${esc(
    checkIn.checkInId,
  )}"${style} aria-label="${label}" title="${label}">${inner}</button>`;
}

// A closed day, or no open weekday: the admin's check-ins as a list, by name.
function checkInList(day) {
  const checkIns = scheduleRows([], day.checkIns ?? []).flatMap((row) => row.checkIns);
  return checkIns.length
    ? `<ul class="check-in-list">${checkIns.map((checkIn) => `<li>${checkInBar(checkIn)}</li>`).join("")}</ul>`
    : "";
}

// A closed day, or no open weekday: the shifts saved on it before it closed
// (#275), by name then start, so they stay reachable. An admin's are buttons
// that open the shift drawer; anyone else reads them.
function closedShiftList(day, admin) {
  const shifts = scheduleRows(day.shifts ?? []).flatMap((row) => row.shifts);
  return shifts.length
    ? `<ul class="schedule-closed-shifts" aria-label="Shifts">${shifts
        .map((shift) => `<li>${shiftElement(shift, admin)}</li>`)
        .join("")}</ul>`
    : "";
}

// The hours the grid shows: the open ones, stretched to the day's shifts and,
// for an admin, its check-ins, so nothing on the day is cut off or left out.
function shownHours(day, admin) {
  const spans = [
    { from: day.hours.open, to: day.hours.close },
    ...(day.shifts ?? []).map((shift) => ({ from: shift.startHour, to: shift.endHour })),
    ...(admin ? (day.checkIns ?? []).map(checkInHours) : []),
  ];
  return { open: Math.min(...spans.map((span) => span.from)), close: Math.max(...spans.map((span) => span.to)) };
}

const closedClass = (hour, hours) => (hour < hours.open || hour >= hours.close ? " closed" : "");

function volunteerRow(row, shown, hours, admin) {
  const cells = [];
  for (let hour = shown.open; hour < shown.close; hour += 1)
    cells.push(`<span class="schedule-cell${closedClass(hour, hours)}" data-hour="${hour}" style="grid-column: ${column(hour, shown)}"></span>`);
  // An admin's check-ins, on their own line under the shifts, so they take no
  // part in a drag.
  const checkIns = admin ? (row.checkIns ?? []) : [];
  const lines = checkInLines(checkIns, shown);
  const track = checkIns.length
    ? `<div class="check-in-track" style="grid-column: 2 / span ${shown.close - shown.open}">${checkIns
        .map((checkIn, at) => checkInBar(checkIn, barPlacement(checkIn, shown), lines[at]))
        .join("")}</div>`
    : "";
  return `<div class="schedule-row${track ? " has-check-ins" : ""}" data-volunteer-id="${esc(row.volunteerId)}"><span class="schedule-name">${esc(
    row.name,
  )}</span>${cells.join("")}${row.shifts.map((shift) => shiftElement(shift, admin, { shown, hours })).join("")}${track}</div>`;
}

// The five roles and their colours, over a day with a shift.
const colorKey = () =>
  `<ul class="schedule-key" aria-label="Role colors">${Object.entries(ROLE_LABELS)
    .map(([role, label]) => `<li class="role-${role}">${SWATCH}${esc(label)}</li>`)
    .join("")}</ul>`;

function openDay(day, admin) {
  const { hours } = day;
  const shown = shownHours(day, admin);
  const shifts = day.shifts ?? [];
  const head = [];
  for (let hour = shown.open; hour < shown.close; hour += 1)
    head.push(`<span class="schedule-hour${closedClass(hour, hours)}" data-hour="${hour}" style="grid-column: ${column(hour, shown)}">${esc(hourLabel(hour))}</span>`);
  // An admin also gets a row for a volunteer who checked in with no shift.
  const rows = scheduleRows(shifts, admin ? (day.checkIns ?? []) : []).map((row) => volunteerRow(row, shown, hours, admin));
  const grid = rows.length
    ? `<div class="schedule-scroll" role="region" aria-label="Shifts" tabindex="0"><div class="schedule-grid${
        admin ? " can-drag" : ""
      }" style="--schedule-hours: ${shown.close - shown.open}"><div class="schedule-row schedule-head"><span class="schedule-name"></span>${head.join(
        "",
      )}</div>${rows.join("")}</div></div>`
    : "";
  return `${shifts.length ? colorKey() : `<p class="muted schedule-empty">No shifts on this day.</p>`}${grid}`;
}

// "Go to Saturday, December 26" on a closed day, once every nearer day has loaded.
function nextOpenButton(date, view) {
  const next = date ? nextOpenDate(view.days ?? {}, date) : null;
  if (!next) return "";
  return button(`Go to ${esc(dayLabel(next))}`, "schedule-next-open", "secondary", `data-date="${next}"`);
}

function dayBody(day, date, view, admin) {
  if (day.hours) return openDay(day, admin);
  const lists = `${closedShiftList(day, admin)}${admin ? checkInList(day) : ""}`;
  if (admin && day.anyOpen === false) {
    const link = day.canEditSettings === true ? ` ${button("Season settings", "open-season-settings", "text")}` : "";
    return `<p class="notice schedule-notice" role="note">Set site hours in Season settings first.${link}</p>${lists}`;
  }
  return `<p class="schedule-closed">${esc(`The site is closed on ${weekdayPlural(day.weekday)}.`)}</p>${nextOpenButton(date, view)}${lists}`;
}

const counted = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// One day of the strip. A day still being read shows only its date.
function stripDay(date, view, today) {
  const day = view.days?.[date] ?? null;
  const shifts = counted((day?.shifts ?? []).length, "shift");
  const lines = day
    ? day.hours
      ? [shifts]
      : ["Closed", ...((day.shifts ?? []).length ? [shifts] : [])]
    : (view.failed ?? []).includes(date)
      ? ["Not loaded"]
      : [];
  // A closed day's check-ins are only in its label, and an admin's only.
  const checkIns = day && !day.hours && day.canEdit === true ? (day.checkIns ?? []).length : 0;
  const label = [
    dayLabel(date),
    ...(date === today ? ["today"] : []),
    ...lines.map((line) => line.toLowerCase()),
    ...(checkIns ? [counted(checkIns, "check-in")] : []),
  ].join(", ");
  return `<button type="button" class="schedule-strip-day${day && !day.hours ? " closed" : ""}" id="schedule-date-${date}" data-action="schedule-select" data-date="${date}" aria-pressed="${
    date === view.date
  }"${date === today ? ' aria-current="date"' : ""} aria-label="${esc(label)}"><span>${dayLabel(date).slice(0, 3)}</span><strong>${Number(
    date.slice(8),
  )}</strong>${lines.map((line) => `<span>${line}</span>`).join("")}</button>`;
}

/**
 * The Schedule page: its header, the week's strip and the chosen day. Whether
 * it edits is the read's own `canEdit`, never the sidebar's view of the person.
 */
export function scheduleScreen(state) {
  const view = state?.schedule ?? {};
  const day = view.day ?? null;
  const date = view.date ?? null;
  const admin = day?.canEdit === true;
  const today = nyToday(Date.now());
  const week = `<div class="schedule-week"><h2 id="schedule-week">${esc(date ? weekLabel(date) : "")}</h2>${button(
    "‹",
    "schedule-prev",
    "text",
    'aria-label="Previous week"',
  )}${button("›", "schedule-next", "text", 'aria-label="Next week"')}${button("Today", "schedule-today", "text")}</div>`;
  const strip = date
    ? `<div class="schedule-strip" role="group" aria-labelledby="schedule-week">${weekDates(date)
        .map((entry) => stripDay(entry, view, today))
        .join("")}</div>`
    : "";
  // "+ Add check-in" on today and past days only (New York's today).
  const addShift = admin && day.hours ? button("+ Add shift", "open-add-shift", "primary", disabled(state?.busy)) : "";
  const addCheckIn = admin && date && date <= today ? button("+ Add check-in", "add-check-in", "secondary", disabled(state?.busy)) : "";
  const hours = day?.hours ? `<span class="schedule-open-hours">Open ${esc(hoursText(day.hours.open, day.hours.close))}</span>` : "";
  const head = `<div class="schedule-day-head"><h3 id="schedule-day">${esc(date ? dayLabel(date) : "")}</h3>${hours}${
    addShift || addCheckIn ? `<div class="schedule-day-actions">${addShift}${addCheckIn}</div>` : ""
  }</div>`;
  // A closed today says nothing while the next open day is still looked for.
  const body =
    day && (day.hours || !view.seeking)
      ? dayBody(day, date, view, admin)
      : (view.failed ?? []).includes(date)
        ? unloadedLine("This day couldn't load.")
        : loadingLine("Loading the schedule…");
  return `<main id="main" class="narrow" tabindex="-1">${pageHeader({
    title: "Schedule",
    checkIn: checkInControl(state),
  })}<section class="panel schedule-panel" aria-labelledby="schedule-week">${week}${strip}${head}${body}</section></main>`;
}

// ---- why a shift or a check-in is flagged, in words ----------------------

// The grid and the closed day's list show no tags, so a drawer says each one
// and what it means.
const flagNotes = (notes) =>
  notes.length
    ? `<ul class="schedule-notes">${notes.map(([tag, why]) => `<li><strong>${esc(tag)}</strong> ${esc(why)}</li>`).join("")}</ul>`
    : "";

const outsideNote = (day) =>
  day.hours ? `The site is open ${hoursText(day.hours.open, day.hours.close)} this day.` : `The site is closed on ${weekdayPlural(day.weekday)}.`;

const SHIFT_NOTES = {
  notCleared: () => "This volunteer isn't cleared to work yet. The Roster says what is missing.",
  noSignIn: () => "This volunteer has no sign-in, so they can't see this shift.",
  roleRemoved: (shift) => `${roleLabel(shift.role)} is no longer one of this volunteer's roles.`,
  outsideSiteHours: (shift, day) => outsideNote(day),
};
const shiftNotes = (shift, day) =>
  Object.keys(FLAG_TAGS)
    .filter((flag) => (shift?.flags ?? []).includes(flag))
    .map((flag) => [`${FLAG_TAGS[flag]}.`, SHIFT_NOTES[flag](shift, day)]);

const CHECK_IN_NOTES = {
  "No check-out": (checkIn) => ["No check-out.", missedNote(checkIn)],
  "Not scheduled": () => ["Not scheduled.", "This volunteer has no shift this day."],
  Corrected: (checkIn) => ["Corrected", `by ${checkIn.correctedByName ?? "an admin"}.`],
  "Outside site hours": (checkIn, day) => ["Outside site hours.", outsideNote(day)],
};
const checkInNotes = (checkIn, day) => checkInTags(checkIn?.flags ?? {}).map((tag) => CHECK_IN_NOTES[tag](checkIn, day));

// ---- the shift drawer ----------------------------------------------------

const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i);

// The hours a select offers: the open ones, and the value it holds (a shift
// saved before the hours moved still shows its own).
function hourOptions(hours, value, { end = false } = {}) {
  const offered = hours ? range(end ? hours.open + 1 : hours.open, end ? hours.close + 1 : hours.close) : [];
  const all = [...new Set([...offered, ...(Number.isInteger(value) ? [value] : [])])].sort((a, b) => a - b);
  return all.map((hour) => `<option value="${hour}"${hour === value ? " selected" : ""}>${esc(hourLabel(hour))}</option>`).join("");
}

function candidateItem(candidate, weekday, chosen, busy, prefix = "shift-volunteer") {
  const tags = [
    candidate.usual ? `Usually here ${weekdayPlural(weekday)}` : null,
    candidate.cleared === false ? FLAG_TAGS.notCleared : null,
    candidate.signedIn === false ? FLAG_TAGS.noSignIn : null,
  ].filter(Boolean);
  const roles = (candidate.roles ?? []).map(roleLabel).join(", ");
  return `<li><label class="shift-candidate"><input type="radio" id="${prefix}-${esc(candidate.volunteerId)}" name="volunteerId" value="${esc(candidate.volunteerId)}"${
    candidate.volunteerId === chosen ? " checked" : ""
  }${disabled(busy)}><span class="shift-candidate-name">${esc(candidate.name)}</span><span class="shift-candidate-roles muted">${esc(roles)}</span>${tagList(
    tags,
  )}</label></li>`;
}

/** The drawer's title: Add shift, or the volunteer's name. */
export const shiftDrawerTitle = (state) => {
  const drawer = state?.schedule?.drawer ?? null;
  return drawer?.mode === "edit" ? (drawer.name ?? "Edit shift") : "Add shift";
};

/**
 * The shift drawer's body (`state.schedule.drawer` is the draft): a volunteer
 * picker for a new shift, then the role (the volunteer's current roles), the
 * start and the end (the day's open hours), Save, and for a saved shift
 * Remove shift.
 */
export function shiftDrawer(state) {
  const day = state?.schedule?.day ?? null;
  const drawer = state?.schedule?.drawer ?? null;
  if (!day || !drawer) return `<p>This shift is no longer on screen.</p>`;
  const busy = state?.busy === true;
  const edit = drawer.mode === "edit";
  const candidates = Array.isArray(day.candidates) ? day.candidates : [];
  const chosen = candidates.find((entry) => entry.volunteerId === drawer.volunteerId) ?? null;
  const saved = edit ? ((day.shifts ?? []).find((entry) => entry.shiftId === drawer.shiftId) ?? null) : null;
  const intro = edit
    ? `<p class="shift-saved"><strong>${esc(drawer.name ?? saved?.name ?? "")}</strong> · ${esc(roleLabel(saved?.role ?? drawer.role))} · ${esc(
        hoursText(saved?.startHour ?? drawer.startHour, saved?.endHour ?? drawer.endHour),
      )}</p>${flagNotes(shiftNotes(saved, day))}`
    : `<fieldset class="shift-pick"><legend>Volunteer</legend>${
        candidates.length
          ? `<ul class="shift-candidates">${orderCandidates(candidates, day.weekday)
              .map((candidate) => candidateItem(candidate, day.weekday, drawer.volunteerId, busy))
              .join("")}</ul>`
          : `<p class="muted">No one on this season's roster has a role yet.</p>`
      }</fieldset>`;
  // A saved shift on a closed day (#275) can be removed but not moved: there
  // are no open hours to offer, and the database refuses its hours.
  const closedNote =
    edit && !day.hours
      ? `<p class="shift-note muted">The site is closed this day, so this shift can't move to other hours here. To move it, remove it and add it on an open day.</p>`
      : "";
  // The volunteer's current roles, and in an edit the shift's own.
  const roles = [...new Set([...(chosen?.roles ?? []), ...(edit && drawer.role ? [drawer.role] : [])])];
  const roleSelect = roles.length
    ? `<select id="shift-role" name="role"${disabled(busy)}>${roles
        .map((role) => `<option value="${esc(role)}"${role === drawer.role ? " selected" : ""}>${esc(roleLabel(role))}</option>`)
        .join("")}</select>`
    : `<select id="shift-role" name="role" disabled><option value="">Choose a volunteer first</option></select>`;
  const remove = edit
    ? button("Remove shift", "remove-shift", "text danger-text", `data-shift-id="${esc(drawer.shiftId)}"${disabled(busy)}`)
    : "";
  return `<form id="shift-form" class="staff-form shift-form" novalidate>${intro}${closedNote}<label class="field" for="shift-role"><span>Role</span>${roleSelect}</label><div class="shift-hours"><label class="field" for="shift-start"><span>Start</span><select id="shift-start" name="startHour"${disabled(
    busy,
  )}>${hourOptions(day.hours, drawer.startHour)}</select></label><label class="field" for="shift-end"><span>End</span><select id="shift-end" name="endHour"${disabled(
    busy,
  )}>${hourOptions(day.hours, drawer.endHour, { end: true })}</select></label></div><div class="drawer-actions">${button(
    "Save",
    "save-shift",
    "primary",
    disabled(busy),
  )}${remove}${button("Cancel", "close-dialog", "text")}</div></form>`;
}

// ---- Remove shift ----------------------------------------------------------

const shiftToRemove = (state) => {
  const id = state?.dialogContext?.shiftId ?? state?.schedule?.drawer?.shiftId ?? null;
  return (state?.schedule?.day?.shifts ?? []).find((entry) => entry.shiftId === id) ?? null;
};

/** "Remove Rowan Diaz's shift?" */
export const removeShiftTitle = (state) => {
  const name = shiftToRemove(state)?.name ?? state?.schedule?.drawer?.name ?? "this volunteer";
  return `Remove ${name}'s shift?`;
};

/** The shared confirmation: the shift, Remove shift, and Keep shift. */
export function removeShiftDialogBody(state) {
  const shift = shiftToRemove(state);
  const id = shift?.shiftId ?? state?.dialogContext?.shiftId ?? "";
  return confirmBody({
    lead: shift ? esc(`${roleLabel(shift.role)} · ${hoursText(shift.startHour, shift.endHour)}`) : "",
    confirm: button("Remove shift", "confirm-remove-shift", "primary full", `data-shift-id="${esc(id)}"${disabled(state?.busy === true)}`),
    keep: "Keep shift",
  });
}

// ---- the check-in drawer (change add-volunteer-check-in, design D7) -------

// "09:52" as "9:52 am"; "24:00" (the midnight that ends the day) as
// "12:00 am (midnight)".
const clockLabel = (value) => {
  if (value === "24:00") return "12:00 am (midnight)";
  const [hour, minute] = String(value).split(":").map(Number);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${String(minute).padStart(2, "0")} ${hour < 12 ? "am" : "pm"}`;
};

// A select's options in 5-minute steps, with the saved value kept though it is
// off the step (Review Focus 4): it is sent as read unless it is changed.
const timeSelect = (values, chosen) =>
  values.map((value) => `<option value="${esc(value)}"${value === chosen ? " selected" : ""}>${esc(clockLabel(value))}</option>`).join("");

const checkInOnScreen = (state, id) => (state?.schedule?.day?.checkIns ?? []).find((entry) => entry.checkInId === id) ?? null;

/** The drawer's title: Add check-in, or the volunteer's name. */
export const checkInDrawerTitle = (state) => {
  const drawer = state?.schedule?.checkInDrawer ?? null;
  return drawer?.mode === "edit" ? (drawer.name ?? "Edit check-in") : "Add check-in";
};

/**
 * The check-in drawer's body (`state.schedule.checkInDrawer` is the draft): a
 * volunteer picker for a new one (Add shift's, usual days first), then
 * Checked in and Checked out (which may be empty), Save, and for a saved one
 * its notes and Remove check-in.
 */
export function checkInDrawer(state) {
  const day = state?.schedule?.day ?? null;
  const drawer = state?.schedule?.checkInDrawer ?? null;
  if (!day || !drawer) return `<p>This check-in is no longer on screen.</p>`;
  const busy = state?.busy === true;
  const edit = drawer.mode === "edit";
  const candidates = Array.isArray(day.candidates) ? day.candidates : [];
  const saved = edit ? checkInOnScreen(state, drawer.checkInId) : null;
  const intro = edit
    ? `<p class="shift-saved"><strong>${esc(drawer.name ?? saved?.name ?? "")}</strong>${
        saved ? ` · ${esc(barLabel(saved))}` : ""
      }</p>${flagNotes(checkInNotes(saved, day))}`
    : `<fieldset class="shift-pick"><legend>Volunteer</legend>${
        candidates.length
          ? `<ul class="shift-candidates">${orderCandidates(candidates, day.weekday)
              .map((candidate) => candidateItem(candidate, day.weekday, drawer.volunteerId, busy, "check-in-volunteer"))
              .join("")}</ul>`
          : `<p class="muted">No one on this season's roster has a role yet.</p>`
      }</fieldset>`;
  const checkedOut = drawer.checkedOut ?? "";
  const remove = edit
    ? button("Remove check-in", "remove-check-in", "text danger-text", `data-check-in-id="${esc(drawer.checkInId)}"${disabled(busy)}`)
    : "";
  return `<form id="check-in-form" class="staff-form shift-form check-in-form" novalidate>${intro}<div class="shift-hours"><label class="field" for="check-in-in"><span>Checked in</span><select id="check-in-in" name="checkedIn"${disabled(
    busy,
  )}>${timeSelect(timeOptions(drawer.checkedIn), drawer.checkedIn)}</select></label><label class="field" for="check-in-out"><span>Checked out</span><select id="check-in-out" name="checkedOut"${disabled(
    busy,
  )}><option value=""${checkedOut === "" ? " selected" : ""}>Not checked out</option>${timeSelect(
    // No 00:00: a check-out at the day's start is never after the check-in.
    // Midnight is offered once, as 24:00, the end of the day.
    timeOptions(drawer.checkedOut, { allow24: true }).filter((value) => value !== "00:00" || value === checkedOut),
    checkedOut,
  )}</select></label></div><div class="drawer-actions">${button("Save", "save-check-in", "primary", disabled(busy))}${remove}${button(
    "Cancel",
    "close-dialog",
    "text",
  )}</div></form>`;
}

// ---- Remove check-in -------------------------------------------------------

const checkInToRemove = (state) =>
  checkInOnScreen(state, state?.dialogContext?.checkInId ?? state?.schedule?.checkInDrawer?.checkInId ?? null);

/** "Remove Ari Moss's check-in?" */
export const removeCheckInTitle = (state) => {
  const name = checkInToRemove(state)?.name ?? state?.schedule?.checkInDrawer?.name ?? "this volunteer";
  return `Remove ${name}'s check-in?`;
};

/** The shared confirmation: the check-in, Remove check-in, and Keep check-in. */
export function removeCheckInDialogBody(state) {
  const checkIn = checkInToRemove(state);
  const id = checkIn?.checkInId ?? state?.dialogContext?.checkInId ?? "";
  return confirmBody({
    lead: checkIn ? esc(barLabel(checkIn)) : "",
    confirm: button("Remove check-in", "confirm-remove-check-in", "primary full", `data-check-in-id="${esc(id)}"${disabled(state?.busy === true)}`),
    keep: "Keep check-in",
  });
}
