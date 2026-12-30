// What someone who chases documents has instead of the case (OpenSpec change
// limit-case-visibility): Find a client on Follow-ups, and one client's
// documents in the office drawer. Nothing here opens a case. Pure.
import { esc, icon, button, clientNumberLabel, emptyLine, fieldId, formatTime, loadingLine, stageBadge, unloadedLine } from "./ui.mjs";
import { caseName, caseText } from "./case-names.mjs";
import { describeStage, holdKind } from "./domain.mjs";
import { contactSummary, contactTime } from "./contact-log.mjs";
import { canSeeContact, findQuestion } from "./intake-catalogue.mjs";
import { formatAnswer } from "./intake-form.mjs";
import { DOCUMENT_STAGES } from "./admin-views.mjs";
import { rolesChangedLine } from "./role-gates.mjs";
import { chaseScope, detailRow, htmlRow, logContactForm, phoneMask, problemNotice, when } from "./staff-views.mjs";

const NOT_AT_THIS_STAGE = "Documents can't be recorded while the case is at this stage.";
const OWN_ACCOUNT = "This client sends documents from their own account.";

// A read function's client, as the record `caseText` names.
const namedClient = ({ clientNumber, firstName, lastName }) => ({
  clientNumber,
  answers: { tp_first_name: firstName, tp_last_name: lastName },
});

/** A client in a button's label: "#1009 José García". */
export const clientWords = (record) => `${clientNumberLabel(record)} ${caseName(record)}`;

const foundClient = (client) =>
  `<li>${caseText(namedClient(client))}<span class="find-client-stage">${esc(describeStage(client.stage, "en", client).label)}</span>${button(
    `${icon("file")} Documents`,
    "open-client-documents",
    "secondary",
    `data-case-id="${esc(client.caseId)}" id="found-${esc(client.caseId)}" aria-label="Documents for ${esc(clientWords(namedClient(client)))}"`,
  )}</li>`;

/**
 * Find a client: a box, and who matches the name typed in it.
 *
 * @param {object} search the controller's `findClient`: `results` is
 *   `{clients, more}` or null; `status` is "idle", "short", "loading",
 *   "ready" or "failed"
 */
export function findClientBox({ query = "", results = null, status = "idle" } = {}) {
  const say = (text) => `<p class="find-client-note" role="status">${esc(text)}</p>`;
  const clients = results?.clients ?? [];
  const answer = {
    short: () => say("Type at least two characters of the name."),
    loading: () => loadingLine("Searching…"),
    failed: () => say("The search didn't go through. Press Find to try again."),
    ready: () =>
      clients.length
        ? `${when(!results.more, say(clients.length === 1 ? "1 client matches." : `${clients.length} clients match.`))}<ul class="find-client-results">${clients
            .map(foundClient)
            .join("")}</ul>${when(results.more, say("More clients match. Keep typing the name."))}`
        : say("No client this season matches that name."),
  }[status];
  return `<section class="panel find-client" aria-labelledby="find-client-title"><h2 id="find-client-title">Find a client</h2><form id="find-client-form" class="board-search" role="search"><label class="sr-only" for="field-find-client">Client's name</label><input id="field-find-client" name="findClient" type="search" value="${esc(query)}" placeholder="Client's name" autocomplete="off"><button id="find-client-submit" type="submit" aria-label="Find">${icon("search")}</button></form>${answer?.() ?? ""}</section>`;
}

/** Best time and note, as the client gave them; null for one that is empty. */
export const reachWords = (contact) => ({
  time: formatAnswer(findQuestion(2, "best_contact_time"), contact?.bestContactTime) || null,
  note: formatAnswer(findQuestion(2, "best_contact_note"), contact?.bestContactNote) || null,
});

const mayRecordAt = (documents) =>
  DOCUMENT_STAGES.includes(documents.stage) || (documents.stage === "on_hold" && holdKind(documents) === "documents");

function documentLists(documents, ui) {
  const { requests = [], received = [] } = documents;
  const may = !documents.hasAccount && mayRecordAt(documents);
  const reason = documents.hasAccount ? OWN_ACCOUNT : requests.length && !may ? NOT_AT_THIS_STAGE : "";
  const card = (request) =>
    `<div class="request-card"><h4>${esc(request.title)}</h4>${when(request.message, `<p>${esc(request.message)}</p>`)}${when(
      may && !ui.locked,
      button(
        `${icon("file")} Record document received`,
        "record-client-document",
        "primary",
        `data-case-id="${esc(documents.caseId)}" data-request-id="${esc(request.id)}" data-revision="${esc(documents.revision)}" ${ui.busy ? "disabled" : ""}`,
      ),
    )}</div>`;
  const arrived = (document) =>
    `<li>${icon("check")}<span>${esc(document.name)}<small>${esc(
      [document.requestTitle && `For ${document.requestTitle}`, `received ${formatTime(document.receivedAt)}`].filter(Boolean).join(" · "),
    )}</small></span></li>`;
  return `<section class="drawer-task" aria-labelledby="documents-asked-title"><h3 id="documents-asked-title">Documents asked for</h3>${when(
    reason,
    `<p class="staff-reason" role="note">${esc(reason)}</p>`,
  )}${requests.length ? requests.map(card).join("") : emptyLine("No document is asked for now.")}${when(
    may && requests.length && ui.locked,
    rolesChangedLine(),
  )}</section><section class="drawer-task" aria-labelledby="documents-received-title"><h3 id="documents-received-title">Documents received</h3>${
    received.length ? `<ul class="document-list">${received.map(arrived).join("")}</ul>` : emptyLine("No document has been received yet.")
  }</section>`;
}

// One of the person's own contacts: the list holds nobody else's, so there is
// no logger to compare, and no earlier version.
function ownContact(record, contact, person, ui) {
  const id = esc(contact.id);
  const editing = !ui.locked && (ui.openPanels ?? []).includes(`contact-edit:${contact.id}`);
  return `<li id="contact-${id}" class="contact-entry" tabindex="-1"><p class="contact-line">${esc(
    contactSummary({ ...contact, loggedByName: person?.name }, { answers: record.answers }),
  )}</p>${when(contact.editedAt, `<p class="contact-meta"><span>edited ${esc(contactTime(contact.editedAt))}</span></p>`)}${when(
    !ui.locked,
    `<div class="contact-actions">${button(
      "Edit",
      "toggle-contact-edit",
      "text",
      `id="chase-edit-${id}" data-contact-id="${id}" aria-expanded="${editing}"`,
    )}</div>`,
  )}${when(editing, logContactForm(record, person, ui, { contact }))}</li>`;
}

function chasePart(record, person, ui) {
  const reach = reachWords(record.contact);
  const contacts = [...record.contacts].sort((a, b) => Date.parse(b.contactedAt) - Date.parse(a.contactedAt));
  return `<section class="drawer-task" aria-labelledby="chase-title"><h3 id="chase-title">Contact the client</h3>${htmlRow(
    "Phone",
    phoneMask(record.phone, canSeeContact(record, person), `chase-phone-${record.id}`),
  )}${detailRow("Best time to reach", reach.time ?? "Not given")}${detailRow("Note", reach.note ?? "Not given")}</section><section class="drawer-task">${logContactForm(
    record,
    person,
    ui,
  )}</section><section class="drawer-task" aria-labelledby="own-contacts-title"><h3 id="own-contacts-title">Contacts you logged</h3>${
    contacts.length
      ? `<ol class="contact-list">${contacts.map((contact) => ownContact(record, contact, person, ui)).join("")}</ol>`
      : emptyLine("You haven't logged a contact with this client yet.")
  }</section>`;
}

/**
 * The drawer of one client's documents.
 *
 * @param {object} args `documents` is `store.clientDocuments()`'s answer, null
 *   until it is read (`ui.status` then says "loading" or "failed"); `chase` is
 *   the client's `documentsRecord` while they are on the list, else null: with
 *   null there is no phone, form or contact to show.
 */
export function clientDocumentsBody({ documents = null, chase = null, person = null, ui = {}, error = null } = {}) {
  const client = documents ? namedClient(documents) : chase;
  const head = when(
    client,
    `<div class="drawer-case">${client ? caseText(client) : ""} ${stageBadge((documents ?? chase)?.stage, "en", { record: documents ?? chase })}</div>`,
  );
  const lists = documents
    ? documentLists(documents, ui)
    : ui.status === "failed"
      ? unloadedLine("The documents couldn't load.")
      : loadingLine("Loading the documents…");
  return `${head}${problemNotice({ error, retryable: ui.retryable })}${lists}${chase ? chasePart(chase, person, ui) : ""}`;
}

/**
 * Whether a typed field belongs to a client who has left the list. Their
 * drawer's fields are named after them (`chaseScope`).
 */
export const lostChaseDraft = (id, documentsWaiting) =>
  id.startsWith(fieldId("", "chase")) && !documentsWaiting.some((record) => id.startsWith(fieldId("", chaseScope(record))));

/** Whether a typed field belongs to the form of a contact that was sent. */
export const sentChaseDraft = (id, caseId, type) =>
  id.startsWith(fieldId("", `${chaseScope({ id: caseId })}-${type === "logged" ? "contact-new" : "contact-edit"}`));
