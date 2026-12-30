// What a contact's form held when it was sent, for a contact that turns out to
// have landed without that form's own press (Try again, or a list that shows
// it): the form is then emptied, but only when it still holds the same values.
// Pure: the drafts are app.mjs's, by field id.

/** @param {Map<string, unknown>} drafts what every form holds until it is sent */
export function createSentContacts(drafts) {
  // A form's key (`contactFormKey`) -> its field ids: the value sent, and the
  // value typed or chosen since.
  const forms = new Map();
  return {
    /** @param {{id: string, value: string}[]} fields the form's, as it is sent */
    sent(key, fields) {
      forms.set(key, new Map(fields.map(({ id, value }) => [id, { sent: value, now: value }])));
    },
    typed(id, value) {
      for (const fields of forms.values()) if (fields.has(id)) fields.get(id).now = value;
    },
    /** The page itself dropped this field's draft: no change of the person's. */
    dropped(id) {
      for (const fields of forms.values()) if (fields.has(id)) fields.get(id).now = fields.get(id).sent;
    },
    /** The contact landed. True when its form was emptied. */
    landed(key) {
      const fields = forms.get(key);
      forms.delete(key);
      if (!fields || [...fields.values()].some(({ sent, now }) => sent !== now)) return false;
      for (const id of fields.keys()) drafts.delete(id);
      return true;
    },
    clear() {
      forms.clear();
    },
  };
}
