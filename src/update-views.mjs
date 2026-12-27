// Posted updates (change add-posted-updates): the Notifications panel every
// staff member reads, and the workspace admin's Post an update screen with its
// live preview, its table, the who-has-read list and the confirmations.
// Staff screens stay English. Every value from the database or the form is
// escaped here (Review Focus 5); `button` and `confirmBody` take HTML.
import { esc, icon, button, confirmBody, loadingLine, unloadedLine, emptyLine } from "./ui.mjs";
import { linkify } from "./links.mjs";
import { nowInput } from "./contact-log.mjs";
import {
  KINDS,
  KIND_LABELS,
  KIND_TAGS,
  ROLES,
  ROLE_LABELS,
  audienceLabel,
  emptyUpdateForm,
  isPinned,
} from "./posted-updates.mjs";

const when = (condition, html) => (condition ? html : "");

// The toasts after a landed save or action (Global Constraints, Exact copy).
export const UPDATE_TOASTS = Object.freeze({
  posted: "Update posted.",
  draft: "Draft saved.",
  changed: "Changes saved.",
  unpublished: "Update unpublished.",
  deleted: "Draft deleted.",
  postedAgain: "Update published again.",
  removed: "Update deleted.",
});

// A save's toast: an edit of a posted or unpublished update says Changes
// saved; otherwise the receipt's status says what the save became. Null when
// nothing landed.
export function saveToast(receipt, editing) {
  if (!receipt) return null;
  if (editing?.status === "posted" || editing?.status === "unpublished") return UPDATE_TOASTS.changed;
  return receipt.status === "posted" ? UPDATE_TOASTS.posted : UPDATE_TOASTS.draft;
}

// A table action's toast follows the type that was asked for, and `from`, the
// row's status before it: an unpublished update is published again, and what
// was once posted is an update, not a draft.
const ACTION_TOASTS = Object.freeze({
  POST: UPDATE_TOASTS.posted,
  UNPUBLISH: UPDATE_TOASTS.unpublished,
  DELETE: UPDATE_TOASTS.deleted,
});
export function actionToast(type, receipt, from = null) {
  if (!receipt) return null;
  if (type === "POST" && from === "unpublished") return UPDATE_TOASTS.postedAgain;
  if (type === "DELETE" && (from === "posted" || from === "unpublished")) return UPDATE_TOASTS.removed;
  return ACTION_TOASTS[type] ?? null;
}

// "Dec 2": a calendar day in New York, whatever the machine's time zone.
const DAY = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" });
const shortDay = (value) => {
  if (!value) return "";
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? "" : DAY.format(at);
};
const today = () => nowInput().slice(0, 10);

// Which ids the item's controls name: database ids are uuids, but anything is
// escaped all the same.
const quoted = (title) => `“${esc(title)}”`;

const FOOTER = "Office admins relay IRS policy updates here. Replies are turned off.";
const footerLine = () => `<p class="feed-footer">${icon("lock")}<span>${esc(FOOTER)}</span></p>`;

// Unread, or asked to confirm and not confirmed: what the badge counts.
const needsAttention = (item) => item.readAt == null || (item.askConfirm === true && !item.confirmedAt);

/**
 * One update as volunteers see it. In the preview the confirm button is a
 * picture of one, and there is no read state; the links work. `fresh`:
 * unread when the panel opened (or arrived while it is open), so it stays
 * highlighted until the panel closes, though it was marked read at once.
 */
export function renderFeedItem(item = {}, { preview = false, fresh = false } = {}) {
  const id = String(item.id ?? "");
  const kind = KINDS.includes(item.kind) ? item.kind : "office_notice";
  const highlight = !preview && (fresh || needsAttention(item));
  const posted = preview ? "Just now" : shortDay(item.postedAt);
  const meta = `<div class="feed-meta"><span class="feed-poster">${esc(item.postedByName ?? "")}</span><span class="feed-kind kind-${kind}">${esc(
    KIND_LABELS[kind],
  )}</span>${when(item.pinned, `<span class="feed-flag feed-pinned">${icon("pin")}<span>Pinned</span></span>`)}${when(
    item.edited,
    `<span class="feed-flag feed-edited">Edited</span>`,
  )}<span class="feed-date">${esc(posted)}</span></div>`;
  const title = String(item.title ?? "");
  const message = String(item.message ?? "");
  const heading = preview && !title.trim()
    ? `<h3 class="feed-title muted">The title appears here.</h3>`
    : `<h3 class="feed-title">${esc(title)}</h3>`;
  const body = preview && !message.trim()
    ? `<p class="feed-message muted">The message appears here.</p>`
    : `<p class="feed-message">${linkify(message, { id: `feed-message-${id}` })}</p>`;
  // Only an https link is ever drawn: the database allows nothing else, and
  // the preview draws what is typed before any check.
  const link = /^https:\/\//i.test(String(item.irsLink ?? ""))
    ? `<a class="feed-link" href="${esc(item.irsLink)}" target="_blank" rel="noopener">${icon("arrow")}<span>Read the IRS source</span></a>`
    : "";
  let confirm = "";
  if (item.askConfirm === true) {
    if (preview) confirm = `<span class="btn secondary feed-confirm" aria-hidden="true">${esc("I've read this")}</span>`;
    else if (item.confirmedAt)
      confirm = `<p class="feed-confirmed" id="feed-confirmed-${esc(id)}" tabindex="-1">${icon("check")}<span>Confirmed ${esc(
        shortDay(item.confirmedAt),
      )}</span></p>`;
    else
      confirm = button(
        esc("I've read this"),
        "confirm-update",
        "secondary feed-confirm",
        `data-id="${esc(id)}" aria-label="${esc(`I've read “${title}”`)}"`,
      );
  }
  // The link and the button side by side, wrapping on a narrow screen.
  const actions = link || confirm ? `<div class="feed-actions">${link}${confirm}</div>` : "";
  return `<article class="feed-item${highlight ? " is-unread" : ""}" data-update-id="${esc(id)}">${meta}${heading}${body}${actions}</article>`;
}

/**
 * The Notifications panel's body: the feed as held, newest pinned first (the
 * order the database gives), and the footer. A failed refresh keeps the items.
 */
export function renderNotificationsPanel(state = {}) {
  const items = Array.isArray(state.updates) ? state.updates : [];
  const list = state.lists?.updates ?? "ready";
  const failed = list === "failed"
    ? `<p class="feed-stale">${icon("help")}<span>${esc("Couldn't refresh notifications.")}</span></p>`
    : "";
  let body;
  const fresh = new Set(Array.isArray(state.notificationsFresh) ? state.notificationsFresh : []);
  if (items.length)
    body = `<div class="feed-list">${items.map((item) => renderFeedItem(item, { fresh: fresh.has(item.id) })).join("")}</div>`;
  else if (list === "loading") body = loadingLine("Loading notifications…");
  else if (list === "failed") body = "";
  else body = `<p class="feed-empty">No updates yet.</p>`;
  return `${failed}${body}${footerLine()}`;
}

// ---------------------------------------------------------------------------
// Post an update: the form
// ---------------------------------------------------------------------------

/**
 * The form's values as the controller holds them (`emptyUpdateForm()`'s
 * shape, plus `askAgain` while editing). `values` is a FormData or anything
 * with `get` and `getAll`. The link of an office notice is hidden, not sent.
 */
export function updateFormFromValues(values, { editing = false } = {}) {
  const text = (key) => String(values.get(key) ?? "");
  const kind = text("kind");
  const form = {
    kind,
    title: text("title"),
    message: text("message"),
    irsLink: kind === "irs_policy" ? text("irsLink") : "",
    audience: text("audience") === "roles" ? "roles" : "everyone",
    roles: values.getAll("roles").map(String),
    keepTopUntil: text("keepTopUntil"),
    askConfirm: values.get("askConfirm") != null,
  };
  if (editing) form.askAgain = values.get("askAgain") != null;
  return form;
}

const fieldError = (errors, field) =>
  errors?.[field] ? `<p class="field-error" id="update-${field}-error">${esc(errors[field])}</p>` : "";
const invalid = (errors, field, describedBy = "") => {
  const ids = [describedBy, errors?.[field] ? `update-${field}-error` : ""].filter(Boolean).join(" ");
  return `${errors?.[field] ? ' aria-invalid="true"' : ""}${ids ? ` aria-describedby="${ids}"` : ""}`;
};

const KIND_HINTS = Object.freeze({
  irs_policy: "Rules and guidance from the IRS, summarized by the office",
  office_notice: "Hours, closures, supplies, shift changes",
});

// One radio button or checkbox with its words, and a hint under them.
const choice = ({ id, type, name, value = "", on, text, hint = "" }) =>
  `<label class="update-option" for="${id}"><input type="${type}" id="${id}" name="${name}"${value ? ` value="${value}"` : ""}${
    on ? " checked" : ""
  }><span>${esc(text)}${when(hint, `<small>${esc(hint)}</small>`)}</span></label>`;

function kindChoices(form, errors) {
  const choices = KINDS.map((kind) =>
    choice({ id: `update-kind-${kind}`, type: "radio", name: "kind", value: kind, on: form.kind === kind, text: KIND_LABELS[kind], hint: KIND_HINTS[kind] }),
  ).join("");
  const described = errors?.kind ? ' aria-describedby="update-kind-error"' : "";
  return `<fieldset class="update-group"${described}><legend>Type</legend><div class="update-options">${choices}</div>${fieldError(
    errors,
    "kind",
  )}</fieldset>`;
}

function audienceChoices(form, errors) {
  const radios = [
    ["everyone", "All volunteers"],
    ["roles", "Chosen roles"],
  ]
    .map(([value, text]) =>
      choice({ id: `update-audience-${value}`, type: "radio", name: "audience", value, on: form.audience === value, text }),
    )
    .join("");
  const chosen = Array.isArray(form.roles) ? form.roles : [];
  const roles = ROLES.map((role) =>
    choice({ id: `update-role-${role}`, type: "checkbox", name: "roles", value: role, on: chosen.includes(role), text: ROLE_LABELS[role] }),
  ).join("");
  return `<fieldset class="update-group"><legend>Who sees it</legend><div class="update-options">${radios}</div><div class="update-options" id="update-roles"${
    form.audience === "roles" ? "" : " hidden"
  }>${roles}</div>${fieldError(errors, "roles")}</fieldset>`;
}

const checkRow = (id, name, on, text, hint) =>
  `<div class="update-options">${choice({ id, type: "checkbox", name, on, text, hint })}</div>`;

export const UNPUBLISHED_EDIT_NOTE =
  "This update is unpublished. Saving changes keeps it unpublished: volunteers don't see it, and it doesn't come back to their feed. To send it out, use Publish again in the table.";

export const UPDATE_CONFLICT_HEADING = "Another admin changed this update.";
export const UPDATE_CONFLICT_NOTE =
  "Your text is still in the form. Saving again replaces their version with yours; Cancel keeps theirs.";
// Added when it was unpublished when the edit began and is posted now.
export const UPDATE_CONFLICT_POSTED = "It is posted now, so saving shows your changes to volunteers.";

function updateForm(state) {
  const form = { ...emptyUpdateForm(), ...(state.updateForm ?? {}) };
  const errors = state.updateFormError ?? null;
  const editing = state.updateEditing ?? null;
  const editingPosted = editing?.status === "posted";
  // An unpublished update is edited in place (a mistake fixed after
  // Unpublish): it stays unpublished, so nobody is asked to read it again.
  const editingUnpublished = editing?.status === "unpublished";
  const busy = state.busy ? " disabled" : "";
  const keep = String(form.keepTopUntil ?? "");
  // Never before today, but an update kept since an earlier day still saves.
  const min = keep && keep < today() ? keep : today();
  const formError = errors?.form
    ? `<p class="notice error" role="alert" id="update-form-error">${icon("help")}<span>${esc(errors.form)}</span></p>`
    : "";
  const unpublishedNote = editingUnpublished
    ? `<p class="notice amber" role="note" id="update-unpublished-note">${icon("help")}<span>${esc(UNPUBLISHED_EDIT_NOTE)}</span></p>`
    : "";
  // Another admin saved first: their title and message as they are now, so
  // this admin can decide whether to replace them.
  const conflict = editing?.conflict ?? null;
  const conflictNote = conflict
    ? `<div class="notice amber update-conflict" role="alert" id="update-conflict-note">${icon("help")}<div><p><strong>${esc(
        UPDATE_CONFLICT_HEADING,
      )}</strong> ${esc(UPDATE_CONFLICT_NOTE)}${when(conflict.nowPosted, ` ${esc(UPDATE_CONFLICT_POSTED)}`)}</p><p class="update-conflict-title"><span>Their title:</span> ${esc(
        conflict.title,
      )}</p><p class="update-conflict-message"><span>Their message:</span> ${esc(conflict.message)}</p></div></div>`
    : "";
  const fields = `${kindChoices(form, errors)}<div><label class="field" for="update-title"><span>Title</span><input type="text" id="update-title" name="title" maxlength="120" autocomplete="off" value="${esc(
    form.title,
  )}"${invalid(errors, "title")}></label>${fieldError(errors, "title")}</div><div><label class="field" for="update-message"><span>Message</span><textarea id="update-message" name="message" rows="4" maxlength="2000"${invalid(
    errors,
    "message",
    "update-message-note",
  )}>${esc(form.message)}</textarea></label><p class="field-note" id="update-message-note">Plain language works best. Volunteers read this in the Notifications panel and cannot reply. Web addresses that start with https:// become links.</p>${fieldError(
    errors,
    "message",
  )}</div><div id="update-link-field"${form.kind === "irs_policy" ? "" : " hidden"}><label class="field" for="update-irs-link"><span>Link to the IRS source (optional)</span><input type="url" id="update-irs-link" name="irsLink" maxlength="500" autocomplete="off" placeholder="https://www.irs.gov/…" value="${esc(
    form.irsLink,
  )}"${invalid(errors, "irsLink")}></label>${fieldError(errors, "irsLink")}</div><div class="update-pair">${audienceChoices(
    form,
    errors,
  )}<div><label class="field" for="update-keep"><span>Keep at the top until</span><input type="date" id="update-keep" name="keepTopUntil" value="${esc(
    keep,
  )}" min="${esc(min)}"${invalid(errors, "keepTopUntil")}></label>${fieldError(errors, "keepTopUntil")}</div></div>${checkRow(
    "update-ask-confirm",
    "askConfirm",
    form.askConfirm === true,
    "Ask volunteers to confirm they have read it",
    `Adds an "I've read this" button, and you can see who has confirmed.`,
  )}${when(
    editingPosted,
    checkRow(
      "update-ask-again",
      "askAgain",
      form.askAgain === true,
      "Ask everyone to read it again",
      "Clears every read and confirmation, so everyone sees it as new.",
    ),
  )}`;
  // Enter in a field presses the form's first submit button. That is a Save
  // draft out of sight, so Enter never posts to every volunteer. It is clipped,
  // not `hidden`: some versions of Safari pass over a submit button that isn't
  // rendered and press the next one, which posts.
  const submits = editingPosted || editingUnpublished
    ? `<button type="submit" class="btn primary" name="intent" value="post" id="update-post"${busy}>Save changes</button>`
    : `<button type="submit" class="sr-only" name="intent" value="draft" tabindex="-1" aria-hidden="true"${busy}></button><button type="submit" class="btn primary" name="intent" value="post" id="update-post"${busy}>${icon(
        "megaphone",
      )} Post update</button><button type="submit" class="btn text" name="intent" value="draft" id="update-draft"${busy}>Save draft</button>`;
  const actions = `<div class="update-actions">${submits}${when(editing, button("Cancel", "cancel-update-edit", "text"))}</div>`;
  return `<section class="panel update-form-panel" aria-labelledby="update-form-title"><h2 id="update-form-title">${
    editing ? "Edit update" : "New update"
  }</h2><form id="update-form" class="update-form" novalidate>${formError}${conflictNote}${unpublishedNote}${fields}${actions}</form></section>`;
}

/**
 * The preview's contents, drawn from the form as typed. app.mjs redraws only
 * this container while somebody types (`#update-preview`).
 */
export function renderUpdatePreview(form = {}, { posterName = "" } = {}) {
  const f = { ...emptyUpdateForm(), ...form };
  const item = {
    id: "preview",
    kind: f.kind,
    title: f.title,
    message: f.message,
    irsLink: f.kind === "irs_policy" && String(f.irsLink ?? "").trim() ? String(f.irsLink).trim() : null,
    postedByName: posterName,
    edited: false,
    pinned: isPinned(f.keepTopUntil, today()),
    askConfirm: f.askConfirm === true,
    readAt: null,
    confirmedAt: null,
  };
  const shownTo = `Shown to: ${audienceLabel(f)}${f.askConfirm === true ? " · asks them to confirm" : ""}`;
  return `<div class="feed-sample"><p class="feed-sample-head">Notifications</p>${renderFeedItem(item, { preview: true })}${footerLine()}</div><p class="update-shown-to">${esc(
    shownTo,
  )}</p>`;
}

const posterOf = (state) => {
  const own = (state.people ?? []).find((person) => person?.id === state.principal?.personId);
  return own?.name ?? state.principal?.personName ?? "";
};

function previewPanel(state) {
  return `<section class="panel update-preview-panel" aria-labelledby="update-preview-title"><h2 id="update-preview-title">Preview <small>as volunteers see it</small></h2><div class="update-preview" id="update-preview" aria-live="off">${renderUpdatePreview(
    state.updateForm ?? emptyUpdateForm(),
    { posterName: posterOf(state) },
  )}</div></section>`;
}

// ---------------------------------------------------------------------------
// Post an update: the table
// ---------------------------------------------------------------------------

function countCell(update, count, word) {
  const size = Math.max(0, Number(update.audienceSize) || 0);
  const value = Math.min(Math.max(0, Number(count) || 0), size);
  return button(
    `${value}/${size} <meter min="0" max="${size}" value="${value}"></meter>`,
    "open-update-people",
    "update-count",
    `data-id="${esc(update.id)}" aria-label="${value} of ${size} ${word}"`,
  );
}

function postedCell(update) {
  if (update.status === "draft") return `<span class="update-status draft">Draft</span>`;
  const day = esc(shortDay(update.postedAt));
  if (update.status === "unpublished") return `${day} <span class="update-status unpublished">Unpublished</span>`;
  return day;
}

function rowActions(update) {
  // The revision on screen goes with Post, which opens no confirmation.
  const shown = (action) => (action === "post-draft" ? ` data-revision="${esc(update.revision)}"` : "");
  const named = (verb, action) => `data-id="${esc(update.id)}"${shown(action)} aria-label="${esc(verb)} “${esc(update.title)}”"`;
  // Edit and Delete around the one action the status decides.
  const own = {
    posted: ["Unpublish", "open-unpublish-update"],
    draft: ["Post", "post-draft"],
    unpublished: ["Publish again", "open-publish-update"],
  };
  if (!Object.hasOwn(own, update.status)) return "";
  return [["Edit", "edit-update"], own[update.status], ["Delete", "open-delete-update"]]
    .map(([verb, action]) => button(verb, action, "text", named(verb, action)))
    .join("");
}

function updateRow(update) {
  const draft = update.status === "draft";
  const kind = KINDS.includes(update.kind) ? update.kind : "office_notice";
  const read = draft ? `<span class="muted">—</span>` : countCell(update, update.readCount, "read");
  const confirmed = update.askConfirm !== true
    ? `<span class="muted">Not asked</span>`
    : draft
      ? `<span class="muted">—</span>`
      : countCell(update, update.confirmedCount, "confirmed");
  return `<tr class="update-row" data-update-id="${esc(update.id)}"><th scope="row"><span class="update-row-title">${esc(
    update.title,
  )}</span></th><td class="update-type" data-label="Type"><span class="update-tag kind-${kind}">${esc(KIND_TAGS[kind])}</span></td><td class="update-posted" data-label="Posted">${postedCell(update)}</td><td class="update-audience-cell" data-label="Audience">${esc(
    audienceLabel(update),
  )}</td><td data-label="Read">${read}</td><td data-label="Confirmed">${confirmed}</td><td class="update-actions-cell"><div class="update-row-actions">${rowActions(update)}</div></td></tr>`;
}

function postedTable(state) {
  const list = state.lists?.postedUpdates ?? "ready";
  const rows = Array.isArray(state.postedUpdates) ? state.postedUpdates : [];
  const open = `<section class="panel posted-updates" aria-labelledby="posted-updates-title"><h2 id="posted-updates-title" tabindex="-1">Posted updates</h2>`;
  let body;
  if (!rows.length && list === "loading") body = loadingLine("Loading updates…");
  else if (!rows.length && list === "failed") body = unloadedLine("The updates couldn't load.");
  else if (!rows.length) body = emptyLine(esc("No updates yet. Posted updates and drafts appear here."));
  else
    body = `<div class="board-table-wrap"><table class="board-table updates-table"><thead><tr><th scope="col">Update</th><th scope="col">Type</th><th scope="col">Posted</th><th scope="col">Audience</th><th scope="col">Read</th><th scope="col">Confirmed</th><th scope="col">Actions</th></tr></thead><tbody>${rows
      .map(updateRow)
      .join("")}</tbody></table></div>`;
  return `${open}${body}<p class="board-foot">Read means the person opened their Notifications panel while the update was in it. For updates that matter, use “Ask volunteers to confirm they have read it” and check Confirmed.</p></section>`;
}

/** The Post an update screen's body: the form beside its preview, then the table. */
export function renderPostUpdatePage(state = {}) {
  return `<div class="update-page"><div class="update-layout">${updateForm(state)}${previewPanel(state)}</div>${postedTable(state)}</div>`;
}

// ---------------------------------------------------------------------------
// The who-has-read list and the confirmations
// ---------------------------------------------------------------------------

export const UPDATE_GONE = "This update is no longer in the table.";
export const UPDATE_CHANGED = "This update changed while this was open. Close this and check the table.";
export const UPDATE_BEING_EDITED =
  "You're editing this update. Save your changes or press Cancel in the form, then publish it again.";
// A dialog that offers nothing but Close.
const closeOnlyBody = (text) => `<p>${esc(text)}</p>${button("Close", "close-dialog", "secondary")}`;
export const updateGoneBody = () => closeOnlyBody(UPDATE_GONE);
export const updateChangedBody = () => closeOnlyBody(UPDATE_CHANGED);

/** Every audience member with their read and confirmed dates, or Not yet. */
export function renderUpdatePeople(update = {}) {
  const people = Array.isArray(update.people) ? update.people : [];
  const asked = update.askConfirm === true;
  if (!people.length) return `<p class="muted">Nobody is in this update's audience yet.</p>`;
  const rows = people
    .map(
      (person) =>
        `<tr><th scope="row">${esc(person.name)}</th><td>${esc(person.readAt ? shortDay(person.readAt) : "Not yet")}</td><td>${esc(
          !asked ? "Not asked" : person.confirmedAt ? shortDay(person.confirmedAt) : "Not yet",
        )}</td></tr>`,
    )
    .join("");
  return `<div class="board-table-wrap"><table class="board-table update-people"><thead><tr><th scope="col">Name</th><th scope="col">Read</th><th scope="col">Confirmed</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// Unpublish hides an update from now on; it can't take back what was read.
export const UNPUBLISH_NOTE =
  "Volunteers will no longer see it. It stays in your table with its counts. Some may already have read it: to fix a mistake, such as a client's name, use Edit, before or after you unpublish.";

export function unpublishConfirm(update = {}, { busy = false } = {}) {
  return confirmBody({
    lead: `Unpublish ${quoted(update.title)}?`,
    note: { icon: "help", html: esc(UNPUBLISH_NOTE) },
    confirm: button("Unpublish", "confirm-unpublish-update", "primary full", `data-id="${esc(update.id)}"${busy ? " disabled" : ""}`),
    keep: "Keep it",
  });
}

export function deleteDraftConfirm(update = {}, { busy = false } = {}) {
  return confirmBody({
    lead: `Delete the draft ${quoted(update.title)}?`,
    note: { icon: "help", html: esc("Nobody has seen it. This can't be undone.") },
    confirm: button("Delete draft", "confirm-delete-update", "primary full", `data-id="${esc(update.id)}"${busy ? " disabled" : ""}`),
    keep: "Keep it",
  });
}

const PUBLISH_AGAIN_NOTE_END =
  "as a new update, with today's date and your name. Its reads and confirmations are cleared, which can't be undone.";

/**
 * Publish an unpublished update again: who gets it, what is cleared, and a pin
 * that has run out. `editing`: this admin has it open in the form, whose text
 * would be lost, so it only says so.
 */
export function publishAgainConfirm(update = {}, { busy = false, editing = false } = {}) {
  if (editing) return closeOnlyBody(UPDATE_BEING_EDITED);
  const audience = update.audience === "roles" ? audienceLabel(update) : "all volunteers";
  const keep = update.keepTopUntil;
  // Noon UTC is the same calendar day in New York; the bare date is the day before.
  const past = keep && !isPinned(keep, today())
    ? ` Its “keep at the top until” date (${shortDay(`${keep}T12:00:00Z`)}) has passed, so it won't be pinned. To pin it, choose Not now and change the date with Edit.`
    : "";
  return confirmBody({
    lead: `Publish ${quoted(update.title)} again?`,
    note: { icon: "help", html: esc(`It goes to ${audience} ${PUBLISH_AGAIN_NOTE_END}${past}`) },
    confirm: button("Publish again", "confirm-publish-update", "primary full", `data-id="${esc(update.id)}"${busy ? " disabled" : ""}`),
    keep: "Not now",
  });
}

// Everyone who read or confirmed it, on the roster or not: Delete removes all
// of those records, while the table counts only the current audience.
function deleteCounts(update) {
  const read = Math.max(0, Number(update.readTotal) || 0);
  const confirmed = Math.max(0, Number(update.confirmedTotal) || 0);
  if (!read) return "Nobody has read it yet.";
  const readers = read === 1 ? "1 person has read it" : `${read} people have read it`;
  const confirmers = confirmed === 0 ? "nobody has" : confirmed === 1 ? "1 has" : `${confirmed} have`;
  const counts = update.askConfirm === true || confirmed ? `${readers} and ${confirmers} confirmed it.` : `${readers}.`;
  return `${counts} This includes anyone who has left the roster, so it can be higher than the table's count.`;
}

/** Delete a posted or unpublished update; a draft has deleteDraftConfirm. */
export function deleteUpdateConfirm(update = {}, { busy = false } = {}) {
  const record = update.status === "unpublished"
    ? "keep it unpublished: volunteers don't see it, and it stays in your table."
    : "use Unpublish instead: volunteers no longer see it, and it stays in your table.";
  return confirmBody({
    lead: `Delete ${quoted(update.title)}?`,
    note: {
      icon: "help",
      html: esc(
        `${deleteCounts(update)} Deleting removes it for good, with every read and confirmation. This can't be undone. If PCDC should keep a record of it, ${record}`,
      ),
    },
    confirm: button("Delete update", "confirm-delete-update", "primary full", `data-id="${esc(update.id)}"${busy ? " disabled" : ""}`),
    keep: "Keep it",
  });
}
