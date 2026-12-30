import test from "node:test";
import assert from "node:assert/strict";
import { createSentContacts } from "../src/sent-contacts.mjs";
import { contactFormKey } from "../src/contact-log.mjs";

const NEW = "field-chase-case-1-contact-new-";
const EDIT_7 = "field-chase-case-1-contact-edit-contact-7-";
const EDIT_8 = "field-chase-case-1-contact-edit-contact-8-";
const idsOf = (scope) => ["method", "withWhom", "contactedAt", "otherName", "note", "submit"].map((name) => scope + name);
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

test("a contact sent again by Try again empties its form when nothing in it changed", () => {
  const drafts = new Map([[NEW + "withWhom", "client"], [NEW + "note", "Asked for the W-2"], ["field-other", "kept"]]);
  const sent = createSentContacts(drafts);
  sent.sent(newForm, idsOf(NEW));
  assert.equal(sent.landed(newForm), true);
  assert.deepEqual([...drafts], [["field-other", "kept"]]);
  // Once: what is typed next is a new contact.
  drafts.set(NEW + "note", "Asked for the W-2");
  assert.equal(sent.landed(newForm), false);
  assert.equal(drafts.size, 2);
});

test("the choices a closed drawer drops are no change of the person's", () => {
  const drafts = new Map([[NEW + "withWhom", "client"], [NEW + "note", "Asked for the W-2"]]);
  const sent = createSentContacts(drafts);
  sent.sent(newForm, idsOf(NEW));
  drafts.delete(NEW + "withWhom");
  sent.dropped(NEW + "withWhom");
  assert.equal(sent.landed(newForm), true);
  assert.equal(drafts.size, 0);
});

test("a form changed since it was sent stays as it is, whole", () => {
  for (const [name, change] of [
    ["the note", (drafts) => drafts.set(NEW + "note", "Asked for the 1099 too")],
    ["the note emptied", (drafts) => drafts.set(NEW + "note", "")],
    ["the time", (drafts) => drafts.set(NEW + "contactedAt", { value: "2026-12-29T09:00" })],
    ["a choice", (drafts) => drafts.set(NEW + "withWhom", "spouse")],
    ["a choice put back", (drafts) => drafts.delete(NEW + "method")],
  ]) {
    const drafts = new Map([[NEW + "method", { value: "text" }], [NEW + "withWhom", "client"], [NEW + "note", "Asked for the W-2"]]);
    const sent = createSentContacts(drafts);
    sent.sent(newForm, idsOf(NEW));
    change(drafts);
    const before = [...drafts];
    assert.equal(sent.landed(newForm), false, name);
    assert.deepEqual([...drafts], before, name);
  }
});

test("a retried edit leaves another contact's open edit form alone", () => {
  const drafts = new Map([[EDIT_7 + "note", { value: "Left a voicemail" }], [EDIT_8 + "note", { value: "Not sent yet" }], [NEW + "note", "Nor this"]]);
  const sent = createSentContacts(drafts);
  sent.sent(edit7, idsOf(EDIT_7));
  assert.equal(sent.landed(edit7), true);
  assert.deepEqual([...drafts.keys()], [EDIT_8 + "note", NEW + "note"]);
});

test("another person's sign-in forgets what was sent", () => {
  const drafts = new Map([[NEW + "note", "Asked"]]);
  const sent = createSentContacts(drafts);
  sent.sent(newForm, idsOf(NEW));
  sent.clear();
  assert.equal(sent.landed(newForm), false);
  assert.equal(drafts.size, 1);
});
