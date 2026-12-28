// The Season settings screen (change add-season-settings, design D10): the
// season card with the two upload links and the SIDN row, the Site hours card,
// the Site coordinators card with its History, and one row of season actions.
// A site coordinator gets the inputs and buttons; any other workspace admin
// the same values as text. Staff text, English only. Pure: `view` is the
// `vitally_season_settings()` answer.
import { esc, button, confirmBody, loadingLine, unloadedLine } from "./ui.mjs";
import { WEEKDAYS, hourLabel } from "./volunteer-schedule.mjs";
import { FREE_TEXT_WARNING } from "./season-export.mjs";

export const LINK_MESSAGE = "Enter a link that starts with https://.";
export const READ_ONLY_NOTE = "Only site coordinators can change these settings.";

// "2027 for TY 2026": the season is the filing year, the tax year the one before.
export const seasonLabel = (season) => `${season} for TY ${Number(season) - 1}`;

// "Nov 19, 2026": a calendar day in New York, whatever the machine's time zone.
const DAY = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
});
const longDay = (value) => {
  if (!value) return "";
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? "" : DAY.format(at);
};

const disabled = (busy) => (busy ? " disabled" : "");

// The two links: the payload key, the input id, the label and the help text.
const LINKS = Object.freeze([
  {
    key: "certificateUploadUrl",
    id: "settings-certificate-link",
    label: "Certificate and photo ID upload link",
    help: 'Volunteers open this from "Finish your setup". Use a folder only site coordinators can see.',
  },
  {
    key: "clientDocumentsUrl",
    id: "settings-documents-link",
    label: "Client documents upload link",
    help: "Clients open this to send documents. Use a OneDrive file-request (upload-only) link so clients cannot see one another's files.",
  },
]);

const notice = (ui, place) =>
  ui?.notice?.place === place && ui.notice.text
    ? `<p class="notice error settings-notice" role="alert">${esc(ui.notice.text)}</p>`
    : "";

// One setting: its label at the left, the value or the control at the right.
const settingsRow = (label, value) => `<div class="settings-row">${label}<div>${value}</div></div>`;

function linkField(link, value, error, busy) {
  const described = [`${link.id}-note`, error ? `${link.id}-error` : ""].filter(Boolean).join(" ");
  return settingsRow(
    `<label for="${link.id}">${esc(link.label)}</label>`,
    `<input type="text" inputmode="url" id="${link.id}" name="${link.key}" maxlength="500" autocomplete="off" spellcheck="false" placeholder="https://…" value="${esc(
      value ?? "",
    )}"${error ? ' aria-invalid="true"' : ""} aria-describedby="${described}"${disabled(busy)}><small id="${link.id}-note">${esc(link.help)}</small>${
      error ? `<p class="field-error" id="${link.id}-error">${esc(error)}</p>` : ""
    }`,
  );
}

const linkValue = (link, value) =>
  settingsRow(`<span>${esc(link.label)}</span>`, `<p>${value ? esc(value) : "Not set"}</p><small>${esc(link.help)}</small>`);

function sidnRow(view, canEdit, busy) {
  const number = view.siteNumber ?? {};
  const status = number.set ? `Set · updated ${longDay(number.updatedAt)}` : "Not set";
  const change = canEdit ? button("Change…", "open-change-sidn", "secondary", `aria-describedby="sidn-title"${disabled(busy)}`) : "";
  return `<div class="settings-sidn">${settingsRow(
    '<span id="sidn-title">Site ID number (SIDN)</span>',
    `<div class="settings-sidn-value"><span id="sidn-status">${esc(status)}</span>${change}</div><small>Volunteers type it at their first sign-in.</small>`,
  )}</div>`;
}

function seasonCard(view, canEdit, ui) {
  const busy = ui?.busy === true;
  const errors = ui?.fieldErrors ?? {};
  const links = canEdit
    ? `<form id="season-settings-form" class="staff-form" novalidate>${LINKS.map((link) =>
        linkField(link, view[link.key], errors[link.key], busy),
      ).join("")}<button type="submit" class="btn primary"${disabled(busy)}>Save</button></form>`
    : LINKS.map((link) => linkValue(link, view[link.key])).join("");
  return `<section class="panel settings-card" aria-labelledby="season-card-title"><div class="card-head"><h2 id="season-card-title">${esc(
    seasonLabel(view.season),
  )}</h2><span class="badge neutral">Current</span></div>${notice(ui, "links")}${links}${sidnRow(view, canEdit, busy)}</section>`;
}

// ---- Site hours (change add-volunteer-schedule) ---------------------------
//
// One week of site hours, Monday to Sunday, each day closed or open from a
// whole hour to a later one (America/New_York). A site coordinator gets a row
// per day, the hour selects and the card's own Save; any other workspace admin
// the same hours as text. `view.schedule` is `{siteHours: {"1".."7": {open,
// close}}, targets: {preparersNeeded, reviewersNeeded, onSiteNeeded}, revision}`.
//
// The targets are stored coverage numbers that no page uses. This one never
// shows them, but a save sends the settings whole, so the form carries them as hidden
// inputs. Those have no id on purpose: app.mjs puts typed text back by id after
// a redraw, and these must always be the numbers the form was drawn from. The
// form also carries the revision they were read at (data-revision), and its
// save goes at that one, or at the one its edit began at. So a colleague's
// change to them is a CONFLICT, also while a redraw is still held.

const TARGET_KEYS = Object.freeze(["preparersNeeded", "reviewersNeeded", "onSiteNeeded"]);
// The hours a closed day offers when it is opened.
const DEFAULT_DAY = Object.freeze({ open: 10, close: 16 });

const dayHours = (siteHours, day) => {
  const hours = siteHours?.[day] ?? siteHours?.[String(day)];
  return hours && Number.isInteger(hours.open) && Number.isInteger(hours.close) ? hours : null;
};

const hourChoices = (from, to, value) =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i)
    .map((hour) => `<option value="${hour}"${hour === value ? " selected" : ""}>${esc(hourLabel(hour))}</option>`)
    .join("");

function dayRow(day, hours, error, busy) {
  const name = WEEKDAYS[day - 1];
  const shown = hours ?? DEFAULT_DAY;
  const base = `site-day-${day}`;
  const invalid = error ? ` aria-invalid="true" aria-describedby="${base}-error"` : "";
  const picker = (part, says, choices) =>
    `<select id="${base}-${part}" name="${part}-${day}" aria-label="${esc(name)} ${says}"${invalid}${disabled(busy)}>${choices}</select>`;
  return `<div class="site-day"><label for="${base}-open"><input type="checkbox" id="${base}-open" name="open-${day}" data-site-day="${day}"${
    hours ? " checked" : ""
  }${disabled(busy)}><span>${esc(name)}<span class="sr-only"> open</span></span></label><span class="site-day-hours" id="${base}-hours"${
    hours ? "" : " hidden"
  }>${picker("from", "opens", hourChoices(0, 23, shown.open))} to ${picker("to", "closes", hourChoices(1, 24, shown.close))}</span><span class="site-day-closed" id="${base}-closed"${
    hours ? " hidden" : ""
  }>Closed</span>${error ? `<p class="field-error" id="${base}-error">${esc(error)}</p>` : ""}</div>`;
}

const dayLine = (day, hours) =>
  `<li>${esc(`${WEEKDAYS[day - 1]} · ${hours ? `${hourLabel(hours.open)} – ${hourLabel(hours.close)}` : "Closed"}`)}</li>`;

const DAYS = Object.freeze([1, 2, 3, 4, 5, 6, 7]);

function siteHoursCard(view, canEdit, ui) {
  const schedule = view.schedule;
  if (!schedule || typeof schedule !== "object") return "";
  const busy = ui?.busy === true;
  const errors = ui?.fieldErrors ?? {};
  // Nobody can correct a refused number here, so it is said above Save.
  const refused = TARGET_KEYS.map((key) => errors[key]).find(Boolean);
  const body = canEdit
    ? `<form id="site-hours-form" class="staff-form" data-revision="${esc(schedule.revision ?? 0)}" novalidate>${DAYS.map((day) =>
        dayRow(day, dayHours(schedule.siteHours, day), errors[`siteHours.${day}`], busy),
      ).join("")}${TARGET_KEYS.map((key) => `<input type="hidden" name="${key}" value="${esc(schedule.targets?.[key] ?? "")}">`).join("")}${
        refused ? `<p class="notice error settings-notice" role="alert">${esc(refused)}</p>` : ""
      }<button type="submit" class="btn primary"${disabled(busy)}>Save</button></form>`
    : `<ul class="site-hours-list">${DAYS.map((day) => dayLine(day, dayHours(schedule.siteHours, day))).join("")}</ul>`;
  return `<section class="panel settings-card" aria-labelledby="site-hours-title"><div class="card-head"><h2 id="site-hours-title">Site hours</h2><span class="muted small">Every week · New York time</span></div>${notice(
    ui,
    "site-hours",
  )}${body}</section>`;
}

/**
 * The site hours form read whole, for `vitally_save_schedule_settings`:
 * every open day's hours (a closed day is left out of `siteHours`) and all
 * three targets, as hidden inputs. An empty one goes as null, for the database
 * to name.
 */
export function scheduleSettingsFromForm(formData) {
  const siteHours = {};
  for (const day of DAYS) {
    if (formData.get(`open-${day}`) == null) continue;
    siteHours[day] = { open: Number(formData.get(`from-${day}`)), close: Number(formData.get(`to-${day}`)) };
  }
  const target = (key) => {
    const text = String(formData.get(key) ?? "").trim();
    return text === "" ? null : Number(text);
  };
  return {
    siteHours,
    targets: Object.fromEntries(TARGET_KEYS.map((key) => [key, target(key)])),
  };
}

// ---- Start next season (change add-start-next-season, design D8) --------

// The confirm opens only for the next season's year, typed (spaces aside).
export const startSeasonReady = (season, typed) =>
  Number.isInteger(Number(season)) && season != null && String(typed ?? "").trim() === String(Number(season) + 1);

// A SEASON_NOT_FINISHED refusal's counts, one line for each above zero, in
// the order the database counts them; singular for one.
const REFUSAL_LINES = Object.freeze([
  ["openCases", "open case", "open cases"],
  ["openFollowups", "open follow-up", "open follow-ups"],
  ["claimedHelp", "claimed help request", "claimed help requests"],
  ["unclaimedHelpOnCases", "unclaimed help request on cases", "unclaimed help requests on cases"],
]);
export function seasonRefusalLines(counts) {
  if (!counts || typeof counts !== "object") return [];
  return REFUSAL_LINES.flatMap(([key, one, many]) => {
    const n = Number(counts[key]);
    return Number.isInteger(n) && n > 0 ? [`${n} ${n === 1 ? one : many}`] : [];
  });
}

// "Nov 27, 3:05 pm": the export's moment in New York, whatever the machine's
// time zone.
const EXPORT_MOMENT = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

/** The page's line for the latest export of the season: `{name, exportedAt}` or none. */
export function lastExportLine(lastExport) {
  const at = lastExport?.exportedAt ? new Date(lastExport.exportedAt) : null;
  if (!lastExport?.name || !at || Number.isNaN(at.getTime())) return "No export yet this season.";
  const part = Object.fromEntries(EXPORT_MOMENT.formatToParts(at).map((p) => [p.type, p.value]));
  const moment = `${part.month} ${part.day}, ${part.hour}:${part.minute} ${String(part.dayPeriod).toLowerCase()}`;
  return `Last export: ${lastExport.name} · ${moment}`;
}

// The season's actions: one row of buttons after the cards, only a site
// coordinator's, with the Last export line under it for every workspace admin.
// An uncleared site coordinator reads why there is no export (it refuses
// NOT_CLEARED, review of #306). A notice about them is said above the row.
export const EXPORT_NOT_CLEARED = "Finish your setup for this season to export.";
function seasonActions(view, canEdit, ui, cleared) {
  const off = disabled(ui?.busy === true);
  const exportSeason = cleared
    ? button("Export this season…", "open-export-season", "secondary", `aria-describedby="season-export-last"${off}`)
    : `<p class="season-export-setup" id="season-export-setup">${esc(EXPORT_NOT_CLEARED)}</p>`;
  const row = canEdit
    ? `<div class="season-action-row" role="group" aria-label="Season actions">${exportSeason}${button(
        "Start next season…",
        "open-start-season",
        "secondary",
        off.trim(),
      )}${button("Pause service", "pause-service", "secondary", off.trim())}</div>`
    : "";
  return `<div class="season-actions">${notice(ui, "next-season")}${row}<p class="season-export-last" id="season-export-last">${esc(
    lastExportLine(view.lastExport),
  )}</p></div>`;
}

/**
 * The Export the season dialog's body. `season` is the season the page read;
 * `busy` is true while the export runs (the confirm reads Preparing…).
 */
export function exportSeasonDialogBody({ season, busy = false } = {}) {
  return `<div id="export-season-body" class="staff-form"><p>Export the ${esc(
    season,
  )} season as one ZIP of CSV files.</p><p class="field-note">Included: cases and intake answers, household members, status history, messages between clients and staff, follow-ups, the call log, and help requests.</p><p class="field-note">Not included: the roster and certificates (use Roster → Export CSV), and the 13614-C PDFs (rebuilt from the answers).</p><p class="notice" role="note">${esc(
    FREE_TEXT_WARNING,
  )}</p><div class="drawer-actions"><button type="button" class="btn primary" id="export-season-submit" data-action="export-season"${
    busy ? " disabled" : ""
  }>${busy ? "Preparing…" : "Download ZIP"}</button>${button("Cancel", "close-dialog", "text", disabled(busy).trim())}</div></div>`;
}

/** The Pause service dialog's body: asked once, with nothing to type. */
export function pauseServiceDialogBody({ busy = false } = {}) {
  return confirmBody({
    lead: esc("Everyone signed in to this workspace will see a paused screen at once, and clients will see that ViTally is temporarily unavailable."),
    note: { icon: "help", html: esc("Anything not yet saved is lost. Only a site coordinator can turn ViTally back on.") },
    confirm: button("Pause service", "confirm-pause-service", "primary full", busy ? 'disabled aria-busy="true"' : ""),
    keep: "Keep it running",
  });
}

/**
 * The Start next season dialog's body. `season` is the season the page read;
 * `typed` what the year field holds; `refusal` a SEASON_NOT_FINISHED
 * refusal's counts. The confirm stays disabled until the year is typed.
 */
export function startSeasonDialogBody({ season, typed = "", refusal = null, busy = false } = {}) {
  const next = Number(season) + 1;
  const lines = seasonRefusalLines(refusal);
  const refused = lines.length
    ? `<div class="notice error" role="alert" id="start-season-refusal"><p>Finish these first:</p><ul>${lines
        .map((line) => `<li>${esc(line)}</li>`)
        .join("")}</ul></div>`
    : "";
  const ready = startSeasonReady(season, typed) && !busy;
  return `${refused}<form id="start-season-form" class="staff-form" novalidate><ul class="start-season-effects"><li>Site coordinators keep their sign-in.</li><li>Every other staff account loses its sign-in.</li><li>The ${esc(
    next,
  )} roster starts with only you.</li></ul><p class="field-note">${esc(
    "Export this season's roster and cases first if you need them.",
  )}</p><label class="field" for="start-season-year"><span>Type ${esc(next)} to confirm</span><input type="text" id="start-season-year" name="year" inputmode="numeric" maxlength="4" autocomplete="off" spellcheck="false" value="${esc(
    typed,
  )}"${disabled(busy)}></label><div class="drawer-actions"><button type="submit" class="btn primary" id="start-season-submit"${
    ready ? "" : " disabled"
  }>Start the ${esc(next)} season</button>${button("Cancel", "close-dialog", "text")}</div></form>`;
}

function coordinatorRow(person, { canEdit, selfId, busy }) {
  const details = [
    person.email ?? "",
    person.since ? `since ${longDay(person.since)}` : "",
    person.onRoster === false ? "not on this season's roster" : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const you = selfId != null && person.volunteerId === selfId ? ' <span class="badge neutral">You</span>' : "";
  const remove = canEdit
    ? button(
        "Remove",
        "remove-site-coordinator",
        "text danger-text",
        `data-volunteer-id="${esc(person.volunteerId)}" aria-label="Remove ${esc(person.name)}"${disabled(busy)}`,
      )
    : "";
  return `<li><div class="sc-person"><strong>${esc(person.name)}</strong>${you}<small>${esc(details)}</small></div>${remove}</li>`;
}

const historyLine = (line) => {
  const text =
    line.changedByName == null
      ? `The roster command made ${line.personName} a site coordinator`
      : line.granted
        ? `${line.changedByName} made ${line.personName} a site coordinator`
        : `${line.changedByName} removed ${line.personName} as site coordinator`;
  return `<li><span class="muted">${esc(longDay(line.changedAt))}</span> ${esc(text)}</li>`;
};

function coordinatorsCard(view, { canEdit, selfId, ui }) {
  const busy = ui?.busy === true;
  const people = Array.isArray(view.siteCoordinators) ? view.siteCoordinators : [];
  const candidates = Array.isArray(view.candidates) ? view.candidates : [];
  const history = Array.isArray(view.history) ? view.history : [];
  const list = `<ul class="sc-list">${people.map((person) => coordinatorRow(person, { canEdit, selfId, busy })).join("")}</ul>`;
  const add = canEdit
    ? `<form id="sc-add-form" class="staff-form sc-add" novalidate><select id="sc-pick" name="volunteerId" aria-label="Make someone a site coordinator"${disabled(
        busy,
      )}><option value="">Make someone a site coordinator…</option>${candidates
        .map((person) => `<option value="${esc(person.volunteerId)}">${esc(person.name)}</option>`)
        .join("")}</select>${button("Add", "add-site-coordinator", "secondary", "disabled")}</form>`
    : "";
  const log = history.length
    ? `<details class="sc-log"><summary>History</summary><ul>${history.map(historyLine).join("")}</ul></details>`
    : "";
  return `<section class="panel settings-card" aria-labelledby="sc-title"><div class="card-head"><h2 id="sc-title">Site coordinators</h2><span class="muted small">Kept across seasons · at least one</span></div>${notice(
    ui,
    "coordinators",
  )}${list}${add}${log}</section>`;
}

/**
 * The page's body. `canEdit` is the read's own answer (a site coordinator);
 * `selfId` the signed-in person, for the "You" badge; `list` the read's state
 * before any answer landed; `ui` is `{notice: {place, text}, fieldErrors,
 * busy}`.
 */
export function renderSeasonSettings(view, { canEdit = false, cleared = true, selfId = null, list = "ready", ui = {} } = {}) {
  if (!view) {
    if (list === "failed") return unloadedLine("Season settings couldn't load.");
    return loadingLine("Loading Season settings…");
  }
  const readOnly = canEdit ? "" : `<p class="notice settings-readonly" role="note">${esc(READ_ONLY_NOTE)}</p>`;
  return `<div class="season-settings">${readOnly}${seasonCard(view, canEdit, ui)}${siteHoursCard(view, canEdit, ui)}${coordinatorsCard(view, { canEdit, selfId, ui })}${seasonActions(view, canEdit, ui, cleared)}</div>`;
}

/** The Change the SIDN dialog's body: one field, Save and Cancel. */
export function changeSidnDialogBody({ error = null, busy = false } = {}) {
  return `<form id="sidn-form" class="staff-form" novalidate><label class="field" for="sidn-input"><span>SIDN</span><input type="text" id="sidn-input" name="sidn" maxlength="20" autocomplete="off" spellcheck="false"${
    error ? ' aria-invalid="true" aria-describedby="sidn-error"' : ""
  }></label>${error ? `<p class="field-error" id="sidn-error" role="alert">${esc(error)}</p>` : ""}<div class="drawer-actions"><button type="submit" class="btn primary"${disabled(
    busy,
  )}>Save</button>${button("Cancel", "close-dialog", "text")}</div></form>`;
}
