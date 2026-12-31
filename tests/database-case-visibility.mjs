import test from "node:test";
import assert from "node:assert/strict";
import { randomInt, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createDatabaseFixture, PREPARER, REVIEWER, SAMPLE_CONTACT } from "./support/database-fixture.mjs";
import {
  asUser, askFor, assign, CASE_TABLES, helpItem, lockCaseFirst, lockedCaseId, NO_DIRECT_READ_CASE_TABLES, officeCase,
  officeWaiting, requestId, rowsOfCase,
} from "./support/case-visibility.mjs";
import { openDatabase } from "../tools/admin/database.mjs";
import { nameMatches } from "../src/case-names.mjs";

// OpenSpec change limit-case-visibility (#162), migration 077: the five read
// functions that return named fields only, the helpers that say whose case is
// whose, and the signals that tell open windows to read again. The last test is
// migration 078's: who reads a case's rows, over the case's whole life.

const names = JSON.parse(await readFile(new URL("./fixtures/name-search.json", import.meta.url), "utf8"));
const one = async (f, text, values) => (await f.sql(text, values)).rows[0];
const keysOf = (value) => Object.keys(value).sort();
const millis = (value) => new Date(value).getTime();
const refusal = ({ error }) => error && { code: error.code, message: error.message, details: error.details, hint: error.hint };
const ok = async (promise) => {
  const { data, error } = await promise;
  assert.equal(error, null, `${error?.code} ${error?.message}`);
  return data;
};
const refused = async (promise, message, label) => {
  const { data, error } = await promise;
  assert.equal(data, null, label);
  assert.equal(error?.message, message, label);
};
const waiting = (client) => client.rpc("vitally_waiting_cases");
const chase = (client) => client.rpc("vitally_documents_waiting");
const help = (client) => client.rpc("vitally_open_help_requests");
const find = (client, name) => client.rpc("vitally_find_client", { p_name: name });
const documents = (client, caseId) => client.rpc("vitally_client_documents", { p_case_id: caseId });
const entryOf = (list, caseId) => list.find((entry) => entry.caseId === caseId);

const REFERENCE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const reference = () => {
  const four = () => Array.from({ length: 4 }, () => REFERENCE_CHARS[randomInt(REFERENCE_CHARS.length)]).join("");
  return `VT-${four()}-${four()}`;
};
const addAnswers = (f, caseId, answers) =>
  f.sql("update public.cases set answers=answers||$2::jsonb where id=$1", [caseId, JSON.stringify(answers)]);
const rename = (f, caseId, first, last) => addAnswers(f, caseId, { tp_first_name: first, tp_last_name: last });
// A submitted office-entered case written directly, for tests that need many
// cases or a name of their own and no history.
async function quickCase(f, { first = null, last = null, stage = "received" } = {}) {
  const { id } = await one(
    f,
    `insert into public.cases(reference,workspace_id,origin,created_by_user_id,created_by_person_id)
      values($1,$2,'assisted',$3,$4) returning id`,
    [reference(), f.workspaceId, f.siteCoordinatorUserId, f.siteCoordinatorId],
  );
  await rename(f, id, first, last);
  await f.sql("update public.cases set stage=$2 where id=$1", [id, stage]);
  return id;
}
const eventTime = async (f, caseId, action) =>
  millis(
    (
      await one(f, "select max(created_at) as at from public.case_events where case_id=$1 and action=$2", [caseId, action])
    ).at,
  );
const setPhones = (f, caseId, phone, spousePhone = null) =>
  f.sql(
    `insert into public.case_contacts(workspace_id,case_id,phone,spouse_phone,best_contact_time,best_contact_note)
      values($1,$2,$3,$4,array['weekday_evening'],'After 6 pm.')
      on conflict(case_id) do update set phone=excluded.phone,spouse_phone=excluded.spouse_phone,
       best_contact_time=excluded.best_contact_time,best_contact_note=excluded.best_contact_note`,
    [f.workspaceId, caseId, phone, spousePhone],
  );
const starterLabel = async (f) =>
  (await one(f, "select id from public.case_labels where workspace_id=$1 order by name limit 1", [f.workspaceId])).id;
// The people a step signals: null is everyone. signalRows gives every signal
// in the order it was written, signalsOf each person once.
const targets = (...people) => people.map((id) => id ?? "everyone").sort();
async function signalRows(f, step) {
  const { id: before } = await one(
    f,
    "select coalesce(max(id),0)::text as id from public.case_access_signals where workspace_id=$1",
    [f.workspaceId],
  );
  await step();
  const { rows } = await f.sql(
    "select person_id from public.case_access_signals where workspace_id=$1 and id>$2 order by id",
    [f.workspaceId, before],
  );
  return rows.map((row) => row.person_id ?? "everyone");
}
const signalsOf = async (f, step) => [...new Set(await signalRows(f, step))].sort();

test("case visibility: the read functions, the helpers and the signals", async (t) => {
  const f = await createDatabaseFixture();
  try {
    await f.setClientDocumentsLink();
    const preparer2 = await f.staff({ key: "cv_preparer", name: "Jordan Park", capabilities: ["prepare"] });
    const reviewer2 = await f.staff({ key: "cv_reviewer", name: "Alex Chen", capabilities: ["review"] });
    const greeter = await f.staff({ key: "cv_greeter", name: "Casey Rivera", capabilities: [] });
    const coordinator = await f.staff({
      key: "cv_coordinator",
      name: "Morgan Lee",
      capabilities: ["prepare"],
      siteCoordinator: true,
    });
    const uncleared = await f.staff({ key: "cv_uncleared", name: "Quinn Harlow", capabilities: ["prepare"], cleared: false });

    const ready = await f.readyCase();
    const handed = await f.preparedCase();
    const foreignReady = await officeCase(f, f.foreignStaff);
    const foreign = await officeWaiting(f, ["Photo ID"], f.foreignStaff);

    await t.test("the waiting list holds exactly the named fields, by role", async () => {
      await addAnswers(f, ready, { addr_street: "417 Fictional Lane", extra_id: "000-12-3456" });
      await setPhones(f, ready, "2155550187", "2155550188");
      const labelId = await starterLabel(f);
      await ok(f.setCaseLabel(f.siteCoordinator, ready, labelId, true));

      const mine = await ok(waiting(f.preparer));
      const entry = entryOf(mine, ready);
      const common = ["answers", "caseId", "clientNumber", "labelIds", "queue", "revision", "waitingSince"];
      assert.deepEqual(keysOf(entry), common);
      assert.deepEqual(keysOf(entry.answers), [
        "language", "language_also", "language_also_other", "language_other", "service", "tp_first_name", "tp_last_name",
      ]);
      const row = await one(f, "select reference,revision::int,client_number,answers from public.cases where id=$1", [ready]);
      assert.equal(entry.queue, "preparation");
      assert.equal(entry.revision, row.revision);
      assert.equal(entry.clientNumber, row.client_number);
      for (const [key, value] of Object.entries(entry.answers)) assert.deepEqual(value, row.answers[key] ?? null, key);
      assert.deepEqual(entry.labelIds, [labelId]);
      const text = JSON.stringify(mine);
      for (const hidden of ["2155550187", "2155550188", "417 Fictional Lane", "000-12-3456", row.answers.hh[0].first_name, row.reference])
        assert.equal(text.includes(hidden), false, hidden);
      // Preparation only, and nothing of another workspace.
      assert.ok(mine.every((item) => item.queue === "preparation"));
      assert.equal(entryOf(mine, foreignReady), undefined);
      await ok(f.setCaseLabel(f.siteCoordinator, ready, labelId, false));
      assert.deepEqual(entryOf(await ok(waiting(f.preparer)), ready).labelIds, []);

      const both = await ok(waiting(f.reviewer));
      assert.deepEqual(keysOf(entryOf(both, ready)), common);
      const review = entryOf(both, handed);
      assert.deepEqual(keysOf(review), [...common, "preparerName"].sort());
      assert.equal(review.queue, "review");
      assert.equal(review.preparerName, "Taylor Brooks");
    });

    await t.test("the waiting list leaves out a case the reviewer once prepared", async () => {
      const caseId = await f.readyCase();
      await f.act(reviewer2.client, caseId, "CLAIM_PREPARATION", {});
      await assign(f, caseId, "preparer", f.preparerId, reviewer2.personId);
      await f.act(f.preparer, caseId, "SUBMIT_REVIEW", { questionnaire: PREPARER });
      assert.equal(entryOf(await ok(waiting(reviewer2.client)), caseId), undefined);
      assert.ok(entryOf(await ok(waiting(f.reviewer)), caseId));
    });

    await t.test("waiting counts from the move that put the case in the list", async () => {
      const since = async (client, caseId) => millis(entryOf(await ok(waiting(client)), caseId).waitingSince);
      const verified = await eventTime(f, ready, "VERIFY_INTAKE");
      assert.equal(await since(f.preparer, ready), verified);
      await f.act(f.siteCoordinator, ready, "REMIND", {});
      assert.equal(await since(f.preparer, ready), verified, "a reminder does not restart it");

      const caseId = await officeWaiting(f, ["W-2"]);
      const id = await requestId(f, caseId, "W-2");
      await f.act(f.intaker, caseId, "RECORD_DOCUMENT_RESPONSE", { requestId: id });
      await f.act(f.siteCoordinator, caseId, "VERIFY_DOCUMENT", { requestId: id });
      const returned = await eventTime(f, caseId, "VERIFY_DOCUMENT");
      assert.ok(returned > (await eventTime(f, caseId, "VERIFY_INTAKE")));
      assert.equal(await since(f.preparer, caseId), returned);

      assert.equal(await since(f.reviewer, handed), await eventTime(f, handed, "SUBMIT_REVIEW"));

      // A case with no such event counts from its last change.
      const bare = await quickCase(f, { stage: "preparation_ready" });
      const { events } = await one(f, "select count(*)::int as events from public.case_events where case_id=$1", [bare]);
      assert.equal(events, 0);
      await f.sql("update public.cases set updated_at=now()-interval '3 days' where id=$1", [bare]);
      const { updated_at: changed } = await one(f, "select updated_at from public.cases where id=$1", [bare]);
      assert.equal(await since(f.preparer, bare), millis(changed));
      await f.sql("delete from public.cases where id=$1", [bare]);
    });

    await t.test("a case resubmitted straight to its reviewer signals them and everyone, and waits for nobody", async () => {
      const caseId = await f.preparedCase();
      await f.act(reviewer2.client, caseId, "CLAIM_REVIEW", {});
      await f.act(reviewer2.client, caseId, "REQUEST_CORRECTIONS", { findings: "A fictional finding." });
      // The hand-over clears the reviewer (them, then everyone: it waits for
      // review), and giving it back takes it out of the list (everyone).
      assert.deepEqual(
        await signalRows(f, () =>
          f.act(f.preparer, caseId, "RESUBMIT_REVIEW", { questionnaire: PREPARER, resolution: "Corrected." }),
        ),
        [reviewer2.personId, "everyone", "everyone"],
      );
      const row = await one(f, "select stage,reviewer_id from public.cases where id=$1", [caseId]);
      assert.deepEqual(row, { stage: "reviewing", reviewer_id: reviewer2.personId });
      assert.equal(entryOf(await ok(waiting(f.reviewer)), caseId), undefined);
    });

    await t.test("a resubmitted case whose reviewer can't take it waits from the resubmission", async () => {
      const caseId = await f.preparedCase();
      await f.act(reviewer2.client, caseId, "CLAIM_REVIEW", {});
      await f.act(reviewer2.client, caseId, "REQUEST_CORRECTIONS", { findings: "A fictional finding." });
      await f.clearStaff(reviewer2.personId, []);
      try {
        assert.deepEqual(
          await signalsOf(f, () =>
            f.act(f.preparer, caseId, "RESUBMIT_REVIEW", { questionnaire: PREPARER, resolution: "Corrected." }),
          ),
          targets(null, reviewer2.personId),
        );
      } finally {
        await f.clearStaff(reviewer2.personId, ["review"]);
      }
      const entry = entryOf(await ok(waiting(f.reviewer)), caseId);
      assert.equal(millis(entry.waitingSince), await eventTime(f, caseId, "RESUBMIT_REVIEW"));
    });

    await t.test("the client search gives nameMatches' verdict on every fixture row", async () => {
      const caseId = await quickCase(f);
      for (const { first, last, query, matches } of names) {
        const label = `${first} ${last}: ${query}`;
        const { verdict } = await one(f, "select vitally_private.name_matches($1,$2,$3) as verdict", [first, last, query]);
        assert.equal(verdict, matches, label);
        await rename(f, caseId, first, last);
        if ([...query].length < 2) await refused(find(f.intaker, query), "VALIDATION", label);
        else assert.equal((await ok(find(f.intaker, query))).clients.some((client) => client.caseId === caseId), matches, label);
      }
      for (const short of [null, "", " ", "g", "g ", " g ", "　g"])
        await refused(find(f.intaker, short), "VALIDATION", JSON.stringify(short));
      // An answer that isn't text is no name, there as here.
      await rename(f, caseId, 77, ["Lena"]);
      for (const query of ["77", "lena"]) {
        assert.equal(nameMatches({ tp_first_name: 77, tp_last_name: ["Lena"] }, query), false);
        assert.equal((await ok(find(f.intaker, query))).clients.some((client) => client.caseId === caseId), false, query);
      }
      await f.sql("delete from public.cases where id=$1", [caseId]);
    });

    // Every character, not only the fixture's: what is dropped (the marks and
    // apostrophes), what is part of a word, what ends one, and what is Chinese.
    // The big ideograph and Hangul blocks are run by their edges. A character
    // newer than the database's Unicode is left out.
    await t.test("the client search treats each character as nameMatches does", async () => {
      const bulk = /[\p{Script=Han}\p{Script=Hangul}\p{Script=Tangut}\p{Co}]/u;
      const kinds = [/\p{M}/u, /\p{L}/u, /\p{N}/u, /\p{Cn}/u, /\p{Co}/u, /\p{Script=Han}/u];
      const kindOf = (cp) => (cp > 0x10ffff ? null : kinds.map((kind) => kind.test(String.fromCodePoint(cp))).join());
      const points = [];
      for (let cp = 1; cp <= 0x10ffff; cp += 1) {
        if (cp >= 0xd800 && cp <= 0xdfff) continue;
        const char = String.fromCodePoint(cp);
        if (/\p{Cn}/u.test(char)) continue;
        if (bulk.test(char) && kindOf(cp - 1) === kindOf(cp) && kindOf(cp + 1) === kindOf(cp)) continue;
        points.push(cp);
      }
      assert.ok(points.length > 30_000, String(points.length));
      // Each question is one name and one search around the character.
      const questions = [
        ["dropped", (c) => [`a${c}b`, "", "ab"]],
        ["part of a word", (c) => [`a${c}b`, "", `a${c}b`]],
        ["asked for beside a letter", (c) => ["a", "", `a${c}`]],
        ["ends a word", (c) => ["a b", "", `b${c}a`]],
        ["Chinese in the search", (c) => [`${c} y`, "", `${c}y`]],
        ["Chinese in the name", (c) => [`a${c}`, "b华", `${c}华`]],
      ];
      const wrong = [];
      let compared = 0;
      for (const [question, ask] of questions)
        for (let at = 0; at < points.length; at += 5_000) {
          const asked = points.slice(at, at + 5_000);
          const rows = asked.map((cp) => ask(String.fromCodePoint(cp)));
          const { verdicts, known } = await one(
            f,
            `select array_agg(vitally_private.name_matches(q.first,q.last,q.query) order by q.place) as verdicts,
               array_agg(unicode_assigned(chr(q.cp)) order by q.place) as known
              from unnest($1::int[],$2::text[],$3::text[],$4::text[]) with ordinality q(cp,first,last,query,place)`,
            [asked, ...[0, 1, 2].map((part) => rows.map((row) => row[part]))],
          );
          rows.forEach(([first, last, query], i) => {
            if (!known[i]) return;
            compared += 1;
            const expected = nameMatches({ tp_first_name: first, tp_last_name: last }, query);
            if (verdicts[i] !== expected)
              wrong.push(`${question}: U+${asked[i].toString(16)} database ${verdicts[i]}, browser ${expected}`);
          });
        }
      assert.ok(compared > 150_000, String(compared));
      assert.equal(wrong.length, 0, `${wrong.length} differ\n${wrong.slice(0, 60).join("\n")}`);
    });

    await t.test("the client search holds exactly the named fields and at most twenty clients", async () => {
      const caseId = await quickCase(f, { first: "José", last: "García", stage: "screening" });
      const found = await ok(find(f.intaker, "garc"));
      assert.deepEqual(keysOf(found), ["clients", "more"]);
      assert.equal(found.more, false);
      const { client_number: clientNumber } = await one(f, "select client_number from public.cases where id=$1", [caseId]);
      assert.deepEqual(found.clients, [{ caseId, clientNumber, firstName: "José", lastName: "García", stage: "screening" }]);

      // Not a draft, and not another workspace's.
      const { caseId: draft } = await f.draftCase(f.applicantB);
      await rename(f, draft, "Zephyrine", "Draftsman");
      await rename(f, foreign, "Zephyrine", "Foreigner");
      assert.deepEqual(await ok(find(f.intaker, "zephyrine")), { clients: [], more: false });

      for (let i = 0; i < 20; i += 1) await quickCase(f, { first: "Twenty", last: "Matches" });
      const twenty = await ok(find(f.intaker, "twenty"));
      assert.equal(twenty.clients.length, 20);
      assert.equal(twenty.more, false);
      await quickCase(f, { first: "Twenty", last: "Matches" });
      const more = await ok(find(f.intaker, "twenty"));
      assert.equal(more.clients.length, 20);
      assert.equal(more.more, true);
    });

    await t.test("a client's documents hold exactly the named fields", async () => {
      const caseId = await officeWaiting(f, ["W-2", "Photo ID", "Form 1098-T"]);
      await rename(f, caseId, "Lena", "Ortiz");
      await f.act(f.intaker, caseId, "RECORD_DOCUMENT_RESPONSE", { requestId: await requestId(f, caseId, "W-2") });
      const { requests, received, ...plain } = await ok(documents(f.intaker, caseId));
      const row = await one(f, "select revision::int,client_number from public.cases where id=$1", [caseId]);
      assert.deepEqual(plain, {
        caseId, revision: row.revision, clientNumber: row.client_number, firstName: "Lena", lastName: "Ortiz",
        stage: "awaiting_documents", holdOrigin: null, hasAccount: false,
      });
      assert.deepEqual(requests.map((item) => item.title).sort(), ["Form 1098-T", "Photo ID"]);
      assert.deepEqual(requests.find((item) => item.title === "Photo ID"), {
        id: await requestId(f, caseId, "Photo ID"), title: "Photo ID", message: "Please bring the Photo ID.",
      });
      assert.equal(received.length, 1);
      assert.deepEqual(keysOf(received[0]), ["name", "receivedAt", "requestTitle"]);
      assert.equal(received[0].name, "Received by PCDC office");
      assert.equal(received[0].requestTitle, "W-2");
      const stored = await one(f, "select created_at from public.documents where case_id=$1", [caseId]);
      assert.equal(millis(received[0].receivedAt), millis(stored.created_at));

      // A client's own document, on a Hold that came from the documents.
      const own = await f.readyCase();
      await askFor(f, own, ["W-2", "Photo ID"]);
      await f.act(f.applicantA, own, "RESPOND_DOCUMENT", { requestId: await requestId(f, own, "W-2") });
      await f.act(f.siteCoordinator, own, "PUT_ON_HOLD", { confirmed: true });
      const theirs = await ok(documents(f.intaker, own));
      assert.equal(theirs.hasAccount, true);
      assert.equal(theirs.stage, "on_hold");
      assert.equal(theirs.holdOrigin, "awaiting_documents");
      assert.deepEqual(theirs.received.map((item) => item.name), ["OneDrive upload reported"]);
    });

    await t.test("a client's documents: a draft, another workspace's case and an unknown id answer alike", async () => {
      const { caseId: draft } = await f.draftCase(f.applicantB);
      const unknown = refusal(await documents(f.intaker, randomUUID()));
      assert.equal(unknown.code, "VT002");
      assert.equal(unknown.message, "NOT_FOUND");
      for (const id of [draft, foreign]) assert.deepEqual(refusal(await documents(f.intaker, id)), unknown);
      await refused(documents(f.intaker, null), "VALIDATION");
    });

    await t.test("clients waiting for documents: exactly the named fields, longest wait first", async () => {
      const office = await officeWaiting(f, ["Photo ID", "W-2"]);
      await rename(f, office, "Lena", "Ortiz");
      const [oldest, newer] = [await requestId(f, office, "W-2"), await requestId(f, office, "Photo ID")];
      await f.sql("update public.document_requests set created_at=now()-interval '6 days' where id=$1", [oldest]);
      await setPhones(f, office, "2155550141", "2155550142");
      await addAnswers(f, office, { addr_street: "9 Sample Court" });
      const account = await f.readyCase();
      await askFor(f, account, ["Photo ID"]);
      // Not in the list: on Hold, everything received, in preparation.
      const held = await officeWaiting(f, ["Photo ID"]);
      await f.act(f.siteCoordinator, held, "PUT_ON_HOLD", { confirmed: true });
      const arrived = await officeWaiting(f, ["Photo ID"]);
      await f.act(f.intaker, arrived, "RECORD_DOCUMENT_RESPONSE", {});
      const preparing = await f.assistedCase();

      const hoursAgo = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString();
      // The Intaker's is logged last but happened first.
      await f.logContact(f.siteCoordinator, office, {
        ...SAMPLE_CONTACT(), contactedAt: hoursAgo(1), method: "text", outcome: "sent", note: "Someone else's note.",
      });
      const mine = await f.logContact(f.intaker, office, {
        ...SAMPLE_CONTACT(), contactedAt: hoursAgo(2), purpose: "request_documents", outcome: "no_answer", note: "My own note.",
      });

      const list = await ok(chase(f.intaker));
      for (const id of [held, arrived, preparing, foreign, ready]) assert.equal(entryOf(list, id), undefined);
      assert.ok(list.findIndex((item) => item.caseId === office) < list.findIndex((item) => item.caseId === account));
      const since = list.map((item) => millis(item.waitingSince));
      assert.deepEqual(since, since.toSorted((a, b) => a - b));
      assert.equal(entryOf(list, account).hasAccount, true);
      assert.equal(entryOf(list, account).lastContact, null);
      assert.deepEqual(entryOf(list, account).myContacts, []);

      const entry = entryOf(list, office);
      assert.deepEqual(keysOf(entry), [
        "answers", "caseId", "clientNumber", "contact", "hasAccount", "lastContact", "missing", "myContacts", "revision", "waitingSince",
      ]);
      assert.deepEqual(keysOf(entry.answers), [
        "language", "language_also", "language_also_other", "language_other", "tp_first_name", "tp_last_name",
      ]);
      assert.equal(entry.hasAccount, false);
      assert.deepEqual(entry.missing, ["W-2", "Photo ID"]);
      assert.deepEqual(entry.contact, { phone: "2155550141", bestContactTime: ["weekday_evening"], bestContactNote: "After 6 pm." });
      assert.deepEqual(keysOf(entry.lastContact), ["contactedAt", "direction", "loggedByName", "method", "outcome"]);
      assert.equal(entry.lastContact.loggedByName, "Avery Lin");
      assert.equal(entry.lastContact.method, "text");
      assert.equal(entry.lastContact.outcome, "sent");
      assert.equal(entry.myContacts.length, 1);
      assert.deepEqual(keysOf(entry.myContacts[0]), [
        "contactedAt", "direction", "editedAt", "id", "method", "note", "otherName", "outcome", "purpose", "revision", "withWhom",
      ]);
      assert.equal(entry.myContacts[0].id, mine.contactId);
      assert.equal(entry.myContacts[0].note, "My own note.");
      const text = JSON.stringify(list);
      for (const hidden of ["2155550142", "9 Sample Court", "Someone else's note."]) assert.equal(text.includes(hidden), false, hidden);

      // Neither a contact nor another document restarts the wait.
      const asked = await one(f, "select created_at from public.document_requests where id=$1", [oldest]);
      assert.equal(millis(entry.waitingSince), millis(asked.created_at));
      await f.logContact(f.intaker, office, { ...SAMPLE_CONTACT(), outcome: "left_voicemail" });
      await f.act(f.intaker, office, "RECORD_DOCUMENT_RESPONSE", { requestId: newer });
      const after = entryOf(await ok(chase(f.intaker)), office);
      assert.equal(after.waitingSince, entry.waitingSince);
      assert.deepEqual(after.missing, ["W-2"]);
      assert.equal(after.lastContact.loggedByName, "Rowan Price");
      assert.equal(after.myContacts.length, 2);
    });

    await t.test("open help requests hold exactly the named fields", async () => {
      const { itemId, caseId } = await f.seedAssistance();
      const alone = await helpItem(f, null, "Translate a letter");
      const taken = await helpItem(f, caseId, "Already taken");
      await f.actAssistance(f.siteCoordinator, taken, "CLAIM", "");
      const list = await ok(help(f.intaker));
      assert.equal(list.some((item) => item.id === taken), false);
      const named = list.find((item) => item.id === itemId);
      const keys = ["clientNumber", "firstName", "id", "language", "lastName", "revision", "title", "waitingSince"];
      assert.deepEqual(keysOf(named), keys);
      const row = await one(f, "select client_number,answers from public.cases where id=$1", [caseId]);
      assert.equal(named.clientNumber, row.client_number);
      assert.equal(named.firstName, row.answers.tp_first_name);
      assert.equal(named.lastName, row.answers.tp_last_name);
      assert.equal(named.revision, 1);
      const nobody = list.find((item) => item.id === alone);
      assert.deepEqual(keysOf(nobody), keys);
      assert.deepEqual([nobody.clientNumber, nobody.firstName, nobody.lastName], [null, null, null]);
      const text = JSON.stringify(list);
      for (const hidden of ["555-0123", f.sampleAssistance.contactPreference, caseId]) assert.equal(text.includes(hidden), false, hidden);
    });

    await t.test("each function refuses who can't use it: capability, clearance, pause", async () => {
      const readers = [
        ["waiting", waiting, f.preparer, [greeter.client, f.intaker, f.applicantA]],
        ["find", (client) => find(client, "garcia"), f.intaker, [f.preparer, f.reviewer, greeter.client, f.applicantA]],
        ["documents", (client) => documents(client, handed), f.intaker, [f.preparer, f.reviewer, greeter.client, f.applicantA]],
        ["chase", chase, f.intaker, [f.preparer, f.reviewer, greeter.client, f.applicantA]],
        ["help", help, f.intaker, [f.preparer, f.reviewer, greeter.client, f.applicantA]],
      ];
      for (const [name, read, allowed, others] of readers) {
        await ok(read(allowed));
        for (const client of others) await refused(read(client), "FORBIDDEN", name);
        await refused(read(uncleared.client), "NOT_CLEARED", name);
      }
      await f.sql("update public.workspaces set paused_at=now() where id=$1", [f.workspaceId]);
      try {
        for (const [name, read, allowed] of readers) await refused(read(allowed), "PAUSED", name);
      } finally {
        await f.sql("update public.workspaces set paused_at=null where id=$1", [f.workspaceId]);
      }
    });

    await t.test("signals: a case enters, changes in and leaves a waiting list", async () => {
      const everyone = targets(null);
      const { caseId } = await f.draftCase(f.applicantA);
      await f.act(f.applicantA, caseId, "SUBMIT", { confirmed: true });
      assert.deepEqual(await signalsOf(f, () => f.act(f.siteCoordinator, caseId, "START_SCREENING", {})), [], "not waiting yet");
      const checks = await f.checksFor(caseId);
      assert.deepEqual(await signalsOf(f, () => f.act(f.siteCoordinator, caseId, "VERIFY_INTAKE", { checks })), everyone, "enters");
      const labelId = await starterLabel(f);
      const setLabel = (on) => signalsOf(f, () => ok(f.setCaseLabel(f.siteCoordinator, caseId, labelId, on)));
      assert.deepEqual(await setLabel(true), everyone, "a label on a waiting case");
      assert.deepEqual(await signalsOf(f, () => f.act(f.siteCoordinator, caseId, "REMIND", {})), everyone, "a new revision");
      assert.deepEqual(await signalsOf(f, () => f.act(f.preparer, caseId, "CLAIM_PREPARATION", {})), everyone, "claimed");
      assert.deepEqual(await setLabel(false), [], "a label on a case in preparation");
      assert.deepEqual(
        await signalsOf(f, () => assign(f, caseId, "preparer", preparer2.personId, f.preparerId)),
        targets(f.preparerId),
        "reassigned preparer",
      );
      assert.deepEqual(
        await signalsOf(f, () => f.act(preparer2.client, caseId, "SUBMIT_REVIEW", { questionnaire: PREPARER })),
        everyone,
        "sent to review",
      );
      assert.deepEqual(await signalsOf(f, () => f.act(f.reviewer, caseId, "CLAIM_REVIEW", {})), everyone, "review claimed");
      assert.deepEqual(
        await signalsOf(f, () => assign(f, caseId, "reviewer", reviewer2.personId, f.reviewerId)),
        targets(f.reviewerId),
        "reassigned reviewer",
      );
      const assigned = await f.readyCase();
      assert.deepEqual(await signalsOf(f, () => assign(f, assigned, "preparer", f.preparerId, null)), everyone, "assigned");
      assert.deepEqual(
        await signalsOf(f, () => f.act(f.preparer, assigned, "REQUEST_DOCUMENT", f.sampleRequest)),
        [],
        "a document asked for in preparation",
      );
      assert.deepEqual(await signalsOf(f, () => setPhones(f, assigned, "2155550172")), [], "a phone in preparation");
      assert.deepEqual(await signalsOf(f, () => f.logContact(f.preparer, assigned, SAMPLE_CONTACT())), [], "a contact in preparation");
      assert.deepEqual(await signalsOf(f, () => f.sql("delete from public.cases where id=$1", [ready])), [], "a deleted case");
    });

    await t.test("signals: a help request opens, is claimed and is resolved", async () => {
      let itemId;
      assert.deepEqual(await signalsOf(f, async () => (itemId = await helpItem(f, null))), targets(null));
      assert.deepEqual(await signalsOf(f, () => f.actAssistance(f.intaker, itemId, "CLAIM", "")), targets(null));
      assert.deepEqual(await signalsOf(f, () => f.actAssistance(f.intaker, itemId, "RESOLVE", "Done.")), targets(f.intakerId));
    });

    await t.test("signals: everything the list of clients waiting for documents shows", async () => {
      const everyone = targets(null);
      const caseId = await officeCase(f);
      assert.deepEqual(await signalsOf(f, () => askFor(f, caseId, ["W-2"])), everyone, "enters");
      assert.deepEqual(await signalsOf(f, () => askFor(f, caseId, ["Photo ID"])), everyone, "asked for another");
      assert.deepEqual(await signalsOf(f, () => setPhones(f, caseId, "2155550171")), everyone, "a changed phone");
      let contactId;
      const entry = { ...SAMPLE_CONTACT(), outcome: "no_answer" };
      assert.deepEqual(
        await signalsOf(f, async () => ({ contactId } = await f.logContact(f.intaker, caseId, entry))),
        everyone,
        "a contact logged",
      );
      assert.deepEqual(
        await signalsOf(f, () => f.editContact(f.intaker, contactId, { ...entry, outcome: "left_voicemail" })),
        everyone,
        "a contact corrected",
      );
      const ids = [await requestId(f, caseId, "W-2"), await requestId(f, caseId, "Photo ID")];
      for (const id of ids)
        assert.deepEqual(
          await signalsOf(f, () => f.act(f.intaker, caseId, "RECORD_DOCUMENT_RESPONSE", { requestId: id })),
          everyone,
          "received",
        );
      await f.act(f.siteCoordinator, caseId, "VERIFY_DOCUMENT", { requestId: ids[0] });
      assert.deepEqual(
        await signalsOf(f, () => f.act(f.siteCoordinator, caseId, "VERIFY_DOCUMENT", { requestId: ids[1] })),
        everyone,
        "leaves",
      );
    });

    await t.test("signals: who reads them, and what they hold", async () => {
      const read = async (client) => ok(client.from("case_access_signals").select("*").order("id"));
      const stored = (
        await f.sql("select id::int,person_id from public.case_access_signals where workspace_id=$1 order by id", [f.workspaceId])
      ).rows;
      const visibleTo = (personId) =>
        stored.filter((row) => row.person_id === null || row.person_id === personId).map((row) => row.id);
      assert.ok(stored.some((row) => row.person_id === null) && stored.some((row) => row.person_id === f.preparerId));
      const rows = await read(greeter.client);
      assert.deepEqual(rows.map((row) => row.id), visibleTo(greeter.personId));
      for (const row of rows) assert.deepEqual(keysOf(row), ["created_at", "id", "person_id", "workspace_id"]);
      assert.deepEqual((await read(f.preparer)).map((row) => row.id), visibleTo(f.preparerId));
      assert.deepEqual((await read(f.siteCoordinator)).map((row) => row.id), visibleTo(f.siteCoordinatorId));
      for (const client of [f.applicantA, uncleared.client]) assert.deepEqual(await read(client), []);
      assert.equal((await read(f.foreignStaff)).some((row) => row.workspace_id === f.workspaceId), false);
      for (const client of [f.preparer, f.siteCoordinator]) {
        const { error } = await client.from("case_access_signals").insert({ workspace_id: f.workspaceId });
        assert.equal(error?.code, "42501", "no direct insert");
      }
    });

    await t.test("signals: a new one clears at most fifty old ones, and never waits for another", async () => {
      const [a, b] = [await quickCase(f, { stage: "preparation_ready" }), await quickCase(f, { stage: "preparation_ready" })];
      const touch = "update public.cases set revision=revision+1 where id=$1";
      const addOld =
        "insert into public.case_access_signals(workspace_id,created_at) select $1,now()-interval '25 hours' from generate_series(1,60)";
      // In one transaction, so no other test file's signal clears these rows.
      await f.sql("begin");
      try {
        await f.sql(addOld, [f.workspaceId]);
        await f.sql(touch, [a]);
        const { n } = await one(
          f,
          "select count(*)::int as n from public.case_access_signals where workspace_id=$1 and created_at<now()-interval '1 day'",
          [f.workspaceId],
        );
        assert.equal(n, 10);
      } finally {
        await f.sql("rollback");
      }
      // The first signal is still open and holds the old rows it clears; the
      // second passes over them.
      await f.sql(addOld, [f.workspaceId]);
      const other = await openDatabase({ kind: "test" });
      try {
        await other.query("begin");
        await other.query(touch, [a]);
        await f.sql("begin");
        try {
          await f.sql("set local lock_timeout='2s'");
          await f.sql(touch, [b]);
        } finally {
          await f.sql("rollback");
        }
        await other.query("commit");
      } finally {
        await other.end();
      }
    });

    // The two helpers the policies and the RPCs of 078 share.
    const people = {
      preparer: f.preparerUserId, preparer2: preparer2.userId, reviewer: f.reviewerUserId, reviewer2: reviewer2.userId,
      intaker: f.intakerUserId, greeter: greeter.userId, coordinator: coordinator.userId, admin: f.siteCoordinatorUserId,
      uncleared: uncleared.userId, client: f.applicantAUserId, foreign: f.foreignStaffUserId,
    };
    const seesAll = async (userId) => (await asUser(f, userId, "select vitally_policy.sees_all_cases() as answer"))[0].answer;
    const holders = async (caseId, expected, step) => {
      const found = [];
      for (const [name, userId] of Object.entries(people))
        if ((await asUser(f, userId, "select id from vitally_policy.my_case_ids() id")).some((row) => row.id === caseId))
          found.push(name);
      assert.deepEqual(found, expected, step);
    };

    await t.test("who sees every case, and who is asking", async () => {
      const officeAdmin = await f.staff({ key: "cv_admin", name: "Drew Ellison", capabilities: ["admin"] });
      assert.equal(await seesAll(officeAdmin.userId), true, "an admin who is not a site coordinator");
      for (const [name, userId] of Object.entries(people))
        assert.equal(await seesAll(userId), ["coordinator", "admin", "foreign"].includes(name), name);
      const me = async (userId) => (await asUser(f, userId, "select vitally_policy.my_person_id() as id"))[0].id;
      assert.equal(await me(f.preparerUserId), f.preparerId);
      assert.equal(await me(f.applicantAUserId), null);
    });

    await t.test("whose case it is, from the claim to the end of the season", async () => {
      const caseId = await f.readyCase();
      await holders(caseId, [], "waiting");
      await f.act(f.preparer, caseId, "CLAIM_PREPARATION", {});
      await holders(caseId, ["preparer"], "claimed");
      await assign(f, caseId, "preparer", preparer2.personId, f.preparerId);
      await holders(caseId, ["preparer2"], "reassigned");
      await f.act(preparer2.client, caseId, "SUBMIT_REVIEW", { questionnaire: PREPARER });
      await f.act(f.reviewer, caseId, "CLAIM_REVIEW", {});
      await f.act(f.reviewer, caseId, "REQUEST_CORRECTIONS", { findings: "A fictional finding." });
      await holders(caseId, ["preparer2", "reviewer"], "corrections");
      const itemId = await helpItem(f, caseId);
      await holders(caseId, ["preparer2", "reviewer"], "an open help request");
      await f.actAssistance(f.intaker, itemId, "CLAIM", "");
      await holders(caseId, ["preparer2", "reviewer", "intaker"], "a claimed help request");
      await f.actAssistance(f.intaker, itemId, "RESOLVE", "Done.");
      await holders(caseId, ["preparer2", "reviewer"], "a resolved help request");
      await f.act(preparer2.client, caseId, "RESUBMIT_REVIEW", { questionnaire: PREPARER, resolution: "Corrected." });
      await f.act(f.reviewer, caseId, "APPROVE_REVIEW", { questionnaire: REVIEWER });
      await f.act(f.siteCoordinator, caseId, "MARK_READY_TO_EFILE", { confirmed: true });
      await f.act(f.siteCoordinator, caseId, "MARK_EFILED", { confirmed: true, methods: { federal: "paper", state: "paper" } });
      assert.equal((await one(f, "select stage from public.cases where id=$1", [caseId])).stage, "accepted");
      await holders(caseId, ["preparer2", "reviewer"], "accepted");

      const closed = await f.readyCase();
      await f.act(f.preparer, closed, "CLAIM_PREPARATION", {});
      await f.sql("update public.cases set stage='closed',closing_reason='duplicate' where id=$1", [closed]);
      await holders(closed, ["preparer"], "closed");

      // An uncleared preparer holds nothing, and a client's draft is nobody's.
      const theirs = await quickCase(f, { stage: "preparing" });
      await f.sql("update public.cases set preparer_id=$2 where id=$1", [theirs, uncleared.personId]);
      await holders(theirs, [], "an uncleared preparer");
      const { caseId: draft } = await f.draftCase(f.applicantB);
      await f.sql("update public.assistance_items set status='assigned',assignee_person_id=$2 where id=$1", [
        await helpItem(f, draft),
        f.intakerId,
      ]);
      await holders(draft, [], "a client's draft");

      // The next season, with the same people on its roster.
      const past = await officeWaiting(f, ["Photo ID"]);
      await rename(f, past, "Zenobia", "Pastseason");
      const pastReady = await f.readyCase();
      await f.sql("update public.workspaces set current_season=current_season+1 where id=$1", [f.workspaceId]);
      await f.clearStaff(f.siteCoordinatorId, ["admin", "followup"], f.workspaceId, { siteCoordinator: true });
      await f.clearStaff(f.preparerId, ["prepare"]);
      await f.clearStaff(preparer2.personId, ["prepare"]);
      await f.clearStaff(f.reviewerId, ["review"]);
      await f.clearStaff(f.intakerId, ["receive_documents", "assist"]);
      for (const id of [caseId, closed]) await holders(id, [], "the season before");
      assert.equal(await seesAll(f.siteCoordinatorUserId), true);
      assert.equal(await seesAll(f.preparerUserId), false);
      assert.equal(entryOf(await ok(waiting(f.preparer)), pastReady), undefined);
      assert.equal(entryOf(await ok(chase(f.intaker)), past), undefined);
      assert.deepEqual(await ok(find(f.intaker, "zenobia")), { clients: [], more: false });
      assert.deepEqual(refusal(await documents(f.intaker, past)), refusal(await documents(f.intaker, randomUUID())));
    });
  } finally {
    await f.close();
  }
});

// One case with at least one row in every table of its own, left at Ready to
// exit by the real actions. Two tables no action fills here are written
// directly.
async function wholeCase(f) {
  const caseId = await f.readyCase();
  const prepare = (type, payload) => f.act(f.preparer, caseId, type, payload);
  const office = (type, payload) => f.act(f.siteCoordinator, caseId, type, payload);
  await prepare("CLAIM_PREPARATION", {});
  await prepare("REQUEST_DOCUMENT", f.sampleRequest);
  await f.act(f.applicantA, caseId, "RESPOND_DOCUMENT", {});
  await prepare("VERIFY_DOCUMENT", {});
  await prepare("SAVE_PREPARER_FIELDS", { basedOnVersion: 0, fields: { incomeW2s: true } });
  await prepare("RECORD_MATERIALS", { received: ["w2"] });
  await prepare("SET_DOCUMENT_CARD", { slotId: "photo_id.tp", status: "received" });
  await prepare("UPDATE_CONTACT", { bestContactNote: "After 6 pm." });
  await f.logContact(f.preparer, caseId, SAMPLE_CONTACT());
  await ok(f.setCaseLabel(f.siteCoordinator, caseId, await starterLabel(f), true));
  await ok(f.setClientFolder(f.siteCoordinator, caseId, "https://pcdc-example.sharepoint.com/:f:/s/clients/Ab12"));
  await prepare("SUBMIT_REVIEW", { questionnaire: PREPARER });
  await f.act(f.reviewer, caseId, "CLAIM_REVIEW", {});
  await f.act(f.reviewer, caseId, "APPROVE_REVIEW", { questionnaire: REVIEWER });
  await office("MARK_READY_TO_EFILE", { confirmed: true });
  await office("MARK_EFILED", { confirmed: true, methods: { federal: "efile", state: "efile" } });
  const { day } = await one(f, "select (now() at time zone 'America/New_York')::date::text as day");
  await office("RECORD_FILING_RESULT", {
    confirmed: true,
    results: { federal: { result: "accepted", date: day }, state: { result: "rejected", date: day, code: "IND-031-04" } },
    fixNote: "Fictional note: correct the dependent's SSN.",
  });
  await office("RETURN_TO_SIGNING", { confirmed: true, remarks: "Corrected dependent SSN" });
  const followup = await one(
    f,
    `${lockCaseFirst("$2")}
     insert into public.admin_followups(workspace_id,case_id,request_id,assignee_person_id,reason,created_by_person_id)
      select $1,${lockedCaseId("$2")},r.id,$3,'Office contact needed',$4 from public.document_requests r where r.case_id=$2 returning id`,
    [f.workspaceId, caseId, f.siteCoordinatorId, f.preparerId],
  );
  // An old contact attempt is never stored: the contact log's own test moves
  // every attempt in the database (031), so each read adds this one inside its
  // own transaction.
  const attempt = [
    `insert into public.contact_attempts(workspace_id,case_id,followup_id,actor_user_id,actor_person_id,outcome)
      values($1,$2,$3,$4,$5,'no_answer')`,
    [f.workspaceId, caseId, followup.id, f.siteCoordinatorUserId, f.siteCoordinatorId],
  ];
  return { caseId, attempt };
}

test("case visibility: who reads a case's rows, over its whole life", async (t) => {
  const f = await createDatabaseFixture();
  try {
    await f.setClientDocumentsLink();
    const staff = (key, name, capabilities, options) => f.staff({ key, name, capabilities, ...options });
    const preparer2 = await staff("life_preparer", "Jordan Park", ["prepare"]);
    const greeter = await staff("life_greeter", "Casey Rivera", []);
    const coordinator = await staff("life_coordinator", "Morgan Lee", ["prepare"], { siteCoordinator: true });
    const officeAdmin = await staff("life_admin", "Drew Ellison", ["admin"]);
    const uncleared = await staff("life_uncleared", "Quinn Harlow", ["prepare"], { cleared: false });
    const people = {
      preparer: f.preparerUserId, preparer2: preparer2.userId, reviewer: f.reviewerUserId, intaker: f.intakerUserId,
      greeter: greeter.userId, coordinator: coordinator.userId, admin: officeAdmin.userId, lead: f.siteCoordinatorUserId,
      uncleared: uncleared.userId, clientB: f.applicantBUserId, foreign: f.foreignStaffUserId,
    };
    const OFFICE = ["coordinator", "admin", "lead"];
    // What the client reads of their own case (nothing here changes for them).
    const CLIENT_TABLES = ["cases", "case_contacts", "case_document_cards", "client_events", "document_requests", "documents"];
    const { caseId, attempt } = await wholeCase(f);
    const rowsFor = (userId) => rowsOfCase(f, userId, caseId, undefined, attempt);
    const itemId = await helpItem(f, caseId);

    // The readable tables are all or none for each person; a help request is
    // read by its holder and the office only.
    const check = async (step, volunteers, holder = null) => {
      const total = await rowsFor(null);
      for (const [table, n] of Object.entries(total)) assert.ok(n > 0, `${step}: the case has rows in ${table}`);
      const none = Object.fromEntries(Object.keys(total).map((table) => [table, 0]));
      for (const [name, userId] of Object.entries(people)) {
        const office = OFFICE.includes(name);
        const expected = office || volunteers.includes(name) ? { ...total } : { ...none };
        expected.assistance_items = office || name === holder ? total.assistance_items : 0;
        assert.deepEqual(await rowsFor(userId), expected, `${step}: ${name}`);
      }
      const client = { ...none };
      for (const table of CLIENT_TABLES) client[table] = total[table];
      assert.deepEqual(await rowsFor(f.applicantAUserId), client, `${step}: the client`);
    };
    const move = (stage, changes = {}) => {
      const row = { stage, documents_origin: null, hold_origin: null, closing_reason: null, ...changes };
      const keys = Object.keys(row);
      return f.sql(
        `update public.cases set ${keys.map((key, i) => `${key}=$${i + 2}`).join(",")} where id=$1`,
        [caseId, ...Object.values(row)],
      );
    };
    const help = (status, personId) =>
      f.sql("update public.assistance_items set status=$2,assignee_person_id=$3 where id=$1", [itemId, status, personId]);

    await t.test("each step", async () => {
      await move("preparation_ready", { preparer_id: null, reviewer_id: null });
      await check("waiting for a preparer", []);
      await f.sql("update public.document_requests set status='open' where case_id=$1", [caseId]);
      await move("awaiting_documents", { documents_origin: "preparation_ready" });
      await check("waiting for documents", []);
      await move("on_hold", { documents_origin: "preparation_ready", hold_origin: "awaiting_documents" });
      await check("on hold", []);
      await move("preparing", { preparer_id: f.preparerId });
      await check("preparing", ["preparer"]);
      await move("review_ready");
      await check("pending review", ["preparer"]);
      await move("reviewing", { reviewer_id: f.reviewerId });
      await check("reviewing", ["preparer", "reviewer"]);
      await move("corrections_required");
      await check("corrections", ["preparer", "reviewer"]);
      await move("reviewing");
      await check("resubmitted", ["preparer", "reviewer"]);
      await assign(f, caseId, "preparer", preparer2.personId, f.preparerId);
      await check("preparer reassigned", ["preparer2", "reviewer"]);
      await help("assigned", f.preparerId);
      await check("the former preparer holds its help request", ["preparer", "preparer2", "reviewer"], "preparer");
      await help("resolved", f.preparerId);
      await check("the former preparer resolved it", ["preparer2", "reviewer"]);
      await help("assigned", f.intakerId);
      await check("help request claimed", ["preparer2", "reviewer", "intaker"], "intaker");
      await help("resolved", f.intakerId);
      await check("help request resolved", ["preparer2", "reviewer"]);
      for (const stage of ["review_approved", "ready_to_efile", "efiled", "rejected", "accepted"]) {
        await move(stage);
        await check(stage, ["preparer2", "reviewer"]);
      }
      await move("closed", { closing_reason: "other" });
      await check("closed", ["preparer2", "reviewer"]);
    });

    await t.test("the tables nobody reads directly refuse everyone", async () => {
      for (const table of NO_DIRECT_READ_CASE_TABLES) {
        assert.equal((await rowsOfCase(f, null, caseId, [table]))[table], 1, `the case has a row in ${table}`);
        for (const [name, userId] of Object.entries({ ...people, client: f.applicantAUserId }))
          await assert.rejects(
            rowsOfCase(f, userId, caseId, [table]),
            (error) => (error.cause ?? error).code === "42501",
            `${name} reads ${table}`,
          );
      }
    });

    await t.test("a help request with no case: its holder and the office", async () => {
      const loose = await helpItem(f, null);
      const readers = async () => {
        const found = [];
        for (const [name, userId] of Object.entries(people))
          if ((await asUser(f, userId, `select id from public.assistance_items where id='${loose}'`)).length) found.push(name);
        return found;
      };
      assert.deepEqual(await readers(), OFFICE, "open");
      await f.actAssistance(f.intaker, loose, "CLAIM", "");
      assert.deepEqual(await readers(), ["intaker", ...OFFICE], "claimed");
      await f.actAssistance(f.intaker, loose, "RESOLVE", "Done.");
      assert.deepEqual(await readers(), OFFICE, "resolved");
    });

    await t.test("the label names: every cleared person", async () => {
      const { n } = await one(f, "select count(*)::int as n from public.case_labels where workspace_id=$1", [f.workspaceId]);
      assert.ok(n > 0);
      for (const [name, userId] of Object.entries(people)) {
        const rows = await asUser(f, userId, `select id from public.case_labels where workspace_id='${f.workspaceId}'`);
        assert.equal(rows.length, ["uncleared", "clientB", "foreign"].includes(name) ? 0 : n, name);
      }
    });

    await t.test("each check runs once per statement", async () => {
      const CHECKS = ["sees_all_cases(", "my_case_ids("];
      // Every plan node that calls a check, with how often it ran.
      const callsIn = async (table) => {
        const [row] = await asUser(f, f.preparerUserId, `explain (analyze,verbose,timing off,format json) select * from public.${table}`);
        const answer = row["QUERY PLAN"];
        const calls = Object.fromEntries(CHECKS.map((call) => [call, []]));
        const visit = (node) => {
          const text = Object.entries(node)
            .filter(([key]) => key !== "Plans")
            .map(([, value]) => String(value))
            .join(" ");
          for (const call of CHECKS) if (text.includes(call)) calls[call].push(node["Actual Loops"]);
          (node.Plans ?? []).forEach(visit);
        };
        visit((typeof answer === "string" ? JSON.parse(answer) : answer)[0].Plan);
        return calls;
      };
      for (let i = 0; i < 3; i += 1) await f.readyCase();
      assert.deepEqual(await callsIn("cases"), { "sees_all_cases(": [1], "my_case_ids(": [1] });
      // Another table joins cases, whose own policy has the pair too. No call
      // runs more than once, whatever the number of rows.
      for (const table of CASE_TABLES.filter((name) => name !== "cases")) {
        const calls = await callsIn(table);
        for (const call of CHECKS) {
          assert.ok(calls[call].length > 0, `${table} calls ${call})`);
          assert.ok(calls[call].every((loops) => loops <= 1), `${table} ${call}) ran ${calls[call]}`);
        }
      }
    });

    await t.test("the next season: the office and the client only", async () => {
      await move("accepted");
      await f.sql("update public.workspaces set current_season=current_season+1 where id=$1", [f.workspaceId]);
      const again = [
        [f.siteCoordinatorId, ["admin", "followup"], { siteCoordinator: true }],
        [coordinator.personId, ["prepare"], { siteCoordinator: true }],
        [officeAdmin.personId, ["admin"]],
        [f.preparerId, ["prepare"]],
        [preparer2.personId, ["prepare"]],
        [f.reviewerId, ["review"]],
        [f.intakerId, ["receive_documents", "assist"]],
        [greeter.personId, []],
      ];
      for (const [personId, capabilities, options] of again)
        await f.clearStaff(personId, capabilities, f.workspaceId, options);
      await check("next season", []);
    });
  } finally {
    await f.close();
  }
});
