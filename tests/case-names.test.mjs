import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { caseLink, caseName, caseText, nameMatches } from "../src/case-names.mjs";

const named = (first, last) => ({ id: "c1", reference: "VT-AAAA-1111", clientNumber: 1044, answers: { tp_first_name: first, tp_last_name: last } });

test("caseName joins the primary taxpayer's names, or says there is none yet", () => {
  assert.equal(caseName(named("Wei", "Chen")), "Wei Chen");
  assert.equal(caseName(named(" Wei ", "Chen ")), "Wei Chen");
  assert.equal(caseName(named(undefined, "Chen")), "Chen");
  assert.equal(caseName(named("Wei", "")), "Wei");
  for (const record of [named("  ", " "), { id: "c1", answers: {} }, { id: "c1" }, { id: "c1", answers: null }, null])
    assert.equal(caseName(record), "No name yet");
});

test("caseLink is the client number, then the name as the link; the Application ID is only an attribute", () => {
  assert.equal(
    caseLink(named("Wei", "Chen")),
    '<span class="client-number">#1044</span><button class="board-reference" data-action="open-case" data-case-id="c1" data-reference="VT-AAAA-1111">Wei Chen</button>',
  );
  // A draft has no number yet, and may have no name.
  assert.match(caseLink({ id: "d", reference: "VT-D", clientNumber: null }), /No number yet<\/span><button[^>]*>No name yet<\/button>/);
});

test("caseText is the same number and name with nothing to press", () => {
  assert.equal(
    caseText(named("Wei", "Chen")),
    '<span class="client-number">#1044</span><span class="board-client-name">Wei Chen</span>',
  );
  assert.match(caseText({ id: "d", clientNumber: 7, answers: {} }), /<span class="board-client-name">No name yet<\/span>/);
  assert.doesNotMatch(caseText(named("<img>", "Chen")), /<img>|<button|data-|VT-/);
});

test("caseLink escapes the name, the id and the reference", () => {
  const html = caseLink({ id: '"><img>', reference: '"><img>', answers: { tp_first_name: "<img>", tp_last_name: "Chen" } });
  assert.doesNotMatch(html, /<img>/);
  assert.match(html, />&lt;img&gt; Chen<\/button>/);
});

const jose = { tp_first_name: "José", tp_last_name: "García" };
const li = { tp_first_name: "华", tp_last_name: "李" };

test("a name is found by part, case, accents and order", () => {
  for (const q of ["garc", "JOSE", "jose garcia", "García José", " garcia,  jo "]) assert.ok(nameMatches(jose, q), q);
  for (const q of ["李", "李华", "华李", "李 华"]) assert.ok(nameMatches(li, q), q);
  for (const q of ["garcia maria", "王", "", "  ", "-", "#", ","]) assert.equal(nameMatches(jose, q), false, q);
  assert.equal(nameMatches(li, "李明"), false);
});

test("a name is found whatever its accents, hyphens and apostrophes are typed as", () => {
  const answers = { tp_first_name: "Đặng Łucja", tp_last_name: "O’Neil-García" };
  for (const q of ["dang", "lucja", "o'neil", "oneil", "O’NEIL", "neil-garcia", "garcia oneil", "García".normalize("NFD")])
    assert.ok(nameMatches(answers, q), q);
  // An accent typed where the name has none is ignored too.
  assert.ok(nameMatches({ tp_first_name: "Jose" }, "José"));
});

test("a name stored in both scripts is found by its Chinese characters alone", () => {
  const both = { tp_first_name: "Hua 华", tp_last_name: "Li 李" };
  for (const q of ["李华", "华李", "李 华", "李", "li hua", "Hua 华"]) assert.ok(nameMatches(both, q), q);
  for (const q of ["李明", "王"]) assert.equal(nameMatches(both, q), false, q);
});

test("a case with no name is found by no name", () => {
  for (const answers of [undefined, null, {}, { tp_first_name: " ", tp_last_name: 7 }])
    for (const q of ["no", "李", "7", ""]) assert.equal(nameMatches(answers, q), false);
});

// The database's client search (vitally_find_client) runs the same rows in
// tests/database-case-visibility.mjs, so the two searches can't drift apart.
test("nameMatches agrees with the shared name-search fixture", async () => {
  const rows = JSON.parse(await readFile(new URL("./fixtures/name-search.json", import.meta.url), "utf8"));
  assert.ok(rows.some((row) => row.matches) && rows.some((row) => !row.matches));
  for (const { first, last, query, matches } of rows)
    assert.equal(nameMatches({ tp_first_name: first, tp_last_name: last }, query), matches, `${first} ${last}: ${query}`);
});
