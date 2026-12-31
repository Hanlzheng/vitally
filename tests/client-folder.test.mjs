// The Client folder panel (change add-client-folder-link, design D7), read as
// the HTML string it is.
import test from "node:test";
import assert from "node:assert/strict";
import { clientFolderPanel, createClientFolderForm } from "../src/client-folder.mjs";

const LINK = "https://pcdc-example.sharepoint.com/:f:/s/clients/Ab12";
const NONE_YET = "No client folder link yet. Ask the office.";
const FINISHED = "This case is finished, so the client folder link isn't shown any more. Ask the office if you need it.";
const HIDDEN = "The preparer and reviewer can't see this link any more.";
const SHOWN = "The preparer and reviewer can see this link again.";

const record = (access, { url = null, stage = "preparing", shown = null, revision = null } = {}) => ({
  id: "case-a",
  stage,
  clientFolder: { access, url, revision, shownWhenFinished: shown },
});
const managed = (over = {}) => record("manage", { url: LINK, revision: 3, shown: false, ...over });
const words = (html) => html.replaceAll("&#39;", "'");
const anchors = (html) => html.match(/<a [^>]*>/g) ?? [];
const field = (html) => html.match(/<input [^>]*id="field-client-folder-url"[^>]*>/)?.[0];
const buttons = (html) => html.match(/<button [^>]*>/g) ?? [];

test("whoever may get the link opens it in a new tab, with nothing to change it on the Cases side", () => {
  for (const access of ["work", "view", "manage"]) {
    const html = clientFolderPanel(record(access, { url: LINK, stage: "accepted" }));
    assert.match(html, /<h2[^>]*>Client folder<\/h2>/);
    assert.equal(anchors(html).length, 1, access);
    const [link] = anchors(html);
    assert.ok(link.includes(`href="${LINK}"`));
    assert.match(link, /target="_blank"/);
    assert.match(link, /rel="noopener noreferrer"/);
    assert.match(html, /Open client folder<\/a>/);
    assert.doesNotMatch(html, /<form|<button|<input/, access);
  }
});

test("no link, a finished case, and nobody's panel", () => {
  for (const access of ["work", "view", "manage"]) {
    const html = clientFolderPanel(record(access));
    assert.ok(html.includes(NONE_YET), access);
    assert.doesNotMatch(html, /href|<form/);
  }
  for (const office of [false, true]) {
    const html = clientFolderPanel(record("finished", { stage: "accepted" }), { office });
    assert.ok(words(html).includes(FINISHED));
    assert.doesNotMatch(html, /href|<form|<button/);
    assert.equal(clientFolderPanel(record("none"), { office }), "");
    assert.equal(clientFolderPanel({ id: "case-a", stage: "preparing" }, { office }), "");
    assert.equal(clientFolderPanel(null, { office }), "");
  }
});

test("an Admin on the office page gets the form", () => {
  const html = clientFolderPanel(managed(), { office: true });
  assert.equal(anchors(html).length, 1);
  assert.match(html, /<form id="client-folder-form" class="staff-form"/);
  assert.match(html, /<label class="field" for="field-client-folder-url"><span>OneDrive folder link<\/span>/);
  assert.ok(field(html).includes(`value="${LINK}"`));
  // The browser neither keeps nor checks what is typed, and a long address is
  // never cut short in silence.
  assert.match(field(html), /autocomplete="off"/);
  assert.match(field(html), /spellcheck="false"/);
  assert.match(field(html), /type="text"/);
  assert.doesNotMatch(field(html), /maxlength|required/);
  assert.ok(words(html).includes("The case's preparer and reviewer can open this link."));
  assert.match(html, /<button type="submit"[^>]*>Save link<\/button>/);
  assert.match(html, /data-action="clear-client-folder"[^>]*>Clear link<\/button>/);
  assert.doesNotMatch(html, /show-client-folder/);

  const empty = clientFolderPanel(managed({ url: null, revision: 0 }), { office: true });
  assert.ok(field(empty).includes('value=""'));
  assert.equal(anchors(empty).length, 0);
  assert.match(empty, />Save link</);
  assert.doesNotMatch(empty, /clear-client-folder|No client folder link yet/);

  const viewer = clientFolderPanel(record("view", { url: LINK, shown: false }), { office: true });
  assert.equal(anchors(viewer).length, 1);
  assert.doesNotMatch(viewer, /<form|<button/);
});

test("showing a finished case's link again is offered only on a finished case with a link", () => {
  for (const stage of ["accepted", "closed"]) {
    const off = clientFolderPanel(managed({ stage }), { office: true });
    assert.ok(words(off).includes(HIDDEN));
    assert.match(off, /data-action="show-client-folder" data-shown="true"[^>]*>Show it to them again<\/button>/);
    assert.ok(!off.includes(SHOWN));
    const on = clientFolderPanel(managed({ stage, shown: true }), { office: true });
    assert.ok(on.includes(SHOWN));
    assert.match(on, /data-action="show-client-folder" data-shown="false"[^>]*>Stop showing it<\/button>/);
    assert.ok(!words(on).includes(HIDDEN));
    assert.doesNotMatch(clientFolderPanel(managed({ stage, url: null, shown: true }), { office: true }), /show-client-folder/);
  }
  for (const stage of ["review", "efiled", "on_hold"])
    assert.doesNotMatch(clientFolderPanel(managed({ stage, shown: true }), { office: true }), /show-client-folder/, stage);
});

test("an error stands beside the field, and busy turns the buttons off", () => {
  const error = "Paste a OneDrive or SharePoint folder link that starts with https://.";
  const html = clientFolderPanel(managed({ stage: "closed" }), { office: true, error });
  assert.match(field(html), /aria-invalid="true"/);
  const described = field(html).match(/aria-describedby="([^"]+)"/)[1].split(" ");
  for (const id of described) assert.ok(html.includes(`id="${id}"`), id);
  assert.ok(html.includes(`id="client-folder-error" role="alert">${error}</p>`));
  assert.ok(described.includes("client-folder-error"));
  assert.ok(buttons(html).every((tag) => !/ disabled/.test(tag)));

  const busy = clientFolderPanel(managed({ stage: "closed" }), { office: true, busy: true });
  assert.equal(buttons(busy).length, 3);
  assert.ok(buttons(busy).every((tag) => / disabled/.test(tag)));
  assert.doesNotMatch(field(busy), /disabled|aria-invalid/);
  assert.doesNotMatch(busy, /client-folder-error/);
});

test("an address is escaped, and only an https one becomes a link", () => {
  const html = clientFolderPanel(managed({ url: 'https://1drv.ms/f/a?x=1&y="><script>' }), { office: true });
  assert.equal((html.match(/https:\/\/1drv\.ms\/f\/a\?x=1&amp;y=&quot;&gt;&lt;script&gt;/g) ?? []).length, 2);
  assert.doesNotMatch(html, /<script/);
  for (const url of ["javascript:alert(1)", "http://1drv.ms/f/x"])
    for (const office of [false, true])
      assert.equal(anchors(clientFolderPanel(managed({ url }), { office })).length, 0, url);
  // Every link the database takes opens: any case, and every character it allows.
  for (const url of ["HTTPS://1DRV.MS/f/s!Ab12", "https://onedrive.live.com/?id=Ab12", "https://a.sharepoint.com/._~:/?#[]@!$&'()*+,;=%-"])
    assert.equal(anchors(clientFolderPanel(record("work", { url }))).length, 1, url);
});

// ---------------------------------------------------------------------------
// The form's typed text and its presses.
// ---------------------------------------------------------------------------
const FIELD = "field-client-folder-url";
const TYPED = "https://1drv.ms/f/s!Ab12";

function wired(answer = async () => true) {
  const log = [];
  const state = { savedCase: managed(), clientFolderError: null };
  const page = { visit: 1, state, log, formDrafts: new Map([["field-other", "half a note"]]) };
  page.form = createClientFolderForm({
    formDrafts: page.formDrafts,
    controller: {
      getState: () => page.state,
      clientFolderVisit: () => page.visit,
      beginClientFolderEdit: () => log.push("begin"),
      saveClientFolder: (url) => { log.push(["save", url]); return answer(page); },
      showClientFolder: (shown) => { log.push(["show", shown]); return answer(page); },
    },
    render: () => log.push("render"),
    notify: (...said) => log.push(["toast", ...said]),
    focusField: () => log.push("focus field"),
    keepKeyboard: () => log.push("keep keyboard"),
  });
  page.form.sync();
  page.form.typed({ value: TYPED, defaultValue: LINK });
  log.length = 0;
  return page;
}
const refused = (code) => Object.assign(new Error(code), { code });

test("typing keeps the text and the revision it began at", () => {
  const page = wired();
  page.form.typed({ value: `${TYPED}3`, defaultValue: LINK });
  assert.deepEqual(page.log, ["begin"]);
  assert.deepEqual(page.formDrafts.get(FIELD), { value: `${TYPED}3` });
  page.form.typed({ value: LINK, defaultValue: LINK });
  assert.equal(page.formDrafts.has(FIELD), false);
});

test("each landed press drops the typed link, and only that, and says what it did", async () => {
  for (const [press, sent, toast] of [
    [(form) => form.save(TYPED, "u1"), ["save", TYPED], "The client folder link is saved."],
    [(form) => form.save("  ", "u1"), ["save", ""], "The client folder link is cleared."],
    [(form) => form.clear("u1"), ["save", ""], "The client folder link is cleared."],
    [(form) => form.show(true, "u1"), ["show", true], "The preparer and reviewer can see the link again."],
    [(form) => form.show(false, "u1"), ["show", false], "The preparer and reviewer can't see the link any more."],
  ]) {
    const page = wired();
    await press(page.form);
    assert.deepEqual(page.log, [sent, "render", "keep keyboard", ["toast", "success", toast, "u1"]]);
    assert.deepEqual([...page.formDrafts.keys()], ["field-other"]);
  }
});

test("a blank field with no link sends nothing", async () => {
  const page = wired();
  page.state.savedCase = managed({ url: null });
  await page.form.save("  ", "u1");
  assert.deepEqual(page.log, []);
});

test("a press that was not sent keeps the typed link and says nothing", async () => {
  const page = wired(async () => null);
  await page.form.save(TYPED, "u1");
  assert.deepEqual(page.log, [["save", TYPED]]);
  assert.ok(page.formDrafts.has(FIELD));
});

test("a refused address keeps the typed link and takes the keyboard; a conflict drops it", async () => {
  const refusal = (code, error) => async (page) => {
    page.state.clientFolderError = error;
    throw refused(code);
  };
  const address = wired(refusal("VALIDATION", "Paste a link."));
  await assert.rejects(address.form.save(TYPED, "u1"), { code: "VALIDATION" });
  assert.deepEqual(address.log, [["save", TYPED], "focus field"]);
  assert.ok(address.formDrafts.has(FIELD));

  const conflict = wired(refusal("CONFLICT", "Someone else changed this link."));
  await assert.rejects(conflict.form.save(TYPED, "u1"), { code: "CONFLICT" });
  assert.deepEqual(conflict.log, [["save", TYPED], "render", "keep keyboard"]);
  assert.equal(conflict.formDrafts.has(FIELD), false);

  const offline = wired(refusal("OFFLINE", null));
  await assert.rejects(offline.form.save(TYPED, "u1"), { code: "OFFLINE" });
  assert.deepEqual(offline.log, [["save", TYPED], "keep keyboard"]);
  assert.ok(offline.formDrafts.has(FIELD));
});

test("an answer on a later visit leaves what is typed there", async () => {
  for (const code of [null, "CONFLICT", "VALIDATION"]) {
    const page = wired(async (now) => {
      now.visit += 1;
      now.form.sync();
      now.form.typed({ value: "typed on the new visit", defaultValue: LINK });
      if (code) throw refused(code);
      return true;
    });
    const press = page.form.save(TYPED, "u1");
    if (code) await assert.rejects(press, { code });
    else await press;
    assert.deepEqual(page.formDrafts.get(FIELD), { value: "typed on the new visit" });
    assert.ok(!page.log.some((entry) => ["render", "focus field", "keep keyboard"].includes(entry)));
  }
});

test("the typed link goes with its visit, and when the form leaves the page", () => {
  const redrawn = wired();
  redrawn.form.sync();
  assert.ok(redrawn.formDrafts.has(FIELD), "a redraw of the same visit keeps it");
  const left = wired();
  left.visit += 1;
  left.form.sync();
  assert.deepEqual([...left.formDrafts.keys()], ["field-other"]);
  for (const savedCase of [record("finished", { stage: "accepted" }), record("view", { url: LINK }), null]) {
    const page = wired();
    page.state.savedCase = savedCase;
    page.form.sync();
    assert.deepEqual([...page.formDrafts.keys()], ["field-other"]);
  }
});
