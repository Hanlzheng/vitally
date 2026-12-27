import test from "node:test";
import assert from "node:assert/strict";
import { openingBody, openingHeader, openingStatus } from "../src/case-opening.mjs";
import { caseTitle } from "../src/case-names.mjs";
import { icon, unloadedLine } from "../src/ui.mjs";

// Change open-cases-at-once (design D8): the case page before its case is read.
const wei = { id: "c1", stage: "preparation_ready", clientNumber: 1044, answers: { tp_first_name: "Wei", tp_last_name: "Chen" } };
const unnamed = { id: "c2", stage: "preparation_ready", clientNumber: 1072, answers: {} };
const opening = (status, id = "c1", cases = [wei, unnamed]) => ({ cases, openingCase: { id, status } });

test("loading: the list's name, the spinner and Opening…", () => {
  const state = opening("loading");
  assert.deepEqual(openingHeader(state), { titleHtml: caseTitle(wei) });
  const body = openingBody(state);
  assert.match(body, /^<div class="case-opening"><p class="loading-line">/);
  assert.ok(body.includes(`${icon("spinner", "spin")}<span>Opening…</span></p></div>`), body);
  // The sentence for screen readers is said by an element that is never redrawn.
  assert.doesNotMatch(body, /role=/);
  assert.equal(openingStatus(state), "Opening #1044 Wei Chen…");
});

test("loading a case with no name yet", () => {
  const state = opening("loading", "c2");
  const title = openingHeader(state).titleHtml;
  assert.match(title, /#1072/);
  assert.match(title, /No name yet/);
  assert.match(openingBody(state), /class="case-opening"[\s\S]*Opening…/);
  assert.equal(openingStatus(state), "Opening #1072 No name yet…");
});

test("loading a case no list has: no number and no name", () => {
  for (const state of [opening("loading", "c9"), { openingCase: { id: "c9", status: "loading" } }]) {
    assert.deepEqual(openingHeader(state), { title: "Opening…" });
    assert.equal(openingBody(state), `<div class="case-opening"></div>`);
    assert.equal(openingStatus(state), "Opening the case…");
  }
});

test("failed: the name, and that this case couldn't open", () => {
  const state = opening("failed");
  assert.deepEqual(openingHeader(state), { titleHtml: caseTitle(wei) });
  assert.equal(openingBody(state), unloadedLine("This case couldn't open."));
  assert.doesNotMatch(openingBody(state), /case-opening|Opening/);
  assert.equal(openingStatus(state), "");
});

test("failed, and no list has the case: the title says it", () => {
  const state = opening("failed", "c9");
  assert.deepEqual(openingHeader(state), { title: "This case couldn't open." });
  assert.equal(openingBody(state), "");
  assert.equal(openingStatus(state), "");
});

test("nothing is said when no case is opening, or over the paused screen", () => {
  assert.equal(openingStatus({ cases: [wei], openingCase: null }), "");
  assert.equal(openingStatus({}), "");
  assert.equal(openingStatus({ ...opening("loading"), paused: true }), "");
});

test("a name is escaped in the title, and plain in the sentence", () => {
  const state = opening("loading", "c1", [{ ...wei, answers: { tp_last_name: "<img src=x>" } }]);
  assert.match(openingHeader(state).titleHtml, /&lt;img src=x&gt;/);
  assert.doesNotMatch(openingHeader(state).titleHtml, /<img/);
  assert.equal(openingStatus(state), "Opening #1044 <img src=x>…");
});
