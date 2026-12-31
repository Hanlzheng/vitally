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
const WILL_SEE = "The preparer and reviewer will see a link you save here.";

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

  // Each press sends the revision it was drawn with.
  assert.match(html, /<form id="client-folder-form"[^>]* data-revision="3"/);
  assert.match(html, /<button [^>]*data-action="clear-client-folder"[^>]* data-revision="3"/);
  assert.match(empty, /<form id="client-folder-form"[^>]* data-revision="0"/);

  const viewer = clientFolderPanel(record("view", { url: LINK, shown: false }), { office: true });
  assert.equal(anchors(viewer).length, 1);
  assert.doesNotMatch(viewer, /<form|<button/);
});

test("showing a finished case's link again is offered only on a finished case with a link, and stopping it without one too", () => {
  for (const stage of ["accepted", "closed"]) {
    const off = clientFolderPanel(managed({ stage }), { office: true });
    assert.ok(words(off).includes(HIDDEN));
    assert.match(off, /data-action="show-client-folder" data-shown="true"[^>]*>Show it to them again<\/button>/);
    assert.ok(!off.includes(SHOWN));
    assert.match(off, /<button [^>]*data-action="show-client-folder"[^>]* data-revision="3"/);
    // Nobody but the office can open it here: the line below says who can.
    for (const html of [off, clientFolderPanel(managed({ stage, url: null }), { office: true, error: "No." })]) {
      assert.doesNotMatch(html, /can open this link|client-folder-note/);
      for (const id of (field(html).match(/aria-describedby="([^"]*)"/)?.[1] ?? "").split(" ").filter(Boolean))
        assert.ok(html.includes(`id="${id}"`), id);
    }
    const on = clientFolderPanel(managed({ stage, shown: true }), { office: true });
    assert.ok(on.includes(SHOWN));
    assert.match(on, /data-action="show-client-folder" data-shown="false"[^>]*>Stop showing it<\/button>/);
    assert.ok(!words(on).includes(HIDDEN));
    assert.ok(!on.includes(WILL_SEE));
    // Cleared while it was shown: a link saved later reaches the two at once,
    // so the page says so and can stop it.
    const cleared = clientFolderPanel(managed({ stage, url: null, shown: true }), { office: true });
    assert.ok(cleared.includes(WILL_SEE));
    assert.match(cleared, /<button [^>]*data-action="show-client-folder" data-shown="false" data-revision="3"[^>]*>Stop showing it<\/button>/);
    assert.ok(!cleared.includes(SHOWN));
    assert.doesNotMatch(cleared, /Show it to them again/);
    assert.doesNotMatch(clientFolderPanel(managed({ stage, url: null }), { office: true }), /client-folder-shown|show-client-folder/);
  }
  for (const stage of ["review", "efiled", "on_hold"])
    for (const url of [LINK, null])
      assert.doesNotMatch(clientFolderPanel(managed({ stage, url, shown: true }), { office: true }), /show-client-folder/, stage);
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

// The page as drawn at revision 3, with a link typed on it.
const box = (value, over = {}) => ({ value, defaultValue: LINK, form: { dataset: { revision: "3" } }, ...over });
const landedAt = (revision) => async () => ({ revision });

function wired(answer = landedAt(4), typed = TYPED) {
  const log = [];
  const page = { visit: 1, state: { savedCase: managed(), clientFolderError: null }, log, formDrafts: new Map([["field-other", "half a note"]]) };
  page.form = createClientFolderForm({
    formDrafts: page.formDrafts,
    controller: {
      getState: () => page.state,
      clientFolderVisit: () => page.visit,
      saveClientFolder: (url, revision) => { log.push(["save", url, revision]); return answer(page); },
      showClientFolder: (shown, revision) => { log.push(["show", shown, revision]); return answer(page); },
    },
    render: () => log.push("render"),
    notify: (...said) => log.push(["toast", ...said]),
    focusField: () => log.push("focus field"),
    keepKeyboard: () => log.push("keep keyboard"),
  });
  page.form.sync();
  if (typed !== null) page.form.typed(box(typed));
  page.draft = () => page.formDrafts.get(FIELD);
  return page;
}
const refused = (code) => Object.assign(new Error(code), { code });
// The link as another Admin left it, on screen.
const redraw = (page, over) => {
  page.state.savedCase = managed(over);
  page.form.sync();
};

test("typed text keeps the revision it began at, and loses it with the text", () => {
  const page = wired();
  assert.deepEqual(page.draft(), { value: TYPED, revision: 3 });
  // A newer link is drawn meanwhile: the text goes on from where it began.
  redraw(page, { url: "https://1drv.ms/f/new", revision: 4 });
  const later = { defaultValue: "https://1drv.ms/f/new", form: { dataset: { revision: "4" } } };
  page.form.typed(box(`${TYPED}3`, later));
  assert.deepEqual(page.draft(), { value: `${TYPED}3`, revision: 3 });
  // Undone, and typed again: a new edit.
  page.form.typed(box("https://1drv.ms/f/new", later));
  assert.equal(page.draft(), undefined);
  page.form.typed(box(TYPED, later));
  assert.deepEqual(page.draft(), { value: TYPED, revision: 4 });
});

test("text that equals the saved link is not unsaved", () => {
  const same = wired();
  redraw(same, { url: TYPED, revision: 4 });
  assert.deepEqual([...same.formDrafts.keys()], ["field-other"]);
  const emptied = wired(undefined, "");
  assert.deepEqual(emptied.draft(), { value: "", revision: 3 });
  redraw(emptied, { url: null, revision: 4 });
  assert.equal(emptied.draft(), undefined);
});

test("each landed press says what it did, and Save and Clear drop the link typed before them", async () => {
  for (const [typed, press, sent, toast] of [
    [TYPED, (form) => form.save(` ${TYPED} `, 9, "u1"), ["save", TYPED, 3], "The client folder link is saved."],
    ["  ", (form) => form.save("  ", 9, "u1"), ["save", "", 3], "The client folder link is cleared."],
    [TYPED, (form) => form.clear(9, "u1"), ["save", "", 3], "The client folder link is cleared."],
  ]) {
    const page = wired(undefined, typed);
    await press(page.form);
    assert.deepEqual(page.log, [sent, "render", "keep keyboard", ["toast", "success", toast, "u1"]]);
    assert.deepEqual([...page.formDrafts.keys()], ["field-other"]);
  }
});

test("showing or hiding the link keeps an unsent one, at the revision that landed", async () => {
  for (const [shown, toast] of [
    [true, "The preparer and reviewer can see the link again."],
    [false, "The preparer and reviewer can't see the link any more."],
  ]) {
    // Another Admin changed the link before the re-read: it is on screen at 5.
    const page = wired(async (now) => {
      redraw(now, { url: "https://1drv.ms/f/new", revision: 5 });
      return { revision: 4 };
    });
    await page.form.show(shown, 9, "u1");
    assert.deepEqual(page.log, [["show", shown, 3], "render", "keep keyboard", ["toast", "success", toast, "u1"]]);
    assert.deepEqual(page.draft(), { value: TYPED, revision: 4 });
  }
});

test("with nothing typed, a press sends the revision it was drawn with", async () => {
  for (const [press, sent] of [
    [(form) => form.save(LINK, 2, "u1"), ["save", LINK, 2]],
    [(form) => form.clear(2, "u1"), ["save", "", 2]],
    [(form) => form.show(true, 2, "u1"), ["show", true, 2]],
  ]) {
    const page = wired(undefined, null);
    await press(page.form);
    assert.deepEqual(page.log[0], sent);
    assert.equal(page.draft(), undefined);
  }
});

test("a link typed while a press is out stays, at the revision that landed", async () => {
  for (const press of [(form) => form.save(TYPED, 3, "u1"), (form) => form.clear(3, "u1"), (form) => form.show(true, 3, "u1")])
    for (const before of [TYPED, null]) {
      const page = wired(async (now) => {
        now.form.typed(box(`${TYPED}4`));
        return { revision: 4 };
      }, before);
      await press(page.form);
      assert.deepEqual(page.draft(), { value: `${TYPED}4`, revision: 4 });
    }
});

test("a blank field with no link is refused as a wrong address is, with the keyboard in the field", async () => {
  // The controller says it and sends nothing (controller.test.mjs).
  const page = wired(async (now) => {
    now.state.clientFolderError = "Paste a link.";
    throw refused("VALIDATION");
  }, null);
  page.state.savedCase = managed({ url: null });
  await assert.rejects(page.form.save("  ", 3, "u1"), { code: "VALIDATION" });
  assert.deepEqual(page.log, [["save", "", 3], "focus field"]);
});

test("a press that was not sent keeps the typed link and says nothing", async () => {
  const page = wired(async () => null);
  await page.form.save(TYPED, 3, "u1");
  assert.deepEqual(page.log, [["save", TYPED, 3]]);
  assert.deepEqual(page.draft(), { value: TYPED, revision: 3 });
});

test("a refused press keeps the typed link and its revision, until a conflict has shown the newest one", async () => {
  const refusal = (code, error) => async (page) => {
    page.state.clientFolderError = error;
    throw refused(code);
  };
  for (const [code, error, then, kept] of [
    ["VALIDATION", "Paste a link.", ["focus field"], true],
    ["CONFLICT", "Someone else changed this link.", ["render", "keep keyboard"], false],
    // Its re-read failed: the old link is still on screen.
    ["CONFLICT", null, ["keep keyboard"], true],
    ["OFFLINE", null, ["keep keyboard"], true],
  ])
    for (const press of [(form) => form.save(TYPED, 9, "u1"), (form) => form.show(true, 9, "u1")]) {
      const page = wired(refusal(code, error));
      await assert.rejects(press(page.form), { code });
      assert.deepEqual(page.log.slice(1), then, code);
      assert.deepEqual(page.draft(), kept ? { value: TYPED, revision: 3 } : undefined);
    }
});

test("an answer on a later visit leaves what is typed there", async () => {
  for (const code of [null, "CONFLICT", "VALIDATION"]) {
    const page = wired(async (now) => {
      now.visit += 1;
      now.form.sync();
      now.form.typed(box("typed on the new visit"));
      if (code) throw refused(code);
      return { revision: 4 };
    });
    const press = page.form.save(TYPED, 3, "u1");
    if (code) await assert.rejects(press, { code });
    else await press;
    assert.deepEqual(page.draft(), { value: "typed on the new visit", revision: 3 });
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
