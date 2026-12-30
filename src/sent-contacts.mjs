// What was typed in a contact's form when it was sent, for a write that is sent
// again by Try again: the form is then emptied, but only when it still holds
// that and nothing else. Pure: the drafts are app.mjs's, by field id.

/** @param {Map<string, unknown>} drafts what every form holds until it is sent */
export function createSentContacts(drafts) {
  // A form's key (`contactFormKey`) -> its field ids, and their drafts then.
  const forms = new Map();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  return {
    sent(key, ids) {
      forms.set(key, { ids, then: new Map(ids.filter((id) => drafts.has(id)).map((id) => [id, drafts.get(id)])) });
    },
    /** The page itself dropped this field's draft: no change of the person's. */
    dropped(id) {
      for (const { then } of forms.values()) then.delete(id);
    },
    /** The contact landed by Try again. True when its form was emptied. */
    landed(key) {
      const form = forms.get(key);
      forms.delete(key);
      if (!form || !form.ids.every((id) => drafts.has(id) === form.then.has(id) && same(drafts.get(id), form.then.get(id)))) return false;
      for (const id of form.ids) drafts.delete(id);
      return true;
    },
    clear() {
      forms.clear();
    },
  };
}
