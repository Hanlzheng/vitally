// The Client folder panel on both case pages (change add-client-folder-link,
// design D7), and what its form does. The link is an address in PCDC's
// OneDrive: no file enters ViTally. Staff text, English only.
import { esc, icon, button, fieldId, input } from "./ui.mjs";
import { uploadUrl } from "./document-upload.mjs";
import { savedValueDraft } from "./form-values.mjs";

const FIELD_NAME = "client-folder-url";
export const CLIENT_FOLDER_FIELD = fieldId(FIELD_NAME);

const FINISHED_STAGES = Object.freeze(["accepted", "closed"]);

/**
 * The panel, or "" for someone who gets none. `record.clientFolder` is the
 * database's answer, and its `access` alone decides what is drawn. The form is
 * only on the office's page (`office`).
 */
export function clientFolderPanel(record, { office = false, busy = false, error = null } = {}) {
  const folder = record?.clientFolder;
  const access = folder?.access ?? "none";
  if (access === "none") return "";
  const link = uploadUrl(folder.url);
  const edits = office && access === "manage";
  const open = link
    ? `<p class="client-folder-open"><a class="btn secondary" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${icon("folder")} Open client folder</a></p>`
    : access === "finished"
      ? '<p class="muted">This case is finished, so the client folder link isn\'t shown any more. Ask the office if you need it.</p>'
      : edits
        ? ""
        : '<p class="muted">No client folder link yet. Ask the office.</p>';
  return `<section class="panel client-folder" aria-labelledby="client-folder-title"><div class="section-head"><h2 id="client-folder-title" tabindex="-1">Client folder</h2></div>${open}${
    edits ? `${folderForm(folder, busy, error)}${shownAgain(record, busy)}` : ""
  }</section>`;
}

// No `maxlength`: a long address would be cut short in silence. The browser
// must not remember the address (`autocomplete`) or send it off to be checked.
function folderForm(folder, busy, error) {
  const off = busy ? "disabled" : "";
  const described = `client-folder-note${error ? " client-folder-error" : ""}`;
  return `<form id="client-folder-form" class="staff-form" novalidate>${input(
    "OneDrive folder link",
    FIELD_NAME,
    folder.url ?? "",
    "text",
    `inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://…" aria-describedby="${described}"${error ? ' aria-invalid="true"' : ""}`,
  )}${
    error ? `<p class="field-error" id="client-folder-error" role="alert">${esc(error)}</p>` : ""
  }<p class="field-note" id="client-folder-note">The case's preparer and reviewer can open this link.</p><div class="client-folder-actions"><button type="submit" class="btn primary" id="client-folder-save" ${off}>Save link</button>${
    folder.url ? button("Clear link", "clear-client-folder", "secondary", off) : ""
  }</div></form>`;
}

// A finished case's link is hidden from its preparer and reviewer until an
// Admin shows it to them again.
function shownAgain(record, busy) {
  const { url, shownWhenFinished: shown } = record.clientFolder;
  if (!url || !FINISHED_STAGES.includes(record.stage)) return "";
  const line = shown
    ? "The preparer and reviewer can see this link again."
    : "The preparer and reviewer can't see this link any more.";
  return `<div class="client-folder-shown"><p>${line}</p>${button(
    shown ? "Stop showing it" : "Show it to them again",
    "show-client-folder",
    "secondary",
    `data-shown="${!shown}" ${busy ? "disabled" : ""}`,
  )}</div>`;
}

/**
 * The form's typed text and its presses. What is typed belongs to one visit to
 * the case page, as the controller's pinned revision does.
 */
export function createClientFolderForm({ formDrafts, controller, render, notify, focusField, keepKeyboard }) {
  let visitSeen = null;

  // One press: the typed text goes once it landed, and on a CONFLICT, when the
  // newest link is on screen. An answer that comes on a later visit leaves what
  // is typed there alone. Null from the controller: nothing was sent.
  async function press(send, said, by) {
    const visit = controller.clientFolderVisit();
    const here = () => controller.clientFolderVisit() === visit;
    const dropTyped = () => {
      if (!here()) return;
      formDrafts.delete(CLIENT_FOLDER_FIELD);
      render();
      keepKeyboard();
    };
    try {
      if (!(await send())) return;
    } catch (error) {
      if (error?.code === "CONFLICT") dropTyped();
      else if (here()) {
        if (error?.code === "VALIDATION" && controller.getState().clientFolderError) focusField();
        else keepKeyboard();
      }
      throw error;
    }
    dropTyped();
    notify("success", said, by);
  }

  const clear = (by) => press(() => controller.saveClientFolder(""), "The client folder link is cleared.", by);

  return Object.freeze({
    // On every redraw, before typed text is put back.
    sync() {
      const visit = controller.clientFolderVisit();
      const access = controller.getState().savedCase?.clientFolder?.access;
      if (visit !== visitSeen || access !== "manage") formDrafts.delete(CLIENT_FOLDER_FIELD);
      visitSeen = visit;
    },
    typed(field) {
      const draft = savedValueDraft(field);
      if (draft === null) formDrafts.delete(CLIENT_FOLDER_FIELD);
      else formDrafts.set(CLIENT_FOLDER_FIELD, draft);
      controller.beginClientFolderEdit();
    },
    // A blank field clears the link there is.
    async save(value, by) {
      const url = value.trim();
      if (url) return press(() => controller.saveClientFolder(url), "The client folder link is saved.", by);
      if (controller.getState().savedCase?.clientFolder?.url) return clear(by);
    },
    clear,
    show: (shown, by) =>
      press(
        () => controller.showClientFolder(shown),
        shown ? "The preparer and reviewer can see the link again." : "The preparer and reviewer can't see the link any more.",
        by,
      ),
  });
}
