import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  renderFeedItem,
  renderNotificationsPanel,
  renderPostUpdatePage,
  renderUpdatePreview,
  renderUpdatePeople,
  unpublishConfirm,
  deleteDraftConfirm,
  deleteUpdateConfirm,
  publishAgainConfirm,
  updateFormFromValues,
  UPDATE_TOASTS,
  saveToast,
  actionToast,
} from "../src/update-views.mjs";
import { emptyUpdateForm } from "../src/posted-updates.mjs";
import { staffScreen, dialog, DRAWERS } from "../src/views.mjs";
import { nowInput } from "../src/contact-log.mjs";
import { cleared } from "./support/clearance.mjs";

// Fictional people and updates only.
const NASTY = `Office <closed> & "early"`;
const NASTY_ESCAPED = "Office &lt;closed&gt; &amp; &quot;early&quot;";

const feedItem = (over = {}) => ({
  source: "posted_update",
  id: "u-1",
  kind: "irs_policy",
  title: "Sign this year's Volunteer Standards of Conduct",
  message: "Before your first shift, sign Form 13615.",
  irsLink: null,
  postedAt: "2025-12-02T15:00:00Z",
  postedByName: "Sam Rivera",
  edited: false,
  pinned: false,
  askConfirm: false,
  readAt: "2025-12-02T16:00:00Z",
  confirmedAt: null,
  ...over,
});

const row = (over = {}) => ({
  id: "r-1",
  kind: "irs_policy",
  title: "Sign this year's Volunteer Standards of Conduct",
  message: "Before your first shift, sign Form 13615.",
  irsLink: null,
  audience: "everyone",
  roles: [],
  keepTopUntil: null,
  askConfirm: true,
  status: "posted",
  createdAt: "2025-12-01T15:00:00Z",
  postedAt: "2025-12-02T15:00:00Z",
  postedByName: "Sam Rivera",
  editedAt: null,
  unpublishedAt: null,
  revision: 2,
  audienceSize: 8,
  readCount: 7,
  readTotal: 7,
  confirmedCount: 6,
  confirmedTotal: 6,
  people: [
    { personId: "p-1", name: "Mira Patel", readAt: "2025-12-02T16:00:00Z", confirmedAt: "2025-12-03T16:00:00Z" },
    { personId: "p-2", name: "Noor Haddad", readAt: null, confirmedAt: null },
  ],
  ...over,
});

const ADMIN = { id: "p-sam", name: "Sam Rivera", capabilities: ["admin", "followup"] };
const PREPARER = { id: "p-alex", name: "Alex Chen", capabilities: ["prepare"] };

const adminState = (over = {}) => ({
  principal: { userId: "u1", workspaceId: "w1", access: "staff", personId: "p-sam", personName: "Sam Rivera", clearance: cleared({ isAdmin: true }) },
  people: [ADMIN, PREPARER],
  cases: [],
  assistance: [],
  savedCase: null,
  screen: "office-updates",
  boardFilters: {},
  openPanels: [],
  draftAnswers: {},
  busy: false,
  error: null,
  retryable: false,
  lists: { cases: "ready", assistance: "ready", volunteers: "ready", updates: "ready", postedUpdates: "ready" },
  volunteers: [],
  volunteerFilters: { search: "", role: "all" },
  updates: [],
  updatesUnread: 0,
  notificationsOpen: false,
  postedUpdates: [row()],
  updateForm: emptyUpdateForm(),
  updateEditing: null,
  updateFormError: null,
  dialog: null,
  dialogContext: null,
  ...over,
});

const panelState = (over = {}) => adminState({ screen: "staff", dialog: "notifications", notificationsOpen: true, ...over });

// ---------------------------------------------------------------------------
// The Notifications panel
// ---------------------------------------------------------------------------

test("the panel is a drawer listed with the others", () => {
  assert.ok(DRAWERS.includes("notifications"));
  const html = dialog(panelState({ updates: [feedItem()] }));
  assert.match(html, /class="modal office-drawer"/);
  assert.match(html, /<h2 id="modal-title">Notifications<\/h2>/);
});

test("the panel lists the items in the order given", () => {
  const html = renderNotificationsPanel(
    panelState({ updates: [feedItem({ id: "b", title: "Second posted, pinned" }), feedItem({ id: "a", title: "First" })] }),
  );
  assert.ok(html.indexOf("Second posted, pinned") < html.indexOf("First"));
  assert.equal((html.match(/<article class="feed-item/g) ?? []).length, 2);
});

test("an unread item, or one waiting for confirmation, is highlighted", () => {
  assert.match(renderFeedItem(feedItem({ readAt: null })), /<article class="feed-item is-unread"/);
  assert.match(renderFeedItem(feedItem({ askConfirm: true, confirmedAt: null })), /<article class="feed-item is-unread"/);
  assert.match(renderFeedItem(feedItem()), /<article class="feed-item"/);
});

test("an item unread when the panel opened stays highlighted after it is marked read", () => {
  assert.match(renderFeedItem(feedItem(), { fresh: true }), /<article class="feed-item is-unread"/);
  const html = renderNotificationsPanel(
    panelState({ updates: [feedItem({ id: "a" }), feedItem({ id: "b" })], notificationsFresh: ["a"] }),
  );
  assert.match(html, /<article class="feed-item is-unread" data-update-id="a"/);
  assert.match(html, /<article class="feed-item" data-update-id="b"/);
});

test("the IRS link and I've read this sit in one row", () => {
  const html = renderFeedItem(feedItem({ irsLink: "https://www.irs.gov/x", askConfirm: true }));
  assert.match(html, /<div class="feed-actions"><a class="feed-link"[^]*data-action="confirm-update"[^]*<\/div><\/article>$/);
  assert.doesNotMatch(renderFeedItem(feedItem()), /feed-actions/);
});

test("I've read this shows only for an item that asks and is not confirmed; a confirmed one shows the date", () => {
  const asks = renderFeedItem(feedItem({ askConfirm: true }));
  assert.match(asks, /<button type="button" class="btn secondary feed-confirm" data-action="confirm-update" data-id="u-1"[^>]*>I&#39;ve read this<\/button>/);
  assert.doesNotMatch(renderFeedItem(feedItem({ askConfirm: false })), /I&#39;ve read this/);
  const done = renderFeedItem(feedItem({ askConfirm: true, confirmedAt: "2025-12-02T18:00:00Z" }));
  assert.doesNotMatch(done, /I&#39;ve read this/);
  assert.match(done, /Confirmed Dec 2/);
  assert.match(done, /id="feed-confirmed-u-1"/);
});

test("dates are New York calendar days", () => {
  // 03:00 UTC on Dec 3 is still Dec 2 in New York.
  const html = renderFeedItem(feedItem({ postedAt: "2025-12-03T03:00:00Z" }));
  assert.match(html, /Dec 2/);
});

test("an item shows its poster, type, title, message, date, Edited and Pinned", () => {
  const html = renderFeedItem(feedItem({ edited: true, pinned: true }));
  assert.match(html, /Sam Rivera/);
  assert.match(html, /IRS policy update/);
  assert.match(html, /Sign this year&#39;s Volunteer Standards of Conduct/);
  assert.match(html, /Before your first shift, sign Form 13615\./);
  assert.match(html, /Dec 2/);
  assert.match(html, />Edited</);
  assert.match(html, />Pinned</);
  const plain = renderFeedItem(feedItem());
  assert.doesNotMatch(plain, />Edited<|>Pinned</);
  assert.match(renderFeedItem(feedItem({ kind: "office_notice" })), /Office notice/);
});

test("the IRS link opens in a new tab without an opener", () => {
  const html = renderFeedItem(feedItem({ irsLink: "https://www.irs.gov/individuals/a?b=1&c=2" }));
  assert.match(html, /<a class="feed-link" href="https:\/\/www\.irs\.gov\/individuals\/a\?b=1&amp;c=2" target="_blank" rel="noopener">/);
  assert.doesNotMatch(renderFeedItem(feedItem()), /<a /);
  // The preview draws what is typed: anything but https is never a link.
  assert.doesNotMatch(renderUpdatePreview({ ...emptyUpdateForm(), irsLink: "javascript:alert(1)" }, {}), /<a |javascript/);
});

test("web addresses in a message are links, in the panel and in the preview, for both types", () => {
  const message = "Sign up at https://example.org/shifts.\n请看https://example.org/a。谢谢 <b>now</b> http://example.org";
  const wanted = (id) => {
    const link = (url, n) => `<a href="${url}" target="_blank" rel="noopener noreferrer" id="feed-message-${id}-${n}">${url}</a>`;
    return `<p class="feed-message">Sign up at ${link("https://example.org/shifts", 0)}.\n请看${link("https://example.org/a", 1)}。谢谢 &lt;b&gt;now&lt;/b&gt; http://example.org</p>`;
  };
  for (const kind of ["irs_policy", "office_notice"]) {
    assert.ok(renderFeedItem(feedItem({ kind, message })).includes(wanted("u-1")), kind);
    assert.ok(renderUpdatePreview({ ...emptyUpdateForm(), kind, message }, {}).includes(wanted("preview")), `${kind} preview`);
  }
  // A title is never linked.
  assert.doesNotMatch(renderFeedItem(feedItem({ title: "https://example.org/a" })), /<a /);
});

test("the panel ends with the footer and has no reply control", () => {
  const html = renderNotificationsPanel(panelState({ updates: [feedItem({ askConfirm: true })] }));
  assert.match(html, /Office admins relay IRS policy updates here\. Replies are turned off\./);
  assert.doesNotMatch(html, /<textarea|<input|<form|Reply/i);
});

test("an empty feed says No updates yet.", () => {
  const html = renderNotificationsPanel(panelState({ updates: [] }));
  assert.match(html, /No updates yet\./);
  assert.match(html, /Office admins relay IRS policy updates here/);
});

test("a failed refresh keeps the held items", () => {
  const html = renderNotificationsPanel(
    panelState({ updates: [feedItem()], lists: { updates: "failed" } }),
  );
  assert.match(html, /Sign this year&#39;s/);
  assert.match(html, /Couldn&#39;t refresh notifications\./);
});

test("a failed confirm is said inside the panel with Try again", () => {
  const html = dialog(
    panelState({ updates: [feedItem()], error: { code: "OFFLINE", message: "Network error." }, retryable: true }),
  );
  assert.match(html, /role="alert"/);
  assert.match(html, /data-action="retry-action"/);
});

// ---------------------------------------------------------------------------
// The Post an update page: the form
// ---------------------------------------------------------------------------

test("the page has its title alone, and the Post an update link is current", () => {
  const html = staffScreen(adminState());
  assert.match(html, /<h1>Post an update<\/h1>/);
  assert.doesNotMatch(html, /OFFICE · ADMIN|Post IRS policy updates and office notices/);
  assert.match(html, /data-action="open-post-update" aria-current="page"/);
});

test("the new form has every field and the two buttons", () => {
  const html = renderPostUpdatePage(adminState());
  assert.match(html, /<h2 id="update-form-title">New update<\/h2>/);
  assert.match(html, /<form id="update-form"/);
  for (const text of [
    "Type",
    "IRS policy update",
    "Rules and guidance from the IRS, summarized by the office",
    "Office notice",
    "Hours, closures, supplies, shift changes",
    "Title",
    "Message",
    "Plain language works best. Volunteers read this in the Notifications panel and cannot reply. Web addresses that start with https:// become links.</p>",
    "Link to the IRS source (optional)",
    "Who sees it",
    "All volunteers",
    "Chosen roles",
    "Keep at the top until",
    "Ask volunteers to confirm they have read it",
    "Adds an &quot;I&#39;ve read this&quot; button, and you can see who has confirmed.",
  ])
    assert.ok(html.includes(text), text);
  assert.match(html, /<button type="submit" class="btn text" name="intent" value="draft"[^>]*>Save draft<\/button>/);
  assert.match(html, /<button type="submit" class="btn primary" name="intent" value="post"[^>]*>(?:<svg[\s\S]*?<\/svg>)? ?Post update<\/button>/);
  assert.doesNotMatch(html, /Save changes|Ask everyone to read it again|cancel-update-edit/);
});

test("Post update comes before Save draft, and Enter still saves a draft", () => {
  for (const updateEditing of [null, { id: "r-1", revision: 1, status: "draft" }]) {
    const html = renderPostUpdatePage(adminState({ updateEditing }));
    assert.ok(html.indexOf("Post update</button>") < html.indexOf(">Save draft</button>"));
    // Enter in a field presses the form's first submit button: one out of
    // sight that saves a draft, so nothing is posted by accident. It is
    // rendered, because some versions of Safari pass over one that isn't.
    // The two in sight have ids, so a redraw never looks for that one.
    assert.match(html, /value="post" id="update-post"[\s\S]*value="draft" id="update-draft"/);
    const [first] = html.match(/<button type="submit"[^>]*>/);
    assert.match(first, /class="sr-only" name="intent" value="draft" tabindex="-1" aria-hidden="true">$/);
    assert.doesNotMatch(first, / hidden| id=/);
    // While a save runs Enter submits nothing.
    const busy = renderPostUpdatePage(adminState({ updateEditing, busy: true }));
    const submits = busy.match(/<button type="submit"[^>]*>/g);
    assert.equal(submits.length, 3);
    for (const submit of submits) assert.match(submit, / disabled>$/);
  }
  for (const status of ["posted", "unpublished"])
    assert.equal(renderPostUpdatePage(adminState({ updateEditing: { id: "r-1", revision: 2, status } })).match(/type="submit"/g).length, 1, status);
});

test("the choices have no box around them, and Type is still a named group", () => {
  const html = renderPostUpdatePage(adminState());
  assert.match(html, /<fieldset class="update-group"><legend>Type<\/legend>/);
  assert.doesNotMatch(html, /update-choice"|update-check"/);
});

test("the link field shows only for an IRS policy update", () => {
  const irs = renderPostUpdatePage(adminState());
  assert.match(irs, /<div id="update-link-field">/);
  const office = renderPostUpdatePage(adminState({ updateForm: { ...emptyUpdateForm(), kind: "office_notice" } }));
  assert.match(office, /<div id="update-link-field" hidden>/);
});

test("the role checkboxes show only for Chosen roles", () => {
  const everyone = renderPostUpdatePage(adminState());
  assert.match(everyone, /<div class="update-options" id="update-roles" hidden>/);
  const chosen = renderPostUpdatePage(
    adminState({ updateForm: { ...emptyUpdateForm(), audience: "roles", roles: ["reviewer"] } }),
  );
  assert.match(chosen, /<div class="update-options" id="update-roles">/);
  for (const role of ["Greeter", "Intaker", "Preparer", "Reviewer", "Admin"]) assert.ok(chosen.includes(`<span>${role}</span>`), role);
  assert.match(chosen, /id="update-role-reviewer" name="roles" value="reviewer" checked/);
  assert.doesNotMatch(chosen, /id="update-role-preparer" name="roles" value="preparer" checked/);
});

test("editing a posted update offers Ask everyone to read it again, Save changes and Cancel", () => {
  const html = renderPostUpdatePage(
    adminState({ updateForm: { ...emptyUpdateForm(), title: "x", askAgain: false }, updateEditing: { id: "r-1", revision: 2, status: "posted" } }),
  );
  assert.match(html, /<h2 id="update-form-title">Edit update<\/h2>/);
  assert.match(html, /Ask everyone to read it again/);
  assert.match(html, /Clears every read and confirmation, so everyone sees it as new\./);
  assert.match(html, /<button type="submit" class="btn primary" name="intent" value="post"[^>]*>Save changes<\/button>/);
  assert.doesNotMatch(html, />Save draft<|Post update<\/button>/);
  assert.match(html, /data-action="cancel-update-edit"[^>]*>Cancel<\/button>/);
});

test("editing an unpublished update says it stays unpublished, offers Save changes and Cancel, and no ask-again box", () => {
  const html = renderPostUpdatePage(
    adminState({
      updateForm: { ...emptyUpdateForm(), title: "x", askAgain: true },
      updateEditing: { id: "r-1", revision: 3, status: "unpublished" },
    }),
  );
  assert.match(html, /<h2 id="update-form-title">Edit update<\/h2>/);
  assert.match(
    html,
    /<p class="notice amber" role="note" id="update-unpublished-note">[\s\S]*?This update is unpublished\. Saving changes keeps it unpublished: volunteers don&#39;t see it, and it doesn&#39;t come back to their feed\. To send it out, use Publish again in the table\.<\/span><\/p>/,
  );
  assert.match(html, /<button type="submit" class="btn primary" name="intent" value="post"[^>]*>Save changes<\/button>/);
  assert.doesNotMatch(html, /Ask everyone to read it again|update-ask-again|>Save draft<|Post update<\/button>/);
  assert.match(html, /data-action="cancel-update-edit"[^>]*>Cancel<\/button>/);
  // Editing anything else has no such note.
  const posted = renderPostUpdatePage(adminState({ updateEditing: { id: "r-1", revision: 2, status: "posted" } }));
  assert.doesNotMatch(posted, /update-unpublished-note/);
});

test("after a save conflict the form keeps the typed text and shows the other admin's title and message", () => {
  const html = renderPostUpdatePage(
    adminState({
      updateForm: { ...emptyUpdateForm(), title: "My title", message: "My message" },
      updateEditing: {
        id: "r-1",
        revision: 4,
        status: "posted",
        conflict: { title: "Their <title>", message: "Line one\nLine two" },
      },
    }),
  );
  assert.match(
    html,
    /<div class="notice amber update-conflict" role="alert" id="update-conflict-note">[\s\S]*?<strong>Another admin changed this update\.<\/strong> Your text is still in the form\. Saving again replaces their version with yours; Cancel keeps theirs\.<\/p>/,
  );
  assert.match(html, /<p class="update-conflict-title"><span>Their title:<\/span> Their &lt;title&gt;<\/p>/);
  assert.match(html, /<p class="update-conflict-message"><span>Their message:<\/span> Line one\nLine two<\/p>/);
  assert.match(html, /id="update-title"[^>]*value="My title"/);
  assert.match(html, />My message<\/textarea>/);
  assert.match(html, /data-action="cancel-update-edit"[^>]*>Cancel<\/button>/);
  // It didn't go live meanwhile, so nothing says it did.
  assert.doesNotMatch(html, /It is posted now/);
  // No conflict, no note.
  const plain = renderPostUpdatePage(adminState({ updateEditing: { id: "r-1", revision: 3, status: "posted" } }));
  assert.doesNotMatch(plain, /update-conflict-note/);
});

test("the conflict note says when saving now shows the changes to volunteers", () => {
  const html = renderPostUpdatePage(
    adminState({
      updateEditing: { id: "r-1", revision: 4, status: "posted", conflict: { title: "T", message: "M", nowPosted: true } },
    }),
  );
  assert.match(html, /Cancel keeps theirs\. It is posted now, so saving shows your changes to volunteers\.<\/p>/);
});

test("editing a draft keeps Save draft and Post update, with Cancel, and no ask-again box", () => {
  const html = renderPostUpdatePage(adminState({ updateEditing: { id: "r-1", revision: 1, status: "draft" } }));
  assert.match(html, /Edit update/);
  assert.match(html, />Save draft</);
  assert.match(html, /Post update<\/button>/);
  assert.match(html, /cancel-update-edit/);
  assert.doesNotMatch(html, /Ask everyone to read it again|Save changes/);
});

test("field errors show next to their fields", () => {
  const html = renderPostUpdatePage(
    adminState({
      updateFormError: {
        title: "Enter a title of up to 120 characters.",
        message: "Enter a message of up to 2000 characters.",
        irsLink: "Use an https link on irs.gov.",
        roles: "Choose at least one role.",
        kind: "Choose a type.",
        form: "Please check the update and try again.",
      },
      updateForm: { ...emptyUpdateForm(), audience: "roles" },
    }),
  );
  assert.match(html, /id="update-title"[^>]*aria-invalid="true"[^>]*aria-describedby="update-title-error"/);
  assert.match(html, /<p class="field-error" id="update-title-error">Enter a title of up to 120 characters\.<\/p>/);
  assert.match(html, /<p class="field-error" id="update-message-error">Enter a message of up to 2000 characters\.<\/p>/);
  assert.match(html, /<p class="field-error" id="update-irsLink-error">Use an https link on irs\.gov\.<\/p>/);
  assert.match(html, /<p class="field-error" id="update-roles-error">Choose at least one role\.<\/p>/);
  assert.match(html, /<p class="field-error" id="update-kind-error">Choose a type\.<\/p>/);
  assert.match(html, /Please check the update and try again\./);
  // Each error comes right after its field.
  assert.ok(html.indexOf('id="update-title"') < html.indexOf('id="update-title-error"'));
  assert.ok(html.indexOf('id="update-title-error"') < html.indexOf('id="update-message"'));
  assert.ok(html.indexOf('id="update-irs-link"') < html.indexOf('id="update-irsLink-error"'));
  assert.ok(html.indexOf('id="update-irsLink-error"') < html.indexOf('id="update-keep"'));
});

test("the date input cannot go before today in New York", () => {
  const today = nowInput().slice(0, 10);
  const html = renderPostUpdatePage(adminState());
  assert.match(html, new RegExp(`<input type="date" id="update-keep" name="keepTopUntil" value="" min="${today}"`));
  // An edited update kept since a past day can still be saved as it is.
  const past = renderPostUpdatePage(adminState({ updateForm: { ...emptyUpdateForm(), keepTopUntil: "2020-01-02" } }));
  assert.match(past, /value="2020-01-02" min="2020-01-02"/);
});

test("the form holds what was typed", () => {
  const html = renderPostUpdatePage(
    adminState({ updateForm: { ...emptyUpdateForm(), kind: "office_notice", title: "Closed Friday", message: "Line one\nLine two", askConfirm: true } }),
  );
  assert.match(html, /id="update-kind-office_notice" name="kind" value="office_notice" checked/);
  assert.match(html, /id="update-title" name="title"[^>]*value="Closed Friday"/);
  assert.match(html, /<textarea id="update-message"[^>]*>Line one\nLine two<\/textarea>/);
  assert.match(html, /id="update-ask-confirm" name="askConfirm" checked/);
});

test("the form's values read back into the form shape", () => {
  const values = (entries) => ({
    get: (key) => entries.find(([k]) => k === key)?.[1] ?? null,
    getAll: (key) => entries.filter(([k]) => k === key).map(([, v]) => v),
  });
  assert.deepEqual(
    updateFormFromValues(values([["kind", "irs_policy"], ["title", " T "], ["message", "M"], ["irsLink", "https://irs.gov"], ["audience", "roles"], ["roles", "reviewer"], ["roles", "greeter"], ["keepTopUntil", "2030-01-01"], ["askConfirm", "on"]])),
    { kind: "irs_policy", title: " T ", message: "M", irsLink: "https://irs.gov", audience: "roles", roles: ["reviewer", "greeter"], keepTopUntil: "2030-01-01", askConfirm: true },
  );
  // A hidden link is not sent with an office notice; the box keeps it.
  const office = updateFormFromValues(values([["kind", "office_notice"], ["irsLink", "https://irs.gov"]]), { editing: true });
  assert.equal(office.irsLink, "");
  assert.equal(office.askConfirm, false);
  assert.equal(office.askAgain, false);
  assert.equal(office.audience, "everyone");
  assert.equal(updateFormFromValues(values([["askAgain", "on"]]), { editing: true }).askAgain, true);
  assert.equal("askAgain" in updateFormFromValues(values([["askAgain", "on"]])), false);
});

// ---------------------------------------------------------------------------
// The preview and the table
// ---------------------------------------------------------------------------

test("the preview shows the form's title and the Shown to line", () => {
  const html = renderPostUpdatePage(
    adminState({ updateForm: { ...emptyUpdateForm(), title: "Bring your badge", message: "See you Saturday." } }),
  );
  assert.match(html, /<h2 id="update-preview-title">Preview <small>as volunteers see it<\/small><\/h2>/);
  assert.match(html, /<div class="update-preview" id="update-preview"[^>]*>[\s\S]*Bring your badge[\s\S]*See you Saturday\./);
  assert.match(html, /Shown to: All volunteers</);
  const asks = renderUpdatePreview({ ...emptyUpdateForm(), audience: "roles", roles: ["admin", "greeter", "reviewer"], askConfirm: true }, { posterName: "Sam" });
  assert.match(asks, /Shown to: Greeters, Reviewers and Admins · asks them to confirm</);
  assert.match(asks, /I&#39;ve read this/);
  assert.doesNotMatch(asks, /data-action="confirm-update"/, "the preview's button does nothing");
  assert.match(asks, /Sam/);
});

test("the preview hides the link of an office notice", () => {
  const html = renderUpdatePreview({ ...emptyUpdateForm(), kind: "office_notice", irsLink: "https://www.irs.gov/x" }, {});
  assert.doesNotMatch(html, /feed-link/);
  assert.match(renderUpdatePreview({ ...emptyUpdateForm(), irsLink: "https://www.irs.gov/x" }, {}), /feed-link/);
});

const rowsOf = (html) => html.split('<tr class="update-row"').slice(1).map((part) => part.split("</tr>")[0]);

test("the table has its columns, counts with bars, and the footnote", () => {
  const html = renderPostUpdatePage(adminState());
  assert.match(html, /<h2 id="posted-updates-title" tabindex="-1">Posted updates<\/h2>/);
  const headers = [...html.matchAll(/<th scope="col">([^<]*)<\/th>/g)].map((m) => m[1]);
  assert.deepEqual(headers, ["Update", "Type", "Posted", "Audience", "Read", "Confirmed", "Actions"]);
  const [one] = rowsOf(html);
  assert.match(one, /IRS policy/);
  assert.match(one, /Dec 2/);
  assert.match(one, /All volunteers/);
  assert.match(one, /data-action="open-update-people" data-id="r-1" aria-label="7 of 8 read"[^>]*>7\/8 <meter min="0" max="8" value="7"/);
  assert.match(one, /aria-label="6 of 8 confirmed"[^>]*>6\/8 <meter/);
  assert.match(html, /Read means the person opened their Notifications panel while the update was in it\. For updates that matter, use “Ask volunteers to confirm they have read it” and check Confirmed\./);
});

test("each cell carries its field name for the short lines", () => {
  const [one] = rowsOf(renderPostUpdatePage(adminState()));
  assert.deepEqual([...one.matchAll(/<td[^>]* data-label="([^"]*)"/g)].map((m) => m[1]), ["Type", "Posted", "Audience", "Read", "Confirmed"]);
});

test("Not asked when the update does not ask for confirmation", () => {
  const [one] = rowsOf(renderPostUpdatePage(adminState({ postedUpdates: [row({ askConfirm: false, kind: "office_notice", audience: "roles", roles: ["preparer", "reviewer"] })] })));
  assert.match(one, /Not asked/);
  assert.match(one, /Office/);
  assert.match(one, /Preparers and Reviewers/);
  assert.doesNotMatch(one, /confirmed"/);
});

test("each status has its own actions", () => {
  const html = renderPostUpdatePage(
    adminState({
      postedUpdates: [
        row({ id: "posted" }),
        row({ id: "draft", status: "draft", postedAt: null, postedByName: null, readCount: 0, confirmedCount: 0 }),
        row({ id: "gone", status: "unpublished", unpublishedAt: "2025-12-04T15:00:00Z" }),
      ],
    }),
  );
  const [posted, draft, gone] = rowsOf(html);
  const actions = (part) => [...part.matchAll(/data-action="((?:edit|post|open)-[a-z-]+)" data-id="[^"]+"/g)].map((m) => m[1]).filter((a) => a !== "open-update-people");
  assert.deepEqual(actions(posted), ["edit-update", "open-unpublish-update", "open-delete-update"]);
  assert.deepEqual(actions(draft), ["edit-update", "post-draft", "open-delete-update"]);
  assert.deepEqual(actions(gone), ["edit-update", "open-publish-update", "open-delete-update"]);
  assert.match(posted, />Edit<\/button>/);
  assert.match(posted, />Unpublish<\/button>/);
  assert.match(posted, />Delete<\/button>/);
  assert.match(gone, />Publish again<\/button>/);
  assert.match(gone, />Delete<\/button>/);
  assert.match(draft, />Post<\/button>/);
  // Post opens no dialog, so its button carries the revision on screen.
  assert.match(draft, /data-action="post-draft" data-id="draft" data-revision="2"/);
  assert.match(draft, />Delete<\/button>/);
  assert.match(draft, /<span class="update-status draft">Draft<\/span>/);
  assert.match(gone, /<span class="update-status unpublished">Unpublished<\/span>/);
});

test("the table's empty, loading and failed states", () => {
  assert.match(renderPostUpdatePage(adminState({ postedUpdates: [] })), /No updates yet\. Posted updates and drafts appear here\./);
  assert.match(renderPostUpdatePage(adminState({ postedUpdates: [], lists: { postedUpdates: "loading" } })), /role="status"/);
  assert.match(renderPostUpdatePage(adminState({ postedUpdates: [], lists: { postedUpdates: "failed" } })), /couldn&#39;t load/);
});

test("the who dialog lists every audience member with dates or Not yet", () => {
  const html = dialog(adminState({ dialog: "update-people", dialogContext: { updateId: "r-1" } }));
  assert.match(html, /<h2 id="modal-title">Who has read “Sign this year&#39;s Volunteer Standards of Conduct”<\/h2>/);
  const body = renderUpdatePeople(row());
  const headers = [...body.matchAll(/<th scope="col">([^<]*)<\/th>/g)].map((m) => m[1]);
  assert.deepEqual(headers, ["Name", "Read", "Confirmed"]);
  assert.match(body, /Mira Patel<\/th><td>Dec 2<\/td><td>Dec 3<\/td>/);
  assert.match(body, /Noor Haddad<\/th><td>Not yet<\/td><td>Not yet<\/td>/);
  assert.match(renderUpdatePeople(row({ askConfirm: false })), /Noor Haddad<\/th><td>Not yet<\/td><td>Not asked<\/td>/);
});

test("the confirms name the update and send nothing until confirmed", () => {
  const unpublish = unpublishConfirm(row());
  assert.match(unpublish, /<p>Unpublish “Sign this year&#39;s Volunteer Standards of Conduct”\?<\/p>/);
  assert.match(
    unpublish,
    /Volunteers will no longer see it\. It stays in your table with its counts\. Some may already have read it: to fix a mistake, such as a client&#39;s name, use Edit, before or after you unpublish\./,
  );
  assert.match(unpublish, /data-action="confirm-unpublish-update" data-id="r-1"[^>]*>Unpublish<\/button>/);
  assert.match(unpublish, /data-action="close-dialog"[^>]*>Keep it<\/button>/);
  const del = deleteDraftConfirm(row({ status: "draft" }));
  assert.match(del, /<p>Delete the draft “Sign this year&#39;s Volunteer Standards of Conduct”\?<\/p>/);
  assert.match(del, /Nobody has seen it\. This can&#39;t be undone\./);
  assert.match(del, /data-action="confirm-delete-update" data-id="r-1"[^>]*>Delete draft<\/button>/);
  assert.match(del, />Keep it<\/button>/);
  // Busy: the confirm waits.
  assert.match(unpublishConfirm(row(), { busy: true }), /data-action="confirm-unpublish-update" data-id="r-1" disabled/);
});

const LEFT_ROSTER = "This includes anyone who has left the roster, so it can be higher than the table&#39;s count.";

test("Delete says how many read and confirmed, everyone counted", () => {
  const html = deleteUpdateConfirm(row({ readCount: 2, readTotal: 7, confirmedCount: 1, confirmedTotal: 6 }));
  assert.match(html, /<p>Delete “Sign this year&#39;s Volunteer Standards of Conduct”\?<\/p>/);
  // The whole note, in order.
  assert.ok(
    html.includes(
      `<p>7 people have read it and 6 have confirmed it. ${LEFT_ROSTER} Deleting removes it for good, with every read and confirmation. This can&#39;t be undone. If PCDC should keep a record of it, use Unpublish instead: volunteers no longer see it, and it stays in your table.</p>`,
    ),
    html,
  );
  assert.match(html, /data-action="confirm-delete-update" data-id="r-1"[^>]*>Delete update<\/button>/);
  assert.match(html, /data-action="close-dialog"[^>]*>Keep it<\/button>/);
  const counts = [
    [{ readTotal: 0, confirmedTotal: 0 }, "Nobody has read it yet."],
    [{ readTotal: 0, confirmedTotal: 0, askConfirm: false }, "Nobody has read it yet."],
    [{ readTotal: 1, confirmedTotal: 0, askConfirm: false }, "1 person has read it."],
    [{ readTotal: 7, confirmedTotal: 0, askConfirm: false }, "7 people have read it."],
    [{ readTotal: 7, confirmedTotal: 1 }, "7 people have read it and 1 has confirmed it."],
    [{ readTotal: 7, confirmedTotal: 0 }, "7 people have read it and nobody has confirmed it."],
    [{ readTotal: 1, confirmedTotal: 1 }, "1 person has read it and 1 has confirmed it."],
    // Asked once, not any more: the confirmations are still removed.
    [{ readTotal: 7, confirmedTotal: 6, askConfirm: false }, "7 people have read it and 6 have confirmed it."],
  ];
  for (const [over, sentence] of counts) {
    const said = deleteUpdateConfirm(row(over));
    const next = over.readTotal ? ` ${LEFT_ROSTER} Deleting` : " Deleting";
    assert.ok(said.includes(`<p>${sentence}${next} removes it for good`), sentence);
    assert.equal(said.includes("left the roster"), over.readTotal > 0, sentence);
  }
  // An unpublished one is already out of the feed.
  const gone = dialog(
    adminState({ dialog: "delete-update", dialogContext: { updateId: "r-1", revision: 2 }, postedUpdates: [row({ status: "unpublished" })] }),
  );
  assert.match(gone, /<h2 id="modal-title">Delete this update\?<\/h2>/);
  assert.match(gone, /If PCDC should keep a record of it, keep it unpublished: volunteers don&#39;t see it, and it stays in your table\.<\/p>/);
  assert.doesNotMatch(gone, /use Unpublish instead/);
  // A draft keeps its own words.
  const draft = dialog(
    adminState({ dialog: "delete-update", dialogContext: { updateId: "r-1", revision: 2 }, postedUpdates: [row({ status: "draft" })] }),
  );
  assert.match(draft, /<h2 id="modal-title">Delete this draft\?<\/h2>/);
  assert.match(draft, />Delete draft<\/button>/);
  // Busy: the confirm waits.
  assert.match(deleteUpdateConfirm(row(), { busy: true }), /data-action="confirm-delete-update" data-id="r-1" disabled/);
});

test("Publish again says who gets it and what is cleared", () => {
  const html = dialog(
    adminState({ dialog: "publish-update", dialogContext: { updateId: "r-1", revision: 2 }, postedUpdates: [row({ status: "unpublished" })] }),
  );
  assert.match(html, /<span class="overline">OFFICE · ADMIN<\/span><h2 id="modal-title">Publish this update again\?<\/h2>/);
  assert.match(html, /<p>Publish “Sign this year&#39;s Volunteer Standards of Conduct” again\?<\/p>/);
  assert.match(
    html,
    /<p>It goes to all volunteers as a new update, with today&#39;s date and your name\. Its reads and confirmations are cleared, which can&#39;t be undone\.<\/p>/,
  );
  assert.match(html, /data-action="confirm-publish-update" data-id="r-1"[^>]*>Publish again<\/button>/);
  assert.match(html, /data-action="close-dialog"[^>]*>Not now<\/button>/);
  const gone = (over) => publishAgainConfirm(row({ status: "unpublished", ...over }));
  assert.match(gone({ audience: "roles", roles: ["reviewer", "preparer"] }), /It goes to Preparers and Reviewers as a new update/);
  // A calendar day, never the day before it in New York.
  assert.match(
    gone({ keepTopUntil: "2025-12-02" }),
    /which can&#39;t be undone\. Its “keep at the top until” date \(Dec 2\) has passed, so it won&#39;t be pinned\. To pin it, choose Not now and change the date with Edit\.<\/p>/,
  );
  // Its last day is still pinned.
  for (const keepTopUntil of ["2099-12-02", nowInput().slice(0, 10), null])
    assert.doesNotMatch(gone({ keepTopUntil }), /won&#39;t be pinned/, String(keepTopUntil));
  assert.match(publishAgainConfirm(row(), { busy: true }), /data-action="confirm-publish-update" data-id="r-1" disabled/);
});

test("Publish again waits for an open edit", () => {
  const open = (id) =>
    dialog(
      adminState({
        dialog: "publish-update",
        dialogContext: { updateId: "r-1", revision: 2 },
        postedUpdates: [row({ status: "unpublished" })],
        updateEditing: { id, revision: 2, status: "unpublished" },
      }),
    );
  const own = open("r-1");
  assert.match(own, /You&#39;re editing this update\. Save your changes or press Cancel in the form, then publish it again\./);
  assert.match(own, /data-action="close-dialog"[^>]*>Close<\/button>/);
  assert.doesNotMatch(own, /confirm-publish-update|Not now/);
  assert.match(open("r-2"), /confirm-publish-update/);
});

test("a confirmation whose update changed offers nothing", () => {
  const changed = (name, over, revision) =>
    dialog(adminState({ dialog: name, dialogContext: { updateId: "r-1", revision }, postedUpdates: [row(over)] }));
  for (const [name, html] of [
    ["publish-update", changed("publish-update", { status: "unpublished", revision: 3 }, 2)],
    ["delete-update", changed("delete-update", { revision: 3 }, 2)],
    // Opened to delete a draft that another admin has posted since.
    ["delete-update", changed("delete-update", { status: "posted", revision: 2 }, 1)],
    ["unpublish-update", changed("unpublish-update", { revision: 3 }, 2)],
  ]) {
    assert.match(html, /This update changed while this was open\. Close this and check the table\./, name);
    assert.match(html, /data-action="close-dialog"[^>]*>Close<\/button>/, name);
    assert.doesNotMatch(html, /confirm-(unpublish|publish|delete)-update/, name);
  }
});

test("a confirmation doesn't call this window's own action a change while it runs", () => {
  for (const [name, action, status] of [
    ["publish-update", "confirm-publish-update", "posted"],
    ["unpublish-update", "confirm-unpublish-update", "unpublished"],
    ["delete-update", "confirm-delete-update", "posted"],
  ]) {
    const html = dialog(
      adminState({ dialog: name, dialogContext: { updateId: "r-1", revision: 2 }, postedUpdates: [row({ status, revision: 3 })], busy: true }),
    );
    assert.doesNotMatch(html, /This update changed while this was open/, name);
    assert.match(html, new RegExp(`data-action="${action}" data-id="r-1" disabled`), name);
  }
});

test("a confirm or who dialog for an update no longer in the table says so", () => {
  for (const name of ["unpublish-update", "publish-update", "delete-update", "update-people"]) {
    const html = dialog(adminState({ dialog: name, dialogContext: { updateId: "missing" }, postedUpdates: [] }));
    assert.match(html, /This update is no longer in the table\./, name);
    assert.doesNotMatch(html, /confirm-(unpublish|publish|delete)-update/, name);
  }
});

// ---------------------------------------------------------------------------
// Review Focus 5: HTML and quotes in a title show as text everywhere
// ---------------------------------------------------------------------------

test("a title with HTML and quotes is escaped in the panel, preview, table, who dialog and every confirm", () => {
  const raw = /Office <closed>|"early"/;
  const panel = dialog(panelState({ updates: [feedItem({ title: NASTY, message: NASTY, postedByName: NASTY, irsLink: `https://www.irs.gov/"x"` })] }));
  const preview = renderUpdatePreview({ ...emptyUpdateForm(), title: NASTY, message: NASTY }, { posterName: NASTY });
  const page = staffScreen(adminState({ postedUpdates: [row({ title: NASTY })], updateForm: { ...emptyUpdateForm(), title: NASTY } }));
  const who = dialog(adminState({ dialog: "update-people", dialogContext: { updateId: "r-1" }, postedUpdates: [row({ title: NASTY, people: [{ personId: "p", name: NASTY, readAt: null, confirmedAt: null }] })] }));
  const unpublish = dialog(adminState({ dialog: "unpublish-update", dialogContext: { updateId: "r-1" }, postedUpdates: [row({ title: NASTY })] }));
  const del = dialog(adminState({ dialog: "delete-update", dialogContext: { updateId: "r-1" }, postedUpdates: [row({ title: NASTY, status: "draft" })] }));
  const publish = dialog(adminState({ dialog: "publish-update", dialogContext: { updateId: "r-1" }, postedUpdates: [row({ title: NASTY, status: "unpublished" })] }));
  const delPosted = dialog(adminState({ dialog: "delete-update", dialogContext: { updateId: "r-1" }, postedUpdates: [row({ title: NASTY })] }));
  for (const [name, html] of Object.entries({ panel, preview, page, who, unpublish, del, publish, delPosted })) {
    assert.doesNotMatch(html, raw, name);
    assert.ok(html.includes(NASTY_ESCAPED), name);
  }
  assert.ok(page.includes(`value="${NASTY_ESCAPED}"`), "the title box");
  assert.ok(page.includes(`aria-label="Edit “${NASTY_ESCAPED}”"`), "a row action's name");
});

// ---------------------------------------------------------------------------
// Toasts
// ---------------------------------------------------------------------------

test("the toasts follow what was saved or done", () => {
  assert.deepEqual(UPDATE_TOASTS, {
    posted: "Update posted.",
    draft: "Draft saved.",
    changed: "Changes saved.",
    unpublished: "Update unpublished.",
    deleted: "Draft deleted.",
    postedAgain: "Update published again.",
    removed: "Update deleted.",
  });
  assert.equal(saveToast({ status: "posted" }, { id: "x", status: "posted" }), "Changes saved.");
  assert.equal(saveToast({ status: "unpublished" }, { id: "x", status: "unpublished" }), "Changes saved.");
  assert.equal(saveToast({ status: "posted" }, null), "Update posted.");
  assert.equal(saveToast({ status: "posted" }, { id: "x", status: "draft" }), "Update posted.");
  assert.equal(saveToast({ status: "draft" }, null), "Draft saved.");
  assert.equal(saveToast(null, null), null);
  assert.equal(actionToast("POST", { status: "posted" }), "Update posted.");
  assert.equal(actionToast("UNPUBLISH", { status: "whatever" }), "Update unpublished.");
  assert.equal(actionToast("DELETE", { status: "deleted" }), "Draft deleted.");
  assert.equal(actionToast("DELETE", null), null);
  // With the row's status before the action.
  assert.equal(actionToast("POST", { status: "posted" }, "unpublished"), "Update published again.");
  assert.equal(actionToast("POST", { status: "posted" }, "draft"), "Update posted.");
  assert.equal(actionToast("DELETE", { status: "deleted" }, "posted"), "Update deleted.");
  assert.equal(actionToast("DELETE", { status: "deleted" }, "unpublished"), "Update deleted.");
  assert.equal(actionToast("DELETE", { status: "deleted" }, "draft"), "Draft deleted.");
  assert.equal(actionToast("UNPUBLISH", { status: "unpublished" }, "posted"), "Update unpublished.");
  assert.equal(actionToast("DELETE", null, "posted"), null);
});

// ---------------------------------------------------------------------------
// app.mjs wiring, pinned at the source (it has no DOM harness)
// ---------------------------------------------------------------------------

test("app.mjs handles every posted-update action", () => {
  const app = readFileSync(new URL("../src/app.mjs", import.meta.url), "utf8");
  for (const action of [
    "open-notifications",
    "open-post-update",
    "confirm-update",
    "edit-update",
    "post-draft",
    "open-unpublish-update",
    "open-publish-update",
    "open-delete-update",
    "confirm-publish-update",
    "confirm-unpublish-update",
    "confirm-delete-update",
    "open-update-people",
    "cancel-update-edit",
  ])
    assert.match(app, new RegExp(`case "${action}"`), action);
  // The exit itself lives in the exits table (change ask-before-leaving-a-case-page).
  const exits = readFileSync(new URL("../src/leave-exits.mjs", import.meta.url), "utf8");
  assert.match(exits, /"open-post-update": \(\) => \{[\s\S]{0,120}controller\.navigate\("office-updates"\);[\s\S]{0,60}controller\.loadPostedUpdates\(\)/);
  assert.match(app, /form\.id === "update-form"/);
  assert.match(app, /controller\.openNotifications\(\)/);
  assert.match(app, /controller\.closeNotifications\(\)/);
  assert.match(app, /controller\.setUpdateForm\(/);
  assert.match(app, /#update-preview/);
});

test("app.mjs opens a confirmation at the row's revision, and reads the row's status before it acts", () => {
  const app = readFileSync(new URL("../src/app.mjs", import.meta.url), "utf8");
  const between = (from, to) => app.slice(app.indexOf(from), app.indexOf(to, app.indexOf(from)));
  const open = between('case "open-unpublish-update"', 'case "confirm-unpublish-update"');
  assert.match(open, /\{ updateId: target\.dataset\.id, revision: row\?\.revision \}/);
  // Delete's counts are read again, after its dialog is up.
  assert.match(open, /openDialog\([\s\S]*if \(action === "open-delete-update"\) void controller\.loadPostedUpdates\(\);/);
  const confirm = between('case "confirm-unpublish-update"', 'case "open-update-people"');
  assert.match(confirm, /const from = [\s\S]*?\.status;[\s\S]*actionToast\(type, receipt, from\)/);
  // The table's Post goes with the revision on its button.
  const post = between('case "post-draft"', 'case "open-unpublish-update"');
  assert.match(post, /actionToast\("POST", receipt\)/);
  assert.match(post, /updateAction\(target\.dataset\.id, "POST", \{ shownRevision: target\.dataset\.revision \}\)/);
  // The revision the dialog showed goes with it.
  assert.match(confirm, /const shownRevision = [^;]*dialogContext\?\.revision[^;]*;[\s\S]*updateAction\(target\.dataset\.id, type, \{ shownRevision \}\)/);
});
