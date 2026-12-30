import test from "node:test";
import assert from "node:assert/strict";
import {
  CASE_LOST,
  CHASE_LOST,
  caseTaken,
  CLAIM_LOST,
  documentsRecord,
  FINISHED_READ_ONLY,
  openHelpRecord,
  seesAllCases,
  waitingRecord,
} from "../src/case-visibility.mjs";
import { staffScreen } from "../src/views.mjs";
import { renderStaffBoard } from "../src/staff-views.mjs";

// OpenSpec change limit-case-visibility (#162): who sees every case, and the
// records made from the read functions' answers.

const principal = (capabilities, extra = {}) => ({
  userId: "u",
  personId: "person-me",
  access: "staff",
  clearance: { cleared: true, capabilities, ...extra },
});

test("only an admin and a site coordinator see every case", () => {
  assert.equal(seesAllCases(principal(["admin"])), true);
  assert.equal(seesAllCases(principal(["prepare"], { isSiteCoordinator: true })), true);
  assert.equal(seesAllCases(principal(["prepare", "review"])), false);
  assert.equal(seesAllCases(principal(["receive_documents", "assist"])), false);
  assert.equal(seesAllCases(principal([])), false);
  for (const unknown of [null, undefined, {}, { access: "applicant" }, { clearance: null }])
    assert.equal(seesAllCases(unknown), false);
});

const WAITING = Object.freeze({
  caseId: "case-w",
  revision: 4,
  queue: "preparation",
  clientNumber: 1044,
  answers: { tp_first_name: "Wei", tp_last_name: "Chen", language: "Cantonese", service: "drop_off" },
  labelIds: ["l-1"],
  labels: [{ id: "l-1", name: "Urgent", color: "pink" }],
  waitingSince: "2026-12-20T15:00:00Z",
});

test("a waiting record holds the list's fields, and says it is only waiting", () => {
  assert.deepEqual(waitingRecord(WAITING), {
    id: "case-w",
    revision: 4,
    stage: "preparation_ready",
    clientNumber: 1044,
    season: null,
    answers: WAITING.answers,
    labels: WAITING.labels,
    updatedAt: WAITING.waitingSince,
    waitingSince: WAITING.waitingSince,
    preparerId: null,
    preparerName: null,
    reviewerId: null,
    waitingOnly: true,
  });
  const review = waitingRecord({ ...WAITING, queue: "review", preparerName: "Alex Chen", labels: undefined });
  assert.equal(review.stage, "review_ready");
  assert.equal(review.preparerName, "Alex Chen");
  assert.deepEqual(review.labels, []);
});

const OWING = Object.freeze({
  caseId: "case-d",
  revision: 9,
  clientNumber: 1051,
  answers: { tp_first_name: "Lena", tp_last_name: "Ortiz", language: "Spanish" },
  hasAccount: false,
  missing: ["W-2", "1099-INT"],
  waitingSince: "2026-12-21T15:00:00Z",
  contact: { phone: "2155550123", bestContactTime: ["weekday_evening"], bestContactNote: "After 6 pm." },
  lastContact: { contactedAt: "2026-12-22T15:00:00Z", direction: "outgoing", method: "phone", outcome: "no_answer", loggedByName: "Morgan Lee" },
  myContacts: [{ id: "k-1", revision: 1, method: "phone" }],
});

test("a client waiting for documents becomes a chasing record", () => {
  assert.deepEqual(documentsRecord(OWING), {
    id: "case-d",
    revision: 9,
    stage: "awaiting_documents",
    clientNumber: 1051,
    answers: OWING.answers,
    phone: "2155550123",
    contact: OWING.contact,
    contacts: OWING.myContacts,
    lastContact: OWING.lastContact,
    missing: ["W-2", "1099-INT"],
    hasAccount: false,
    updatedAt: OWING.waitingSince,
    chasing: true,
  });
  // A client with no contact row: the function answers nulls.
  const none = documentsRecord({ ...OWING, contact: { phone: null, bestContactTime: null, bestContactNote: null }, lastContact: null });
  assert.equal(none.phone, null);
  assert.equal(none.lastContact, null);
});

test("an open help request is an assistance item with its client's number and name, and no case id", () => {
  const entry = {
    id: "item-1",
    revision: 2,
    title: "Help with the forms",
    language: "Cantonese",
    waitingSince: "2026-12-22T15:00:00Z",
    clientNumber: 1051,
    firstName: "Lena",
    lastName: "Ortiz",
  };
  assert.deepEqual(openHelpRecord(entry), {
    id: "item-1",
    caseId: null,
    title: "Help with the forms",
    status: "open",
    revision: 2,
    assigneeId: null,
    resolutionNote: null,
    language: "Cantonese",
    contactPreference: null,
    createdAt: entry.waitingSince,
    updatedAt: entry.waitingSince,
    clientNumber: 1051,
    answers: { tp_first_name: "Lena", tp_last_name: "Ortiz" },
  });
});

test("the sentences are the specs'", () => {
  assert.equal(CASE_LOST, "You can't open this case any more. It may have been given to someone else.");
  assert.equal(CLAIM_LOST, "Someone else may have taken this case. The list is up to date now.");
  assert.equal(CHASE_LOST, "This client may not be waiting for documents any more. The list is up to date now.");
  assert.equal(FINISHED_READ_ONLY, "This case is finished. You can read it until the season ends.");
});

// The board and Follow-ups meet records without a whole case's fields.
test("the staff screens draw a waiting case and an open help request without failing", () => {
  const draw = (capabilities, extra) =>
    staffScreen({
      principal: principal(capabilities),
      screen: "staff",
      people: [{ id: "person-me", name: "Alex", capabilities }],
      cases: [],
      assistance: [],
      documentsWaiting: [],
      lists: { cases: "ready", assistance: "ready" },
      boardFilters: {},
      openPanels: [],
      ...extra,
    });
  const review = waitingRecord({ ...WAITING, caseId: "case-r", queue: "review", preparerName: "Morgan Lee" });
  for (const boardFilters of [{}, { status: "review" }, { search: "chen" }, { search: "1044" }, { search: "VT-ABCD" }]) {
    const page = draw(["prepare", "review"], { cases: [waitingRecord(WAITING), review], boardFilters });
    assert.doesNotMatch(page, /undefined|NaN/, JSON.stringify(boardFilters));
  }
  assert.match(draw(["prepare", "review"], { cases: [waitingRecord(WAITING)] }), /data-case-action="CLAIM_PREPARATION"/);
  const followups = draw(["receive_documents", "assist"], {
    assistance: [openHelpRecord({ id: "item-1", revision: 2, title: "Help with the forms", language: "Cantonese", waitingSince: "2026-12-22T15:00:00Z", clientNumber: 1051, firstName: "Lena", lastName: "Ortiz" })],
    documentsWaiting: [documentsRecord(OWING)],
  });
  assert.match(followups, /data-assistance-action="CLAIM" data-item-id="item-1"/);
  assert.doesNotMatch(followups, /undefined|NaN/);
});

test("a case is taken when its person can't open it any more, not when they went to another one", () => {
  const me = { ...principal(["prepare"]) };
  const at = (extra = {}) => ({ principal: me, lists: { cases: "ready" }, cases: [{ id: "a" }, { id: "b" }], savedCase: { id: "a" }, ...extra });
  assert.equal(caseTaken(at(), "a"), false, "still open");
  assert.equal(caseTaken(at({ savedCase: { id: "b" } }), "a"), false, "another case opened");
  assert.equal(caseTaken(at({ savedCase: null }), "a"), false, "back on the list");
  assert.equal(caseTaken(at({ principal: principal(["admin"]), savedCase: { id: "b" } }), "a"), false, "an admin's too");
  assert.equal(caseTaken(at({ cases: [{ id: "b" }], savedCase: null }), "a"), true, "given to someone else");
  assert.equal(caseTaken(at({ cases: [{ id: "b" }], savedCase: { id: "b" } }), "a"), true, "given away after they opened another");
  assert.equal(caseTaken(at({ cases: [{ id: "a", waitingOnly: true }], savedCase: null }), "a"), true, "only waiting now");
  assert.equal(caseTaken(at({ cases: [], lists: { cases: "failed" }, savedCase: { id: "b" } }), "a"), false, "no list to go by");
  assert.equal(caseTaken(at({ principal: principal([], { cleared: false }), cases: [], lists: { cases: "loading" }, savedCase: null }), "a"), true, "not cleared any more");
  assert.equal(caseTaken(at({ principal: { access: "applicant" }, cases: [], savedCase: null }), "a"), false, "a client's own application");
  assert.equal(caseTaken(at({ cases: [] }), null), false, "no case yet");
});

const boardPage = (capabilities, { clearance = {}, ...extra } = {}) =>
  staffScreen({
    principal: principal(capabilities, clearance),
    screen: "staff",
    workspaceSide: "cases",
    people: [{ id: "person-me", name: "Alex", capabilities }, { id: "person-2", name: "Morgan", capabilities: ["review"] }],
    cases: [],
    assistance: [],
    documentsWaiting: [],
    lists: { cases: "ready", assistance: "ready" },
    boardFilters: {},
    openPanels: [],
    ...extra,
  });

test("a Greeter's Work board page is a note, with no tabs, search or filters", () => {
  for (const extra of [{}, { lists: { cases: "loading", assistance: "loading" } }, { boardFilters: { search: "chen" } }]) {
    const page = boardPage([], extra);
    assert.match(page, /<h1>Work board<\/h1>/);
    assert.match(page, /You don&#39;t work on client cases in ViTally, so none are listed here\. Your schedule and updates are in the menu\./);
    assert.doesNotMatch(page, /board-tabs|board-search|filter-menus|Showing|Search results|Loading cases/);
  }
  // Nobody with a side gets it, the people read or not; nor does a site coordinator with no role.
  for (const page of [
    boardPage(["prepare"]),
    boardPage(["review"], { people: [] }),
    boardPage([], { clearance: { isSiteCoordinator: true } }),
  ]) {
    assert.match(page, /class="board-tabs"/);
    assert.doesNotMatch(page, /You don&#39;t work on client cases/);
  }
});

test("a volunteer gets their own board; an admin or site coordinator who prepares gets the whole one", () => {
  const cases = [
    { id: "a", reference: "VT-AAAA-0001", clientNumber: 1, stage: "preparing", revision: 1, preparerId: "person-me", answers: {}, updatedAt: "2026-12-20T15:00:00Z", phone: "2155550123" },
    { id: "b", reference: "VT-AAAA-0002", clientNumber: 2, stage: "preparing", revision: 1, preparerId: "person-2", answers: {}, updatedAt: "2026-12-20T15:00:00Z", phone: "2155550124" },
  ];
  const boardFilters = { status: "preparation" };
  const own = boardPage(["prepare"], { cases, boardFilters });
  assert.match(own, /To find a finished case, search by name or client number\./);
  assert.doesNotMatch(own, /menu-filter-assignment|VT-AAAA-0002/);
  for (const [capabilities, clearance] of [
    [["prepare", "admin"], {}],
    [["prepare"], { isSiteCoordinator: true }],
  ]) {
    const person = { id: "person-me", name: "Alex", capabilities };
    const page = boardPage(capabilities, { clearance, cases, boardFilters });
    const names = { a: "Alex", b: "Morgan" };
    const whole = renderStaffBoard(
      cases.map((record) => ({ ...record, preparerName: names[record.id], reviewerName: null })),
      [person],
      { person, filters: boardFilters },
    );
    assert.ok(page.includes(whole), capabilities.join());
    assert.match(page, /menu-filter-assignment/);
    assert.match(page, /VT-AAAA-0002/);
  }
});
