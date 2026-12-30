import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { clientDocumentsBody, findClientBox, lostChaseDraft } from "../src/find-client-views.mjs";
import { contactFormKey } from "../src/contact-log.mjs";
import { documentsRecord } from "../src/case-visibility.mjs";
import { DRAWERS, dialog, page, staffScreen } from "../src/views.mjs";

const ME = { id: "person-me", name: "Ines Rivera", capabilities: ["receive_documents"] };
const NOW = Date.parse("2026-12-29T15:00:00Z");
const client = (over = {}) => ({ caseId: "case-1", clientNumber: 1009, firstName: "José", lastName: "García", stage: "awaiting_documents", ...over });
const found = (clients, more = false) => findClientBox({ query: "garc", results: { clients, more }, status: "ready" });
const text = (html) => html.replace(/<svg[^]*?<\/svg>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

test("Find a client shows nobody until a name is typed", () => {
  const html = findClientBox({ query: "", results: null, status: "idle" });
  assert.match(html, /<form id="find-client-form"[^>]*role="search"/);
  assert.match(html, /<label[^>]*for="field-find-client"/);
  assert.match(html, /<input id="field-find-client" name="findClient" type="search" value=""[^>]*autocomplete="off"/);
  assert.doesNotMatch(html, /<li|No client|at least two/);
});

test("one character asks for two", () => {
  assert.match(findClientBox({ query: "g", results: null, status: "short" }), /at least two characters/);
});

test("a result is the number, the name and the stage's plain name, and opens the documents", () => {
  const html = found([client(), client({ caseId: "case-2", clientNumber: 1010, stage: "preparing" })]);
  const [first, second] = [...html.matchAll(/<li[^]*?<\/li>/g)].map((m) => m[0]);
  assert.equal(text(first), "#1009 José García Waiting for documents Documents");
  assert.match(first, /data-action="open-client-documents" data-case-id="case-1"/);
  assert.match(text(second), /^#1010 José García Filing in progress/);
  assert.doesNotMatch(html, /open-case|phone|More clients/);
});

test("more than twenty asks to keep typing, nobody says so, and a failure says what to do", () => {
  assert.match(found([client()], true), /More clients match\. Keep typing the name\./);
  assert.match(found([]), /No client this season matches that name\./);
  assert.match(findClientBox({ query: "garc", results: null, status: "loading" }), /role="status"/);
  assert.match(findClientBox({ query: "garc", results: null, status: "failed" }), /couldn't|didn(?:'|&#39;)t/);
});

test("how many clients match is announced, once", () => {
  const statuses = (html) => [...html.matchAll(/role="status">([^<]*)</g)].map((match) => match[1]);
  const three = ["case-1", "case-2", "case-3"].map((caseId) => client({ caseId }));
  assert.deepEqual(statuses(found(three)), ["3 clients match."]);
  assert.deepEqual(statuses(found([client()])), ["1 client matches."]);
  assert.deepEqual(statuses(found(three, true)), ["More clients match. Keep typing the name."]);
});

test("each result's button says whose documents it opens", () => {
  const html = found([client(), client({ caseId: "case-2", clientNumber: 1010, firstName: '"Jo"', lastName: "Lee" })]);
  assert.match(html, /id="found-case-1"[^>]*aria-label="Documents for #1009 José García"/);
  assert.match(html, /id="found-case-2"[^>]*aria-label="Documents for #1010 &quot;Jo&quot; Lee"/);
});

test("what is typed is escaped", () => {
  assert.match(findClientBox({ query: '"><b>', results: null, status: "idle" }), /value="&quot;&gt;&lt;b&gt;"/);
});

// ---- the drawer -------------------------------------------------------------

const DOCS = {
  caseId: "case-1", revision: 5, clientNumber: 1009, firstName: "José", lastName: "García", stage: "awaiting_documents", holdOrigin: null, hasAccount: false,
  requests: [{ id: "r1", title: "W-2", message: "From the second job" }, { id: "r2", title: "1099-INT", message: null }],
  received: [{ name: "Social Security card", requestTitle: "ID for José", receivedAt: "2026-12-22T15:00:00Z" }],
};
const CONTACT = { id: "contact-7", revision: 2, direction: "outgoing", contactedAt: "2026-12-22T15:05:00Z", withWhom: "client", otherName: null, method: "phone", purpose: "request_documents", outcome: "no_answer", note: null, editedAt: null };
const CHASE = documentsRecord({
  caseId: "case-1", revision: 5, clientNumber: 1009, answers: { tp_first_name: "José", tp_last_name: "García" }, hasAccount: false, missing: ["W-2"], waitingSince: "2026-12-23T15:00:00Z",
  contact: { phone: "2155550199", bestContactTime: ["evening"], bestContactNote: "Ask for José" }, lastContact: null, myContacts: [CONTACT],
});
const body = (over = {}) => clientDocumentsBody({ documents: DOCS, chase: null, person: ME, ui: { now: NOW, openPanels: [] }, error: null, ...over });
const records = (html) => [...html.matchAll(/data-action="record-client-document"[^>]*/g)].map((m) => m[0]);

test("each open request offers Record document received, with the drawer's revision", () => {
  const html = body();
  assert.equal(records(html).length, 2);
  assert.match(records(html)[0], /data-case-id="case-1" data-request-id="r1" data-revision="5"/);
  assert.match(html, /From the second job/);
  assert.match(text(html), /Social Security card/);
  assert.match(text(html), /ID for José/);
  assert.match(text(html), /Dec 22/);
  assert.doesNotMatch(html, /open-case|undefined|null/);
  assert.match(body({ ui: { busy: true } }), /data-request-id="r1"[^>]*disabled/);
});

test("a client with an account sends their own documents", () => {
  const html = body({ documents: { ...DOCS, hasAccount: true }, chase: { ...CHASE, hasAccount: true } });
  assert.deepEqual(records(html), []);
  assert.match(html, /This client sends documents from their own account\./);
  assert.match(html, /W-2/);
  assert.match(html, /Social Security card/);
});

test("the stage decides whether a document can be recorded", () => {
  const SAID = /Documents can(?:'|&#39;)t be recorded while the case is at this stage\./;
  for (const [stage, holdOrigin, may] of [
    ["preparing", null, true], ["corrections_required", null, true], ["awaiting_documents", null, true], ["on_hold", "awaiting_documents", true],
    ["on_hold", "review_approved", false], ["preparation_ready", null, false], ["review_ready", null, false], ["accepted", null, false], ["closed", null, false],
  ]) {
    const html = body({ documents: { ...DOCS, stage, holdOrigin } });
    assert.equal(records(html).length, may ? 2 : 0, stage);
    assert.equal(SAID.test(html), !may, stage);
  }
});

test("a listed client's drawer has the documents, then the phone, the form and the person's own contacts", () => {
  const html = body({ chase: CHASE });
  const order = ["Record document received", "Social Security card", "chase-phone-case-1", "Best time to reach", "Ask for José", 'class="staff-form contact-form"', 'id="contact-contact-7"'].map((mark) => html.indexOf(mark));
  assert.ok(order.every((place, index) => place > (order[index - 1] ?? -1)), String(order));
  assert.match(html, /12\/22\/2026 10:05 AM — Ines R\. → client \(José García\), phone — Request documents — No answer\./);
  assert.match(html, /data-action="toggle-contact-edit" [^>]*data-contact-id="contact-7"/);
  assert.doesNotMatch(html, /Earlier versions|copy-contact|open-case/);
  assert.doesNotMatch([...html.matchAll(/<[a-z][^>]*>/g)].join(), /2155550199|555-0199/);
  const editing = body({ chase: CHASE, ui: { now: NOW, openPanels: ["contact-edit:contact-7"] } });
  assert.match(editing, /<form [^>]*data-case-id="case-1"[^>]*data-contact-id="contact-7"/);
});

test("the contact form's fields differ per client, and from a case page's", () => {
  const ids = (record) => [...body({ chase: record, ui: { now: NOW, openPanels: ["contact-edit:contact-7"] } }).matchAll(/ id="(field-[^"]+)"/g)].map((m) => m[1]);
  const first = ids(CHASE);
  assert.equal(new Set(first).size, first.length);
  assert.ok(first.length > 10 && first.every((id) => id.startsWith("field-chase-case-1-")), first.join());
  const other = ids({ ...CHASE, id: "case-2" });
  assert.deepEqual(first.filter((id) => other.includes(id)), []);
  // Typed text goes with the client who left, and only theirs.
  assert.deepEqual([...first, ...other, "field-contact-new-note"].filter((id) => lostChaseDraft(id, [CHASE])), other);
});

test("app.mjs clears a contact's form after Try again only through what was sent", () => {
  const app = readFileSync(new URL("../src/app.mjs", import.meta.url), "utf8");
  const submit = app.slice(app.indexOf("async function submitContact("), app.indexOf("async function copyContacts("));
  const [noted, sends] = [submit.indexOf("sentContacts.sent(contactFormKey(form.dataset), "), submit.indexOf("await controller.")];
  assert.ok(noted > 0 && noted < sends, "noted before it goes out");
  assert.match(app, /const \{ errorContactForm \} = controller\.getState\(\);\s+const sent = await controller\.retryLast\(\);/);
  assert.match(app, /if \(kind === "contact" && sentContacts\.landed\(errorContactForm\)\) render\(\);/);
  const ticks = app.slice(app.indexOf("function clearFormTicks("), app.indexOf("function forgetVolunteerDrafts("));
  assert.match(ticks, /sentContacts\.dropped\(field\.id\)/);
  assert.match(app, /sentContacts\.typed\(field\.id, field\.value\);\s+if \(!isCheckable\(field\)\) keepDraft/);
  // One seen to have landed empties its form too, before the drafts are put back.
  const restore = app.slice(app.indexOf("function restoreFormDrafts() {"), app.indexOf("restoreDraft(root.querySelector"));
  assert.match(restore, /for \(const form of controller\.takeSeenContacts\(\)\) sentContacts\.landed\(form\);/);
  assert.match(app, /if \(signedInUserId\(\) !== draftsOwner\) sentContacts\.clear\(\);/);
});

test("the drawer's form keeps the time of a contact whose reply was lost", () => {
  const open = (sentContactTimes) => dialog(state({
    dialog: "client-documents", dialogContext: { caseId: "case-1" }, clientDocuments: { caseId: "case-1", status: "ready", documents: DOCS }, sentContactTimes,
  }));
  const time = (html) => /id="field-chase-case-1-contact-new-contactedAt"[^>]*value="([^"]*)"/.exec(html)[1];
  assert.equal(time(open({ [contactFormKey({ caseId: "case-1" })]: "2026-12-20T15:05:00.000Z" })), "2026-12-20T10:05");
  assert.notEqual(time(open({ [contactFormKey({ caseId: "case-2" })]: "2026-12-20T15:05:00.000Z" })), "2026-12-20T10:05");
  assert.notEqual(time(open(undefined)), "2026-12-20T10:05");
});

test("a client who isn't on the list has no phone, form or entry", () => {
  assert.doesNotMatch(body(), /phone-mask|Best time|contact-form|contact-entry|contact-7/);
});

test("the documents still loading, or not read, leave the contact part to work with", () => {
  assert.match(body({ documents: null, chase: CHASE, ui: { now: NOW, status: "loading" } }), /Loading[^]*contact-form/);
  assert.match(body({ documents: null, ui: { now: NOW, status: "failed" } }), /couldn(?:'|&#39;)t load/);
});

test("a lost role keeps the words and drops what sends", () => {
  const html = body({ chase: CHASE, ui: { now: NOW, locked: true } });
  assert.deepEqual(records(html), []);
  assert.doesNotMatch(html, /type="submit"|toggle-contact-edit/);
  assert.match(html, /Your roles changed/);
});

// ---- on the page ------------------------------------------------------------

const state = (over = {}) => ({
  principal: { access: "staff", userId: "u1", personId: "person-me", clearance: { cleared: true, missing: [], capabilities: ["receive_documents"], isAdmin: false } },
  screen: "staff", people: [ME], cases: [], assistance: [], documentsWaiting: [CHASE], lists: { cases: "ready", assistance: "ready" }, boardFilters: {}, openPanels: [],
  findClient: { query: "garc", results: { clients: [client()], more: false }, status: "ready" }, ...over,
});

test("the drawer uses the office drawer's frame and says its own error once", () => {
  assert.ok(DRAWERS.includes("client-documents"));
  const html = dialog(state({
    dialog: "client-documents", dialogContext: { caseId: "case-1" }, clientDocuments: { caseId: "case-1", status: "ready", documents: DOCS },
    error: { code: "CONFLICT", message: "This case changed. Check the list and try again." }, errorCase: "case-1", retryable: false,
  }));
  assert.match(html, /class="modal office-drawer" role="dialog" aria-modal="true"/);
  assert.match(html, /OFFICE FOLLOW-UP/);
  assert.match(html, /<h2 id="modal-title">Client(?:'|&#39;)s documents<\/h2>/);
  assert.equal(html.match(/role="alert"/g).length, 1);
  assert.match(html, /This case changed\. Check the list and try again\./);
  assert.match(html, /chase-phone-case-1/);
});

test("the drawer says nothing about another client's failure, and the page under it says it once closed", () => {
  for (const errorCase of ["case-2", null]) {
    const failed = { error: { code: "OFFLINE", message: "#1010 Ana Ruiz: No connection." }, errorCase, retryable: true };
    const open = dialog(state({ dialog: "client-documents", dialogContext: { caseId: "case-1" }, clientDocuments: { caseId: "case-1", status: "ready", documents: DOCS }, ...failed }));
    assert.doesNotMatch(open, /role="alert"|Ana Ruiz|retry-action/);
    const closed = page(state(failed), "");
    assert.match(closed, /role="alert"[^]*#1010 Ana Ruiz: No connection\.[^]*data-action="retry-action"/);
  }
});

test("Follow-ups draws the search and the row, and an admin's or a site coordinator's has neither", () => {
  const html = staffScreen(state());
  assert.match(html, /id="field-find-client"[^>]*value="garc"/);
  assert.match(html, /id="found-case-1"/);
  assert.match(html, /data-action="open-client-contact" data-case-id="case-1"/);
  for (const clearance of [
    { capabilities: ["receive_documents", "admin"], isAdmin: true },
    { capabilities: ["receive_documents"], isAdmin: false, isSiteCoordinator: true },
  ]) {
    const person = { ...ME, capabilities: clearance.capabilities };
    const wide = staffScreen(state({ people: [person], principal: { ...state().principal, clearance: { cleared: true, missing: [], ...clearance } } }));
    assert.doesNotMatch(wide, /find-client|open-client-|García/);
  }
});

test("app.mjs wires the search and the drawer, and never puts the name in an address", () => {
  const app = readFileSync(new URL("../src/app.mjs", import.meta.url), "utf8");
  for (const wired of ['case "open-client-documents"', 'case "open-client-contact"', 'case "record-client-document"', 'field.name === "findClient"', 'form.id === "find-client-form"'])
    assert.ok(app.includes(wired), wired);
  // The controller drops an earlier error, and keeps another client's.
  const open = app.slice(app.indexOf('case "open-client-documents"'), app.indexOf('case "record-client-document"'));
  assert.doesNotMatch(open, /dismissError/);
  assert.match(app, /notify\("success", about \+ STAFF_NOTICES\.RECORD_DOCUMENT_RESPONSE, by\)/);
  assert.match(app, /lostChaseDraft\(id, /);
  assert.doesNotMatch(app, /(?:pushState|replaceState|location\.\w+ =)[^\n]*findClient/);
});
