// My profile (change add-my-profile, design D9): a cleared staff member's own
// details, the office's records read-only, and the Form 13615 they send again.
// Staff text, English only. Pure: `state.myProfile` is the
// `vitally_my_profile()` answer, and `state.myShifts` the `vitally_my_shifts()`
// one (change add-volunteer-schedule).
import { esc, button, icon, SENT_DAY, loadingLine, unloadedLine } from "./ui.mjs";
import { reviewLine } from "./clearance.mjs";
import { ROLES, CERTIFICATES, WORKS, LANGUAGES } from "./volunteer-roster.mjs";
import { accountLabel } from "./volunteer-views.mjs";
import { shiftLine } from "./volunteer-schedule.mjs";
import { pageHeader, checkInControl } from "./page-header.mjs";

const when = (condition, html) => (condition ? html : "");
const labelOf = (list, value) => list.find((entry) => entry.value === value)?.label ?? value;

const DAYS = Object.freeze([
  ["mon", "Monday"],
  ["tue", "Tuesday"],
  ["wed", "Wednesday"],
  ["thu", "Thursday"],
  ["fri", "Friday"],
  ["sat", "Saturday"],
  ["sun", "Sunday"],
]);

const frame = (state, body) =>
  `<main id="main" class="narrow" tabindex="-1">${pageHeader({ title: "My profile", checkIn: checkInControl(state) })}${body}</main>`;

// A label at the left and its value or control at the right. What the page only
// shows is a description list, which ties each value to its label.
const fact = (label, content) => `<div class="profile-row"><dt>${label}</dt><dd>${content}</dd></div>`;
const facts = (...rows) => `<dl class="profile-facts">${rows.join("")}</dl>`;

const field = (id, label, name, value, { type = "text", maxlength = 80, attrs = "" } = {}) =>
  `<div class="profile-row"${attrs}><label for="${id}">${label}</label><input id="${id}" name="${name}" type="${type}" value="${esc(
    value ?? "",
  )}" maxlength="${maxlength}" autocomplete="off"></div>`;

const choices = (legend, type, name, list, chosen) =>
  `<fieldset class="profile-row"><legend>${legend}</legend><div class="profile-options">${list
    .map((entry) => {
      const id = `my-profile-${name}-${entry.value}`;
      return `<label for="${id}"><input type="${type}" name="${name}" value="${esc(entry.value)}"${
        chosen.includes(entry.value) ? " checked" : ""
      } id="${id}"><span>${esc(entry.label)}</span></label>`;
    })
    .join("")}</div></fieldset>`;

function detailsSection(p, busy) {
  const languages = p.languages ?? [];
  const days = DAYS.map(([value, label]) => ({ value, label }));
  const rows = [
    field("my-profile-name", "Name", "name", p.name),
    facts(
      fact("Email", `<strong>${esc(p.email ?? "")}</strong><small>Your email is how you sign in.</small>`),
      fact("Account", `<strong>${esc(accountLabel({ account: { status: p.accountStatus } }))}</strong>`),
    ),
    field("my-profile-phone", "Phone (optional)", "phone", p.phone, { type: "tel", maxlength: 30 }),
    choices("Works", "radio", "works", WORKS, [p.works || "on_site"]),
    choices("Languages", "checkbox", "languages", LANGUAGES, languages),
    field("my-profile-other-language-input", "Other language", "otherLanguage", p.otherLanguage, {
      maxlength: 40,
      attrs: ` id="my-profile-other-language"${when(!languages.includes("other"), " hidden")}`,
    }),
    choices("Usual days", "checkbox", "usualDays", days, p.usualDays ?? []),
  ];
  return `<section class="panel my-profile-section" id="my-profile-details" aria-labelledby="my-profile-details-title"><h2 id="my-profile-details-title">Your details</h2><form id="my-profile-form" class="staff-form" novalidate>${rows.join(
    "",
  )}<button type="submit" id="my-profile-save" class="btn primary"${busy ? " disabled" : ""}>Save</button></form></section>`;
}

function seasonSection(p) {
  const list = (values, all, none) =>
    values?.length
      ? `<strong>${esc(values.map((value) => labelOf(all, value)).join(", "))}</strong>`
      : `<span class="muted">${none}</span>`;
  return `<section class="panel my-profile-section" id="my-profile-season" aria-labelledby="my-profile-season-title"><h2 id="my-profile-season-title">This season</h2><p class="muted">Managed by the office</p>${facts(
    fact("Roles", list(p.roles, ROLES, "No roles this season")),
    fact("Certificates", list(p.certificates, CERTIFICATES, "None confirmed")),
  )}</section>`;
}

// Your shifts this week (change add-volunteer-schedule, design D8): read on
// its own (`state.myShifts`, the `vitally_my_shifts()` answer), so a failed
// read is said here and the rest of the page still draws.
function shiftsSection(state) {
  const list = state?.lists?.myShifts ?? "loading";
  const shifts = state?.myShifts?.shifts ?? null;
  const body =
    list === "failed"
      ? unloadedLine("Your shifts couldn't load.")
      : !shifts
        ? loadingLine("Loading your shifts…")
        : shifts.length
          ? `<ul class="my-profile-shifts">${shifts.map((shift) => `<li>${esc(shiftLine(shift))}</li>`).join("")}</ul>`
          : `<p class="muted">No shifts this week.</p>`;
  return `<section class="panel my-profile-section" id="my-profile-shifts" aria-labelledby="my-profile-shifts-title"><h2 id="my-profile-shifts-title">Your shifts this week</h2>${body}</section>`;
}

function sendSection(p, busy) {
  const item = p.form13615 ?? null;
  const sentAt = item?.sentAt ?? null;
  const day = sentAt ? new Date(sentAt) : null;
  const upload = p.uploadUrl
    ? `<a id="my-profile-upload" class="profile-upload" href="${esc(p.uploadUrl)}" target="_blank" rel="noopener">Upload</a>`
    : "";
  const sent = sentAt
    ? `<span>Waiting for review${Number.isNaN(day.getTime()) ? "" : ` · sent ${esc(SENT_DAY.format(day))}`}</span>`
    : button(
        "I've uploaded it",
        "mark-upload-sent",
        "primary",
        `data-document="form13615" aria-describedby="my-profile-send-title my-profile-send-note"${busy ? " disabled" : ""}`,
      );
  const why = item ? reviewLine({ document: "form13615", sentAt, reviewReason: item.reviewReason }) : null;
  return `<section class="panel my-profile-section" id="my-profile-send" aria-labelledby="my-profile-send-title"><h2 id="my-profile-send-title">Passed a higher certification?</h2><p id="my-profile-send-note">Send your new Form 13615.</p>${
    why ? `<p class="setup-reason">${esc(why)}</p>` : ""
  }<div class="setup-upload">${upload} ${sent}</div></section>`;
}

export function myProfilePage(state) {
  const p = state?.myProfile ?? null;
  const list = state?.lists?.myProfile ?? "loading";
  // A failed read, or none yet: no Save form, which could only do nothing.
  if (!p || list === "failed") {
    if (list === "failed") return frame(state, unloadedLine("My profile couldn't load."));
    return frame(state, loadingLine("Loading My profile…"));
  }
  const busy = state?.busy === true;
  return frame(
    state,
    `<div class="profile-page"><div class="profile-layout">${detailsSection(p, busy)}<div class="profile-side">${seasonSection(p)}${shiftsSection(state)}${sendSection(p, busy)}</div></div></div>`,
  );
}
