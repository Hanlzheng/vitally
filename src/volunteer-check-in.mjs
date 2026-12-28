// Volunteer check-in (capability `volunteer-check-in`): labels, bar placement
// and hours arithmetic. Pure functions; the views render what they return.
// Times are New York wall times, whatever the viewer's time zone.

// ALREADY_CHECKED_IN and NOT_CHECKED_IN are not said: another device already
// did it, so the control re-reads quietly (design D6).
export const CHECK_IN_REFUSALS = Object.freeze({
  OUT_BEFORE_IN: "The check-out must be after the check-in.",
  IN_FUTURE: "A check-in can't be in the future.",
  OVERLAP: "That volunteer already has a check-in at that time.",
  NOT_ON_ROSTER: "That volunteer isn't on this season's roster.",
  DEACTIVATED: "That volunteer's account is deactivated.",
});

const nyParts = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// The New York hour (0-23) and minute of an ISO instant.
function parts(iso) {
  const p = Object.fromEntries(nyParts.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { hour: Number(p.hour) % 24, minute: Number(p.minute) };
}

const pad = (n) => String(n).padStart(2, "0");

export function hhmm(iso) {
  const { hour, minute } = parts(iso);
  return `${pad(hour)}:${pad(minute)}`;
}

export function timeLabel(iso) {
  const { hour, minute } = parts(iso);
  return `${hour % 12 === 0 ? 12 : hour % 12}:${pad(minute)} ${hour < 12 ? "am" : "pm"}`;
}

export function barLabel(checkIn) {
  const start = timeLabel(checkIn.checkedInAt);
  if (checkIn.state === "open") return `${start} – now`;
  if (checkIn.state === "missed") return `${start} – no check-out`;
  return `${start} – ${timeLabel(checkIn.checkedOutAt)}`;
}

const minutesOfDay = (iso) => {
  const { hour, minute } = parts(iso);
  return hour * 60 + minute;
};

// Its start and end in minutes of its New York day, both from the clock, so
// they agree with its times on the day the clocks change. The instants say
// which day the end is on: the next midnight reads as 24:00.
function minutesSpan(checkIn) {
  const start = minutesOfDay(checkIn.checkedInAt);
  const clock = minutesOfDay(checkIn.endsAt);
  const passed = (Date.parse(checkIn.endsAt) - Date.parse(checkIn.checkedInAt)) / 60000;
  return { start, end: clock + 1440 * Math.round((start + passed - clock) / 1440) };
}

/** The whole hours a check-in touches, one at least: 9:52 am to 1:10 pm is 9 to 14. */
export function checkInHours(checkIn) {
  const { start, end } = minutesSpan(checkIn);
  const from = Math.floor(start / 60);
  return { from, to: Math.min(24, Math.max(from + 1, Math.ceil(end / 60))) };
}

// Percentages of the span of hours, or null with no part inside it. One that
// has only just begun has no width yet.
export function barPlacement(checkIn, hours) {
  const span = (hours.close - hours.open) * 60;
  const { start, end } = minutesSpan(checkIn);
  const from = Math.max(start, hours.open * 60);
  const to = Math.min(end, hours.close * 60);
  if (span <= 0 || to < from) return null;
  return { left: ((from - hours.open * 60) / span) * 100, width: ((to - from) / span) * 100 };
}

// How long a bar is as wide as its press area: 44 px on a phone's 30 px hours.
const TARGET_MINUTES = 90;

/**
 * The line (from 1) of each of one person's check-ins, in start order. A bar
 * shorter than its press area takes that much room, so one that starts too
 * soon after it goes on a line of its own and both can be pressed.
 */
export function checkInLines(checkIns, hours) {
  const ends = [];
  return checkIns.map((checkIn) => {
    const { start, end } = minutesSpan(checkIn);
    // The press area is moved in from the last hour's edge.
    const from = Math.min(start, hours.close * 60 - TARGET_MINUTES);
    const free = ends.findIndex((taken) => taken <= from);
    const line = free === -1 ? ends.length : free;
    ends[line] = Math.max(end, from + TARGET_MINUTES);
    return line + 1;
  });
}

export function timeOptions(saved, { allow24 = false } = {}) {
  const options = [];
  for (let m = 0; m < 24 * 60; m += 5) options.push(`${pad(Math.floor(m / 60))}:${pad(m % 60)}`);
  if (allow24) options.push("24:00");
  if (saved && !options.includes(saved)) {
    options.push(saved);
    options.sort();
  }
  return options;
}

// "Counted to 1 pm." (":00" dropped from the end).
export function missedNote(checkIn) {
  return `Counted to ${timeLabel(checkIn.endsAt).replace(":00", "")}.`;
}

// Minutes as hours to one decimal, half up, with whole numbers bare.
export function formatHours(minutes) {
  const tenths = Math.round((minutes * 10) / 60);
  return tenths % 10 === 0 ? String(tenths / 10) : `${Math.floor(tenths / 10)}.${tenths % 10}`;
}

export function checkInTags(flags) {
  const tags = [];
  if (flags.noCheckOut) tags.push("No check-out");
  if (flags.notScheduled) tags.push("Not scheduled");
  if (flags.corrected) tags.push("Corrected");
  if (flags.outsideSiteHours) tags.push("Outside site hours");
  return tags;
}
