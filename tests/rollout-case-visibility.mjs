import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createStore } from "../src/supabase-store.mjs";
import { createDatabaseFixture, PREPARER, SAMPLE_CONTACT } from "./support/database-fixture.mjs";
import { assign, helpItem, holdHelp, officeCase, officeWaiting, requestId } from "./support/case-visibility.mjs";

// OpenSpec change limit-case-visibility (#162), design D5 and D8: the new site
// is deployed between two migrations, so it must show each person the same at
// 077 (the read functions) as at 078 (the narrower access). CI's database job
// runs this file at both. It is not one of the database suite's files
// (tests/database*.mjs), and it asserts only on its own workspace.

// The six cases, by the client numbers a new workspace gives them.
const CLIENTS = Object.freeze({
  1: "Ash", // Taylor Brooks is preparing it; its help request is open
  2: "Birch", // waits for a preparer
  3: "Cedar", // Taylor Brooks prepared it; it waits for a reviewer
  4: "Dogwood", // the same, and Jamie Ellis is reviewing it
  5: "Elm", // waits for two documents
  6: "Fir", // Jordan Park is preparing it; Rowan Price holds its help request
});
const EVERY_CASE = [1, 2, 3, 4, 5, 6];
const NO = "FORBIDDEN";

// A Reviewer's role includes preparing.
// What each person's screens are given: the case list, the help requests, and
// what each function answers (or the refusal, for a list their role hasn't).
const EXPECTED = Object.freeze({
  preparer: { cases: [1, 3, 4], opens: [1, 3, 4], help: [], waiting: ["2 preparation"], owing: NO, openHelp: NO, search: NO, documents: NO },
  reviewer: { cases: [4], opens: [4], help: [], waiting: ["2 preparation", "3 review"], owing: NO, openHelp: NO, search: NO, documents: NO },
  intaker: { cases: [6], opens: [6], help: ["Fir help"], waiting: NO, owing: [5], openHelp: ["1 Ash help"], search: ["5 Elm"], documents: ["5 1099-INT", "5 W-2"] },
  greeter: { cases: [], opens: [], help: [], waiting: NO, owing: NO, openHelp: NO, search: NO, documents: NO },
  admin: { cases: EVERY_CASE, opens: EVERY_CASE, help: ["Ash help", "Fir help"], waiting: NO, owing: [5], openHelp: ["1 Ash help"], search: ["5 Elm"], documents: ["5 1099-INT", "5 W-2"] },
  siteCoordinator: { cases: EVERY_CASE, opens: EVERY_CASE, help: ["Ash help", "Fir help"], waiting: NO, owing: [5], openHelp: ["1 Ash help"], search: ["5 Elm"], documents: ["5 1099-INT", "5 W-2"] },
});

const orRefused = async (read) => {
  try {
    return await read();
  } catch (error) {
    if (error?.code !== NO) throw error;
    return NO;
  }
};
const byNumber = (list) => list.map((record) => record.clientNumber).toSorted((a, b) => a - b);

async function screensOf(store, caseIds) {
  const me = { person: await store.getPrincipal() };
  const opens = [];
  for (const [number, id] of Object.entries(caseIds))
    try {
      assert.equal((await store.getCase(id, me)).clientNumber, Number(number));
      opens.push(Number(number));
    } catch (error) {
      if (error?.code !== "NOT_FOUND") throw error;
    }
  const requests = async () => {
    const { clientNumber, requests: open } = await store.clientDocuments(caseIds[5]);
    // Asked for in one action, so their order is not fixed.
    return open.map(({ title }) => `${clientNumber} ${title}`).toSorted();
  };
  return {
    cases: byNumber(await store.listCases(me)),
    opens,
    help: (await store.listAssistance(me)).map((item) => item.title).toSorted(),
    waiting: await orRefused(async () => (await store.listWaiting()).map((entry) => `${entry.clientNumber} ${entry.queue}`).toSorted()),
    owing: await orRefused(async () => byNumber(await store.listDocumentsWaiting())),
    openHelp: await orRefused(async () => (await store.listOpenHelp()).map((entry) => `${entry.clientNumber} ${entry.title}`)),
    search: await orRefused(async () => (await store.findClient("Elm")).clients.map((entry) => `${entry.clientNumber} ${entry.lastName}`)),
    documents: await orRefused(requests),
  };
}

test("the site shows each person the same before and after access narrows", async (t) => {
  const f = await createDatabaseFixture();
  try {
    const second = await f.staff({ key: "rollout_preparer", name: "Jordan Park", capabilities: ["prepare"] });
    const greeter = await f.staff({ key: "rollout_greeter", name: "Casey Rivera", capabilities: [] });
    const admin = await f.staff({ key: "rollout_admin", name: "Drew Ellison", capabilities: ["admin"] });

    // In order: a submitted case takes the next client number.
    const caseIds = {};
    for (const [number, lastName] of Object.entries(CLIENTS)) {
      const id = Number(number) === 5 ? await officeWaiting(f, ["W-2", "1099-INT"]) : await officeCase(f);
      await f.sql("update public.cases set answers=answers||$2::jsonb where id=$1", [
        id,
        JSON.stringify({ tp_first_name: "Robin", tp_last_name: lastName }),
      ]);
      caseIds[number] = id;
    }
    for (const number of [1, 3, 4]) await f.act(f.preparer, caseIds[number], "CLAIM_PREPARATION", {});
    for (const number of [3, 4]) await f.act(f.preparer, caseIds[number], "SUBMIT_REVIEW", { questionnaire: PREPARER });
    await f.act(f.reviewer, caseIds[4], "CLAIM_REVIEW", {});
    await assign(f, caseIds[6], "preparer", second.personId, null);
    await helpItem(f, caseIds[1], "Ash help");
    const held = await holdHelp(f, caseIds[6], f.intakerId);
    await f.sql("update public.assistance_items set title='Fir help' where id=$1", [held]);

    const stores = {
      preparer: createStore(f.preparer),
      reviewer: createStore(f.reviewer),
      intaker: createStore(f.intaker),
      greeter: createStore(greeter.client),
      admin: createStore(admin.client),
      siteCoordinator: createStore(f.siteCoordinator),
    };
    for (const [role, expected] of Object.entries(EXPECTED))
      await t.test(`the ${role}'s lists`, async () => {
        assert.deepEqual(await screensOf(stores[role], caseIds), expected);
      });

    await t.test("a Preparer claims a waiting case with its row's revision", async () => {
      const store = stores.preparer;
      const [entry] = await store.listWaiting();
      await store.act({ actionId: randomUUID(), caseId: entry.caseId, expectedRevision: entry.revision, type: "CLAIM_PREPARATION", payload: {} });
      const me = { person: await store.getPrincipal() };
      assert.deepEqual(byNumber(await store.listCases(me)), [1, 2, 3, 4]);
      assert.deepEqual(await store.listWaiting(), []);
      assert.equal((await store.getCase(entry.caseId, me)).stage, "preparing");
    });

    await t.test("an Intaker logs and corrects a contact, then records a document", async () => {
      const store = stores.intaker;
      const mine = async () => (await store.listDocumentsWaiting()).find((entry) => entry.clientNumber === 5);
      const sample = { ...SAMPLE_CONTACT(), purpose: "request_documents", outcome: "no_answer" };
      await store.logContact({ actionId: randomUUID(), caseId: caseIds[5], entry: sample });
      const [logged, ...others] = (await mine()).myContacts;
      assert.equal(others.length, 0);
      assert.equal(logged.outcome, "no_answer");
      await store.editContact({
        actionId: randomUUID(),
        contactId: logged.id,
        expectedRevision: logged.revision,
        entry: { ...sample, outcome: "left_voicemail" },
      });
      const { myContacts, lastContact, revision, missing } = await mine();
      assert.deepEqual(myContacts.map((entry) => [entry.id, entry.outcome]), [[logged.id, "left_voicemail"]]);
      assert.equal(lastContact.outcome, "left_voicemail");
      assert.deepEqual(missing.toSorted(), ["1099-INT", "W-2"]);
      await store.act({
        actionId: randomUUID(),
        caseId: caseIds[5],
        expectedRevision: revision,
        type: "RECORD_DOCUMENT_RESPONSE",
        payload: { requestId: await requestId(f, caseIds[5], "W-2") },
      });
      assert.deepEqual((await mine()).missing, ["1099-INT"]);
      const { requests, received } = await store.clientDocuments(caseIds[5]);
      assert.deepEqual(requests.map((request) => request.title), ["1099-INT"]);
      assert.deepEqual(received.map((document) => document.requestTitle), ["W-2"]);
    });
  } finally {
    await f.close();
  }
});
