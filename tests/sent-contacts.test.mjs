import test from "node:test";
import assert from "node:assert/strict";
import { createSentContacts } from "../src/sent-contacts.mjs";
import { contactFormKey } from "../src/contact-log.mjs";

const NEW = "field-chase-case-1-contact-new-";
const EDIT_7 = "field-chase-case-1-contact-edit-contact-7-";
const EDIT_8 = "field-chase-case-1-contact-edit-contact-8-";
// What a form held when it was sent, field by field.
const SENT = { method: "phone", withWhom: "client", contactedAt: "2026-12-29T10:00", otherName: "", note: "Asked for the W-2" };
const fieldsOf = (scope, values = SENT) => Object.entries(values).map(([name, value]) => ({ id: scope + name, value }));
// A sent form: `drafts` as app.mjs holds them, and `type` for an input event.
function sentForm(drafts, key = newForm, scope = NEW) {
  const contacts = createSentContacts(drafts);
  contacts.sent(key, fieldsOf(scope));
  return { contacts, type: (name, value, draft = value) => { if (draft === null) drafts.delete(scope + name); else drafts.set(scope + name, draft); contacts.typed(scope + name, value); } };
}
const newForm = contactFormKey({ caseId: "case-1" });
const edit7 = contactFormKey({ contactId: "contact-7" });

test("each contact form has its own key", () => {
  const keys = [newForm, edit7, contactFormKey({ caseId: "case-2" }), contactFormKey({ caseId: "case-1", followupId: "task-1" }), contactFormKey({ caseId: "case-1", contactId: "contact-8" })];
  assert.equal(new Set(keys).size, keys.length);
  // As a form's dataset, or a write, names it.
  assert.equal(contactFormKey({ caseId: "case-1", followupId: null }), newForm);
  assert.equal(contactFormKey({ caseId: "case-1", followupId: "", contactId: undefined }), newForm);
  assert.equal(contactFormKey({ caseId: "case-1", contactId: "contact-7" }), edit7);
});

test("a contact that landed empties its form when nothing in it changed, once", () => {
  const drafts = new Map([[NEW + "withWhom", "client"], [NEW + "note", "Asked for the W-2"], ["field-other", "kept"]]);
  const { contacts } = sentForm(drafts);
  assert.equal(contacts.landed(newForm), true);
  assert.deepEqual([...drafts], [["field-other", "kept"]]);
  // What is typed next is a new contact.
  drafts.set(NEW + "note", "Asked for the W-2");
  assert.equal(contacts.landed(newForm), false);
  assert.equal(drafts.size, 2);
});

test("the choices a closed drawer drops are no change, nor is making them again", () => {
  for (const again of [[], [["withWhom", "client"]], [["withWhom", "client"], ["method", "phone", null]]]) {
    const drafts = new Map([[NEW + "withWhom", "client"], [NEW + "note", "Asked for the W-2"]]);
    const { contacts, type } = sentForm(drafts);
    drafts.delete(NEW + "withWhom");
    contacts.dropped(NEW + "withWhom");
    for (const choice of again) type(...choice);
    assert.equal(contacts.landed(newForm), true, JSON.stringify(again));
    assert.equal(drafts.size, 0);
  }
});

test("a value put back to what was sent is no change", () => {
  const drafts = new Map([[NEW + "withWhom", "client"], [NEW + "note", "Asked for the W-2"]]);
  const { contacts, type } = sentForm(drafts);
  type("note", "Asked for the 1099");
  type("note", "Asked for the W-2");
  type("contactedAt", "2026-12-29T09:00", { value: "2026-12-29T09:00" });
  type("contactedAt", "2026-12-29T10:00", null);
  assert.equal(contacts.landed(newForm), true);
  assert.equal(drafts.size, 0);
});

test("a form changed since it was sent stays as it is, whole", () => {
  for (const change of [
    ["note", "Asked for the 1099 too"],
    ["note", ""],
    ["contactedAt", "2026-12-29T09:00", { value: "2026-12-29T09:00" }],
    ["withWhom", "spouse"],
    ["method", "text", { value: "text" }],
  ]) {
    const drafts = new Map([[NEW + "withWhom", "client"], [NEW + "note", "Asked for the W-2"]]);
    const { contacts, type } = sentForm(drafts);
    type(...change);
    const before = [...drafts];
    assert.equal(contacts.landed(newForm), false, change[0]);
    assert.deepEqual([...drafts], before, change[0]);
  }
  // A sent choice put back to the one the form starts with has no draft left.
  const drafts = new Map([[NEW + "method", { value: "text" }], [NEW + "note", "Asked for the W-2"]]);
  const contacts = createSentContacts(drafts);
  contacts.sent(newForm, fieldsOf(NEW, { ...SENT, method: "text" }));
  drafts.delete(NEW + "method");
  contacts.typed(NEW + "method", "phone");
  assert.equal(contacts.landed(newForm), false);
  assert.equal(drafts.size, 1);
});

test("a retried edit leaves another contact's open edit form alone", () => {
  const drafts = new Map([[EDIT_7 + "note", { value: "Asked for the W-2" }], [EDIT_8 + "note", { value: "Not sent yet" }], [NEW + "note", "Nor this"]]);
  const { contacts } = sentForm(drafts, edit7, EDIT_7);
  contacts.typed(EDIT_8 + "note", "Not sent yet");
  assert.equal(contacts.landed(edit7), true);
  assert.deepEqual([...drafts.keys()], [EDIT_8 + "note", NEW + "note"]);
});

// A case page's forms have the same field ids on every case.
test("another case forgets what was sent, so the same choices made there stay", () => {
  const onCase = "field-contact-new-";
  const chosen = [["withWhom", "client"], ["method", { value: "text" }]].map(([name, draft]) => [onCase + name, draft]);
  const drafts = new Map(chosen);
  const contacts = createSentContacts(drafts);
  contacts.sent(newForm, [{ id: `${onCase}withWhom`, value: "client" }, { id: `${onCase}method`, value: "text" }]);
  // As app.mjs does when the open case changes.
  drafts.clear();
  contacts.clear();
  for (const [id, draft] of chosen) {
    drafts.set(id, draft);
    contacts.typed(id, draft.value ?? draft);
  }
  assert.equal(contacts.landed(newForm), false);
  assert.deepEqual([...drafts], chosen);
});

test("another person's sign-in forgets what was sent", () => {
  const drafts = new Map([[NEW + "note", "Asked for the W-2"]]);
  const { contacts } = sentForm(drafts);
  contacts.clear();
  assert.equal(contacts.landed(newForm), false);
  assert.equal(drafts.size, 1);
});
