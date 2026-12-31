// The Client folder panel on both case pages (change add-client-folder-link,
// design D7), and what its form does. The link is an address in PCDC's
// OneDrive: no file enters ViTally. Staff text, English only.
import { esc, icon, button, fieldId, input } from "./ui.mjs";
import { uploadUrl } from "./document-upload.mjs";
import { savedValueDraft } from "./form-values.mjs";

const FIELD_NAME = "client-folder-url";
export const CLIENT_FOLDER_FIELD = fieldId(FIELD_NAME);

const finished = (record) => record.stage === "accepted" || record.stage === "closed";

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
    edits ? `${folderForm(record, busy, error)}${shownAgain(record, busy)}` : ""
  }</section>`;
}

// No `maxlength`: a long address would be cut short in silence. The browser
// must not remember the address (`autocomplete`) or send it off to be checked.
function folderForm(record, busy, error) {
  const folder = record.clientFolder;
  const revision = Number(folder.revision ?? 0);
  // On a finished case the line under the form says who can see the link.
  const note = finished(record)
    ? ""
    : '<p class="field-note" id="client-folder-note">The case\'s preparer and reviewer can open this link.</p>';
  const off = busy ? "disabled" : "";
  const described = [note && "client-folder-note", error && "client-folder-error"].filter(Boolean).join(" ");
  return `<form id="client-folder-form" class="staff-form" data-revision="${revision}" novalidate>${input(
    "OneDrive folder link",
    FIELD_NAME,
    folder.url ?? "",
    "text",
    `inputmode="url" autocomplete="off" spellcheck="false" placeholder="https://…"${described ? ` aria-describedby="${described}"` : ""}${error ? ' aria-invalid="true"' : ""}`,
  )}${
    error ? `<p class="field-error" id="client-folder-error" role="alert">${esc(error)}</p>` : ""
  }${note}<div class="client-folder-actions"><button type="submit" class="btn primary" id="client-folder-save" ${off}>Save link</button>${
    folder.url ? button("Clear link", "clear-client-folder", "secondary", `data-revision="${revision}" ${off}`) : ""
  }</div></form>`;
}

// A finished case's link is hidden from its preparer and reviewer until an
// Admin shows it to them again. That stays on while the link is cleared, so the
// page says it then too: a link saved later reaches them at once.
function shownAgain(record, busy) {
  const { url, revision, shownWhenFinished: shown } = record.clientFolder;
  if (!finished(record) || (!url && !shown)) return "";
  const line = !url
    ? "The preparer and reviewer will see a link you save here."
    : shown
      ? "The preparer and reviewer can see this link again."
      : "The preparer and reviewer can't see this link any more.";
  return `<div class="client-folder-shown"><p>${line}</p>${button(
    shown ? "Stop showing it" : "Show it to them again",
    "show-client-folder",
    "secondary",
    `data-shown="${!shown}" data-revision="${Number(revision ?? 0)}" ${busy ? "disabled" : ""}`,
  )}</div>`;
}

/**
 * The form's typed text and its presses. The text is kept with the revision it
 * began at (`{ value, revision }`), so the two live and go together: a press
 * sends that revision, or, with nothing typed, the one it was drawn with
 * (`drawn`). It all belongs to one visit to the case page.
 */
export function createClientFolderForm({ formDrafts, controller, render, notify, focusField, keepKeyboard }) {
  let visitSeen = null;
  const typedNow = () => formDrafts.get(CLIENT_FOLDER_FIELD);
  const dropTyped = () => formDrafts.delete(CLIENT_FOLDER_FIELD);

  // One press. `uses`: once it landed, the text there was at the press is done
  // with. Text that stays goes on from the revision that landed, not from one
  // another Admin may have made since. An answer that comes on a later visit
  // leaves what is typed there alone. Null from the controller: nothing was sent.
  async function press(send, drawn, said, by, { uses }) {
    const visit = controller.clientFolderVisit();
    const here = () => controller.clientFolderVisit() === visit;
    const before = typedNow();
    let landed;
    try {
      landed = await send(before?.revision ?? drawn);
    } catch (error) {
      if (here()) {
        const { clientFolderError } = controller.getState();
        if (clientFolderError && error?.code === "VALIDATION") focusField();
        else {
          // Said in the form: the newest link is on screen.
          if (clientFolderError && error?.code === "CONFLICT") {
            dropTyped();
            render();
          }
          keepKeyboard();
        }
      }
      throw error;
    }
    if (!landed) return;
    if (here()) {
      const now = typedNow();
      if (uses && now?.value === before?.value) dropTyped();
      else if (now) formDrafts.set(CLIENT_FOLDER_FIELD, { ...now, revision: landed.revision });
      render();
      keepKeyboard();
    }
    notify("success", said, by);
  }

  const clear = (drawn, by) =>
    press((revision) => controller.saveClientFolder("", revision), drawn, "The client folder link is cleared.", by, { uses: true });

  return Object.freeze({
    // On every redraw, before typed text is put back. Text that is the saved
    // link is no unsaved input.
    sync() {
      const visit = controller.clientFolderVisit();
      const folder = controller.getState().savedCase?.clientFolder;
      if (visit !== visitSeen || folder?.access !== "manage" || typedNow()?.value === (folder.url ?? "")) dropTyped();
      visitSeen = visit;
    },
    typed(field) {
      const draft = savedValueDraft(field);
      if (draft) formDrafts.set(CLIENT_FOLDER_FIELD, { ...draft, revision: typedNow()?.revision ?? Number(field.form.dataset.revision) });
      else dropTyped();
    },
    // A blank field clears the link there is. With none, the controller refuses it.
    save(value, drawn, by) {
      const url = value.trim();
      if (!url) return clear(drawn, by);
      return press((revision) => controller.saveClientFolder(url, revision), drawn, "The client folder link is saved.", by, { uses: true });
    },
    clear,
    show: (shown, drawn, by) =>
      press(
        (revision) => controller.showClientFolder(shown, revision),
        drawn,
        shown ? "The preparer and reviewer can see the link again." : "The preparer and reviewer can't see the link any more.",
        by,
        { uses: false },
      ),
  });
}
