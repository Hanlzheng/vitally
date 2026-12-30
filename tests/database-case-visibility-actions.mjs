import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  applyArgs, assistanceArgs, contactArgs, createDatabaseFixture, editContactArgs, PREPARER, REVIEWER, SAMPLE_CONTACT,
} from "./support/database-fixture.mjs";
import {
  assign, CASE_TABLES, helpItem, officeCase, officeWaiting, requestId, rowsOfCase,
} from "./support/case-visibility.mjs";
import { openDatabase } from "../tools/admin/database.mjs";
import { ASSISTANCE_ACTIONS, CASE_ACTIONS } from "../src/contracts.mjs";

// OpenSpec change limit-case-visibility (#162), migration 078: an action on a
// case its sender can't read answers as one on an id that doesn't exist, except
// a claim from the waiting list and an Intaker's calls and documents. The lock
// decides, on the locked row, after the stored receipt.

const NOT_FOUND = Object.freeze({ code: "VT002", message: "NOT_FOUND", details: null, hint: null });
const one = async (f, text, values) => (await f.sql(text, values)).rows[0];
const count = async (f, table, caseId) =>
  (await one(f, `select count(*)::int as n from public.${table} where case_id=$1`, [caseId])).n;
const refusal = ({ data, error }) => {
  assert.equal(data, null, "refused");
  return { code: error.code, message: error.message, details: error.details, hint: error.hint };
};
const ok = async (promise, label = "") => {
  const { data, error } = await promise;
  assert.equal(error, null, `${label} ${error?.code} ${error?.message} ${error?.details}`);
  return data;
};
const refused = async (promise, message, label) => {
  const { data, error } = await promise;
  assert.equal(data, null, label);
  assert.equal(error?.message, message, label);
};
const hidden = async (promise, label) => assert.deepEqual(refusal(await promise), NOT_FOUND, label);
const apply = (client, args) => client.rpc("vitally_apply_action", args);
const log = (client, args) => client.rpc("vitally_log_contact", args);
const correct = (client, args) => client.rpc("vitally_edit_contact", args);
const helpAction = (client, args) => client.rpc("vitally_assistance_action", args);
const revisionOf = async (f, caseId) =>
  (await one(f, "select revision::int from public.cases where id=$1", [caseId])).revision;
// An action at the case's current revision.
const send = async (f, client, caseId, type, payload = {}) =>
  apply(client, applyArgs({ caseId, revision: await revisionOf(f, caseId), type, payload }));
const entry = (changes = {}) => ({ ...SAMPLE_CONTACT(), ...changes });
const starterLabel = async (f) =>
  (await one(f, "select id from public.case_labels where workspace_id=$1 order by name limit 1", [f.workspaceId])).id;
// The edits a person on the case may make, besides logging and correcting.
const EDITS = Object.freeze([
  ["UPDATE_CONTACT", { bestContactNote: "After 7 pm." }],
  ["RECORD_MATERIALS", { received: ["w2"] }],
  ["SET_DOCUMENT_CARD", { slotId: "photo_id.tp", status: "received" }],
  ["SET_DOCUMENT_GROUP", { slotId: "photo_id.tp", group: "needed" }],
]);
const toCorrections = (f, caseId) => f.act(f.reviewer, caseId, "REQUEST_CORRECTIONS", { findings: "A fictional finding." });
// Runs `body` after the workspace moves to the next season, with `people`
// ([person id, capabilities, options]) cleared for it, then moves back. A
// case's own season never changes.
async function inNextSeason(f, people, body) {
  const move = (by) =>
    f.sql("update public.workspaces set current_season=current_season+$2::int where id=$1", [f.workspaceId, by]);
  await move(1);
  try {
    for (const [personId, capabilities, options] of people) await f.clearStaff(personId, capabilities, f.workspaceId, options);
    return await body();
  } finally {
    await move(-1);
  }
}

// Two connections: `first` runs as `userId` in a transaction that stays open
// until `second` is seen waiting behind that same connection (another test
// file's waiter is never taken for ours). Returns what `second` got.
async function behind(f, userId, first, second) {
  const db = await openDatabase({ kind: "test" });
  let pending;
  try {
    const { pid } = (await db.query("select pg_backend_pid() as pid")).rows[0];
    await db.query("begin");
    await db.query("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ sub: userId, role: "authenticated" }),
    ]);
    await db.query("set local role authenticated");
    await db.query(first.text, first.values);
    pending = (async () => await second())();
    let waited = false;
    for (let i = 0; i < 100 && !waited; i += 1) {
      waited = (
        await one(f, "select exists(select 1 from pg_stat_activity where $1=any(pg_blocking_pids(pid))) as w", [pid])
      ).w;
      if (!waited) await new Promise((resolve) => setTimeout(resolve, 50));
    }
    assert.ok(waited, "the second waits for the first");
    await db.query("commit");
    return await pending;
  } finally {
    await db.query("rollback").catch(() => {});
    await db.end();
    await pending?.catch(() => {});
  }
}
const applySql = (args) => ({
  text: "select public.vitally_apply_action($1,$2,$3,$4,$5::jsonb)",
  values: Object.values(args),
});

test("case visibility: actions on a case the sender can't read", async (t) => {
  const f = await createDatabaseFixture();
  try {
    await f.setClientDocumentsLink();
    const staff = (key, name, capabilities, options) => f.staff({ key, name, capabilities, ...options });
    const preparer2 = await staff("act_preparer", "Jordan Park", ["prepare"]);
    const reviewer2 = await staff("act_reviewer", "Alex Chen", ["review"]);
    const intaker2 = await staff("act_intaker", "Riley Novak", ["receive_documents", "assist"]);
    const greeter = await staff("act_greeter", "Casey Rivera", []);
    const coordinator = await staff("act_coordinator", "Morgan Lee", ["prepare"], { siteCoordinator: true });
    const labelId = await starterLabel(f);
    const everyone = [
      [f.siteCoordinatorId, ["admin", "followup", "assist", "receive_documents"], { siteCoordinator: true }],
      [coordinator.personId, ["prepare"], { siteCoordinator: true }],
      [f.preparerId, ["prepare"]],
      [f.reviewerId, ["review"]],
      [f.intakerId, ["receive_documents", "assist"]],
      [greeter.personId, []],
    ];

    // Accepted, with an entry the preparer and one the reviewer logged.
    const acceptedCase = async () => {
      const caseId = await f.preparedCase();
      const mine = { [f.preparerId]: (await f.logContact(f.preparer, caseId, entry())).contactId };
      await f.act(f.reviewer, caseId, "CLAIM_REVIEW", {});
      mine[f.reviewerId] = (await f.logContact(f.reviewer, caseId, entry())).contactId;
      await f.act(f.reviewer, caseId, "APPROVE_REVIEW", { questionnaire: REVIEWER });
      await f.act(f.siteCoordinator, caseId, "MARK_READY_TO_EFILE", { confirmed: true });
      await f.act(f.siteCoordinator, caseId, "MARK_EFILED", {
        confirmed: true, methods: { federal: "paper", state: "paper" },
      });
      assert.equal((await one(f, "select stage from public.cases where id=$1", [caseId])).stage, "accepted");
      return { caseId, mine };
    };

    await t.test("every action on an unseen case answers as an unknown id", async () => {
      const preparing = await officeCase(f);
      await f.act(preparer2.client, preparing, "CLAIM_PREPARATION", {});
      await f.act(preparer2.client, preparing, "REQUEST_DOCUMENT", f.sampleRequest);
      const waitingForDocuments = await officeWaiting(f, ["W-2"]);
      // Accepted, then given to people who don't send anything here.
      const { caseId: accepted } = await acceptedCase();
      await f.sql("update public.cases set preparer_id=$2,reviewer_id=$3 where id=$1", [
        accepted, preparer2.personId, reviewer2.personId,
      ]);
      // Of the season before, once the workspace moves on: prepared by a sender.
      const past = await officeCase(f);
      await f.act(f.preparer, past, "CLAIM_PREPARATION", {});
      const current = { preparing, waitingForDocuments, accepted };
      const contacts = {};
      for (const [name, id] of Object.entries({ ...current, past }))
        contacts[name] = (await f.logContact(f.siteCoordinator, id, entry())).contactId;
      const openHelp = await helpItem(f, preparing);
      const claimedHelp = await helpItem(f, preparing);
      await f.actAssistance(intaker2.client, claimedHelp, "CLAIM", "");
      const pastHelp = await helpItem(f, past);

      const senders = { preparer: f.preparer, reviewer: f.reviewer, greeter: greeter.client };
      const before = await f.stateSnapshot();
      const check = async (label, known, unknown) => {
        const answers = await Promise.all([unknown(), ...known.map(([, call]) => call())]);
        answers.forEach((answer, i) =>
          assert.deepEqual(refusal(answer), NOT_FOUND, `${label}: ${i ? known[i - 1][0] : "an unknown id"}`));
      };
      const sweep = async (cases, items) => {
        for (const [sender, client] of Object.entries(senders)) {
          for (const type of [...CASE_ACTIONS, "RECORD_CONTACT", "NO_SUCH_ACTION"]) {
            const calls = [];
            for (const [name, id] of Object.entries(cases)) {
              const revision = await revisionOf(f, id);
              calls.push([name, () => apply(client, applyArgs({ caseId: id, revision, type }))]);
              calls.push([`${name}, a wrong revision`, () => apply(client, applyArgs({ caseId: id, revision: revision + 7, type }))]);
            }
            await check(`${sender} ${type}`, calls, () => apply(client, applyArgs({ caseId: randomUUID(), revision: 1, type })));
          }
          const each = (call) => Object.entries(cases).map(([name, id]) => [name, () => call(id, contacts[name])]);
          await check(`${sender} logs`, each((caseId) => log(client, contactArgs({ caseId, entry: entry() }))), () =>
            log(client, contactArgs({ caseId: randomUUID(), entry: entry() })));
          await check(
            `${sender} corrects`,
            each((_, contactId) => correct(client, editContactArgs({ contactId, revision: 1, entry: entry() }))),
            () => correct(client, editContactArgs({ contactId: randomUUID(), revision: 1, entry: entry() })),
          );
          await check(`${sender} labels`, each((caseId) => f.setCaseLabel(client, caseId, labelId, true)), () =>
            f.setCaseLabel(client, randomUUID(), labelId, true));
          for (const type of [...ASSISTANCE_ACTIONS, "NO_SUCH_ACTION"]) {
            const act = (itemId) => helpAction(client, assistanceArgs({ itemId, revision: 1, type, note: "" }));
            await check(
              `${sender} help ${type}`,
              Object.entries(items).map(([name, id]) => [name, () => act(id)]),
              () => act(randomUUID()),
            );
          }
          // Refused by capability before any case is read: alike for both.
          const close = (caseId) =>
            client.rpc("vitally_close_unsigned", {
              p_action_id: randomUUID(), p_cases: [{ caseId, revision: 1 }], p_confirmed: true,
            });
          const known = refusal(await close(Object.values(cases)[0]));
          assert.equal(known.message, "FORBIDDEN");
          assert.deepEqual(known, refusal(await close(randomUUID())));
        }
      };
      // A help request someone else holds, or of an earlier season, is no
      // different for a person who could claim one.
      const intakerTries = async (itemId) => {
        for (const type of ASSISTANCE_ACTIONS)
          await hidden(helpAction(f.intaker, assistanceArgs({ itemId, revision: 2, type, note: "Done." })), `intaker ${type}`);
      };
      await sweep(current, { openHelp, claimedHelp });
      for (const itemId of [claimedHelp, randomUUID()]) await intakerTries(itemId);
      await inNextSeason(f, everyone, async () => {
        await sweep({ past }, { pastHelp });
        await intakerTries(pastHelp);
        // One they claimed before the season moved is no different.
        await f.sql("update public.assistance_items set status='assigned',assignee_person_id=$2 where id=$1", [pastHelp, f.intakerId]);
        await intakerTries(pastHelp);
        await f.sql("update public.assistance_items set status='open',assignee_person_id=null where id=$1", [pastHelp]);
      });
      assert.deepEqual(await f.stateSnapshot(), before, "nothing is written, no receipt stored");
    });

    await t.test("claims work from the list", async () => {
      const listed = async (client, caseId) =>
        (await ok(client.rpc("vitally_waiting_cases"))).find((item) => item.caseId === caseId);
      const claim = (client, item, type) => apply(client, applyArgs({ caseId: item.caseId, revision: item.revision, type }));
      const first = await officeCase(f);
      const second = await officeCase(f);
      assert.equal((await rowsOfCase(f, f.preparerUserId, first)).cases, 0, "not readable before the claim");
      await ok(claim(f.preparer, await listed(f.preparer, first), "CLAIM_PREPARATION"));
      assert.equal((await rowsOfCase(f, f.preparerUserId, first)).cases, 1, "readable after it");
      await ok(claim(f.reviewer, await listed(f.reviewer, second), "CLAIM_PREPARATION"));

      await f.act(f.preparer, first, "SUBMIT_REVIEW", { questionnaire: PREPARER });
      await hidden(send(f, preparer2.client, first, "CLAIM_REVIEW"), "a Preparer claims a review");
      await hidden(send(f, f.reviewer, first, "CLAIM_PREPARATION"), "the wrong claim for the queue");
      await ok(claim(f.reviewer, await listed(f.reviewer, first), "CLAIM_REVIEW"));

      const former = await officeCase(f);
      await f.act(reviewer2.client, former, "CLAIM_PREPARATION", {});
      await assign(f, former, "preparer", f.preparerId, reviewer2.personId);
      await f.act(f.preparer, former, "SUBMIT_REVIEW", { questionnaire: PREPARER });
      await hidden(send(f, reviewer2.client, former, "CLAIM_REVIEW"), "a former participant");

      const own = await officeCase(f);
      await f.act(reviewer2.client, own, "CLAIM_PREPARATION", {});
      await f.act(reviewer2.client, own, "SUBMIT_REVIEW", { questionnaire: PREPARER });
      await refused(send(f, reviewer2.client, own, "CLAIM_REVIEW"), "SELF_REVIEW", "the current preparer");
    });

    await t.test("two claims at once: one gets it, the other finds nothing", async () => {
      const caseId = await officeCase(f);
      const args = () => ({ caseId, type: "CLAIM_PREPARATION" });
      const revision = await revisionOf(f, caseId);
      await hidden(
        behind(f, f.preparerUserId, applySql(applyArgs({ ...args(), revision })), () =>
          apply(preparer2.client, applyArgs({ ...args(), revision }))),
        "the second claim",
      );
      assert.equal((await one(f, "select preparer_id from public.cases where id=$1", [caseId])).preparer_id, f.preparerId);

      const itemId = await helpItem(f, caseId);
      const claim = () => assistanceArgs({ itemId, revision: 1, type: "CLAIM", note: "" });
      await hidden(
        behind(
          f,
          f.intakerUserId,
          { text: "select public.vitally_assistance_action($1,$2,$3,$4,$5)", values: Object.values(claim()) },
          () => helpAction(intaker2.client, claim()),
        ),
        "the second claim of a help request",
      );
      const item = await one(f, "select assignee_person_id from public.assistance_items where id=$1", [itemId]);
      assert.equal(item.assignee_person_id, f.intakerId);
    });

    await t.test("a reassignment that lands first", async () => {
      const caseId = await officeCase(f);
      await f.act(f.preparer, caseId, "CLAIM_PREPARATION", {});
      const move = applyArgs({
        caseId, revision: await revisionOf(f, caseId), type: "ASSIGN_CASE",
        payload: { slot: "preparer", personId: preparer2.personId, expectedHolderId: f.preparerId },
      });
      const revision = await revisionOf(f, caseId);
      await hidden(
        behind(f, f.siteCoordinatorUserId, applySql(move), () =>
          apply(f.preparer, applyArgs({ caseId, revision, type: "UPDATE_CONTACT", payload: { bestContactNote: "Mornings." } }))),
        "the old preparer",
      );
      const { n } = await one(
        f,
        "select count(*)::int as n from public.case_contacts where case_id=$1 and best_contact_note='Mornings.'",
        [caseId],
      );
      assert.equal(n, 0, "nothing is written");
    });

    await t.test("a repeat after access ended returns the first receipt", async () => {
      // Each: the action, sent; access ends; the same action again.
      const caseId = await officeCase(f);
      const itemId = await helpItem(f, caseId);
      await f.actAssistance(f.intaker, itemId, "CLAIM", "");
      const resolve = assistanceArgs({ itemId, revision: 2, type: "RESOLVE", note: "Done." });
      const resolved = await ok(helpAction(f.intaker, resolve));
      assert.equal((await rowsOfCase(f, f.intakerUserId, caseId)).cases, 0, "resolving ended the access");
      assert.deepEqual(await ok(helpAction(f.intaker, resolve)), resolved);
      assert.equal((await one(f, "select revision::int from public.assistance_items where id=$1", [itemId])).revision, 3);
      await hidden(helpAction(f.intaker, { ...resolve, p_action_id: randomUUID() }), "a new resolve");
      await refused(helpAction(f.intaker, { ...resolve, p_note: "Something else." }), "VALIDATION", "another payload");

      const claim = applyArgs({ caseId, revision: await revisionOf(f, caseId), type: "CLAIM_PREPARATION" });
      const claimed = await ok(apply(f.preparer, claim));
      const contact = contactArgs({ caseId, entry: entry() });
      const logged = await ok(log(f.preparer, contact));
      await assign(f, caseId, "preparer", preparer2.personId, f.preparerId);
      const events = await count(f, "case_events", caseId);
      const { reference, ...claimedWithoutId } = claimed;
      assert.ok(reference);
      assert.deepEqual(await ok(apply(f.preparer, claim)), claimedWithoutId, "the Application ID is not given again");
      assert.deepEqual(await ok(log(f.preparer, contact)), logged);
      assert.equal(await count(f, "contact_log", caseId), 1);
      assert.equal(await count(f, "case_events", caseId), events);
      await hidden(log(f.preparer, { ...contact, p_action_id: randomUUID() }), "a new contact");
      await refused(log(f.preparer, { ...contact, p_entry: entry({ note: "Changed." }) }), "VALIDATION", "another entry");

      const owing = await officeWaiting(f, ["W-2"]);
      const call = contactArgs({ caseId: owing, entry: entry({ outcome: "no_answer" }) });
      const called = await ok(log(f.intaker, call));
      const change = editContactArgs({ contactId: called.contactId, revision: 1, entry: entry({ outcome: "left_voicemail" }) });
      const changed = await ok(correct(f.intaker, change));
      await f.act(f.intaker, owing, "RECORD_DOCUMENT_RESPONSE", {});
      assert.deepEqual(await ok(log(f.intaker, call)), called);
      assert.deepEqual(await ok(correct(f.intaker, change)), changed);
      assert.equal(await count(f, "contact_log", owing), 1);
      assert.equal(await count(f, "contact_log_versions", owing), 2);
      await hidden(log(f.intaker, { ...call, p_action_id: randomUUID() }), "a new call");
      await hidden(correct(f.intaker, { ...change, p_action_id: randomUUID(), p_expected_revision: 2 }), "a new correction");
      await refused(correct(f.intaker, { ...change, p_entry: entry({ note: "Changed." }) }), "VALIDATION", "another correction");
    });

    await t.test("the Application ID is only in an answer to someone who can open the case", async () => {
      const recordFor = async (caseId, title) =>
        applyArgs({
          caseId, revision: await revisionOf(f, caseId), type: "RECORD_DOCUMENT_RESPONSE",
          payload: { requestId: await requestId(f, caseId, title) },
        });
      const referenceOf = async (caseId) => (await one(f, "select reference from public.cases where id=$1", [caseId])).reference;
      const answer = (args, extra = {}) => ({
        actionId: args.p_action_id, caseId: args.p_case_id, revision: args.p_expected_revision + 1, ...extra,
      });
      // From the list, and found by name: the case is never the Intaker's to open.
      const listed = await officeWaiting(f, ["W-2", "Photo ID"]);
      for (const [caseId, title] of [[listed, "W-2"], [await f.assistedCase(), f.sampleRequest.title]]) {
        const args = await recordFor(caseId, title);
        assert.deepEqual(await ok(apply(f.intaker, args)), answer(args), `${title}: the first answer`);
        assert.deepEqual(await ok(apply(f.intaker, args)), answer(args), `${title}: a repeat`);
      }
      // A contact's answer never had it.
      const call = contactArgs({ caseId: listed, entry: entry() });
      const logged = await ok(log(f.intaker, call));
      assert.deepEqual(Object.keys(logged).sort(), ["actionId", "caseId", "contactId", "revision"]);
      const changed = await ok(correct(f.intaker, editContactArgs({ contactId: logged.contactId, revision: 1, entry: entry() })));
      assert.deepEqual(Object.keys(changed).sort(), ["actionId", "caseId", "contactId", "revision"]);

      // While they hold its help request the case is theirs to open, and no longer.
      const itemId = await helpItem(f, listed);
      await f.actAssistance(f.intaker, itemId, "CLAIM", "");
      const helping = await recordFor(listed, "Photo ID");
      const withId = answer(helping, { reference: await referenceOf(listed) });
      assert.deepEqual(await ok(apply(f.intaker, helping)), withId, "the help request's holder");
      assert.deepEqual(await ok(apply(f.intaker, helping)), withId, "the holder's repeat");
      await f.actAssistance(f.intaker, itemId, "RESOLVE", "Done.");
      assert.deepEqual(await ok(apply(f.intaker, helping)), answer(helping), "a repeat after resolving it");

      // The office's answers are as before.
      const office = await officeWaiting(f, ["W-2"]);
      const args = await recordFor(office, "W-2");
      const full = answer(args, { reference: await referenceOf(office) });
      assert.deepEqual(await ok(apply(f.siteCoordinator, args)), full, "an admin");
      assert.deepEqual(await ok(apply(f.siteCoordinator, args)), full, "an admin's repeat");
    });

    await t.test("finished cases are read-only for their preparer and reviewer", async () => {
      const { caseId, mine } = await acceptedCase();
      for (const stage of ["accepted", "closed"]) {
        await f.sql("update public.cases set stage=$2,closing_reason=$3 where id=$1", [
          caseId, stage, stage === "closed" ? "other" : null,
        ]);
        const before = await f.stateSnapshot();
        for (const [name, client, personId] of [
          ["preparer", f.preparer, f.preparerId],
          ["reviewer", f.reviewer, f.reviewerId],
        ]) {
          const label = `${stage} ${name}`;
          for (const [type, payload] of EDITS) await refused(send(f, client, caseId, type, payload), "FORBIDDEN", `${label} ${type}`);
          await refused(f.setCaseLabel(client, caseId, labelId, true), "FORBIDDEN", `${label} label`);
          await refused(log(client, contactArgs({ caseId, entry: entry() })), "FORBIDDEN", `${label} log`);
          await refused(
            correct(client, editContactArgs({ contactId: mine[personId], revision: 1, entry: entry() })),
            "FORBIDDEN",
            `${label} correct`,
          );
        }
        assert.deepEqual(await f.stateSnapshot(), before, `${stage}: nothing is written`);
        await ok(log(f.siteCoordinator, contactArgs({ caseId, entry: entry() })), `${stage}: an admin logs`);
        await ok(log(coordinator.client, contactArgs({ caseId, entry: entry() })), `${stage}: a site coordinator logs`);
      }
      // A site coordinator without Admin who prepared the case follows the preparer.
      await f.sql("update public.cases set preparer_id=$2 where id=$1", [caseId, coordinator.personId]);
      await refused(log(coordinator.client, contactArgs({ caseId, entry: entry() })), "FORBIDDEN", "a coordinator who prepared it");
    });

    await t.test("the help request holder reads, logs and corrects their own entries", async () => {
      const caseId = await officeWaiting(f, ["W-2"]);
      const earlier = (await ok(log(f.intaker, contactArgs({ caseId, entry: entry() })))).contactId;
      const theirs = (await f.logContact(f.siteCoordinator, caseId, entry())).contactId;
      await f.act(f.intaker, caseId, "RECORD_DOCUMENT_RESPONSE", {});
      await f.act(f.siteCoordinator, caseId, "VERIFY_DOCUMENT", {});
      const change = (contactId, revision = 1) =>
        correct(f.intaker, editContactArgs({ contactId, revision, entry: entry({ note: "Corrected." }) }));
      await hidden(change(earlier), "before the claim");
      const itemId = await helpItem(f, caseId);
      await f.actAssistance(f.intaker, itemId, "CLAIM", "");
      const { data } = await f.intaker.from("cases").select("id,answers").eq("id", caseId);
      assert.equal(data.length, 1);
      assert.ok(data[0].answers.tp_first_name);
      const { contactId } = await ok(log(f.intaker, contactArgs({ caseId, entry: entry() })));
      await ok(change(contactId));
      await ok(change(earlier), "an entry from before the claim");
      await refused(change(theirs), "FORBIDDEN", "someone else's entry");
      for (const [type, payload] of EDITS) await refused(send(f, f.intaker, caseId, type, payload), "FORBIDDEN", type);
      await refused(f.setCaseLabel(f.intaker, caseId, labelId, true), "FORBIDDEN", "a label");
      await f.actAssistance(f.intaker, itemId, "RESOLVE", "Done.");
      await hidden(change(contactId, 2), "after resolving");
      await hidden(log(f.intaker, contactArgs({ caseId, entry: entry() })), "a log after resolving");
    });

    await t.test("an Intaker chases documents", async () => {
      const inList = async (caseId) =>
        (await ok(f.intaker.rpc("vitally_documents_waiting"))).some((item) => item.caseId === caseId);
      const accountCase = async () => {
        const caseId = await f.readyCase();
        await f.act(f.siteCoordinator, caseId, "REQUEST_DOCUMENTS_AT_INTAKE", { requests: [f.sampleRequest] });
        return caseId;
      };
      for (const [kind, make] of [["office", () => officeWaiting(f, ["W-2"])], ["account", accountCase]]) {
        const caseId = await make();
        const theirs = (await f.logContact(f.siteCoordinator, caseId, entry())).contactId;
        const { contactId } = await ok(log(f.intaker, contactArgs({ caseId, entry: entry({ outcome: "no_answer" }) })), kind);
        await ok(
          correct(f.intaker, editContactArgs({ contactId, revision: 1, entry: entry({ outcome: "left_voicemail" }) })),
          kind,
        );
        const { rows } = await f.sql(
          "select version,outcome from public.contact_log_versions where contact_id=$1 order by version",
          [contactId],
        );
        assert.deepEqual(rows.map((row) => [Number(row.version), row.outcome]), [[1, "no_answer"], [2, "left_voicemail"]]);
        await refused(correct(f.intaker, editContactArgs({ contactId: theirs, revision: 1, entry: entry() })), "FORBIDDEN", kind);
        await refused(log(f.intaker, contactArgs({ caseId, followupId: randomUUID(), entry: entry() })), "FORBIDDEN", "an office task");
        for (const [type, payload] of EDITS) await hidden(send(f, f.intaker, caseId, type, payload), `${kind} ${type}`);
        await hidden(f.setCaseLabel(f.intaker, caseId, labelId, true), `${kind} label`);
        const seen = await rowsOfCase(f, f.intakerUserId, caseId, CASE_TABLES);
        assert.deepEqual(Object.values(seen).filter((n) => n > 0), [], `${kind}: no row of the case`);
        // Without the Intaker role, the same case is not there.
        await hidden(log(f.preparer, contactArgs({ caseId, entry: entry() })), "a Preparer");
        await hidden(log(greeter.client, contactArgs({ caseId, entry: entry() })), "a Greeter");
      }

      // Each way out of the list ends both at once.
      const record = (caseId) => f.act(f.siteCoordinator, caseId, "RECORD_DOCUMENT_RESPONSE", {});
      const ends = {
        "the last request received": record,
        "the last request verified": async (caseId) => {
          await record(caseId);
          await f.act(f.siteCoordinator, caseId, "VERIFY_DOCUMENT", {});
        },
        "put on Hold": (caseId) => f.act(f.siteCoordinator, caseId, "PUT_ON_HOLD", { confirmed: true }),
        closed: (caseId) =>
          f.act(f.siteCoordinator, caseId, "CLOSE_CASE", { confirmed: true, reason: "other", note: "Fictional reason." }),
        "the next season": null,
      };
      for (const [name, end] of Object.entries(ends)) {
        const caseId = await officeWaiting(f, ["W-2"]);
        const { contactId } = await ok(log(f.intaker, contactArgs({ caseId, entry: entry() })), name);
        assert.equal(await inList(caseId), true, name);
        const over = async () => {
          assert.equal(await inList(caseId), false, name);
          await hidden(log(f.intaker, contactArgs({ caseId, entry: entry() })), `${name}: a new log`);
          await hidden(
            correct(f.intaker, editContactArgs({ contactId, revision: 1, entry: entry() })),
            `${name}: a new correction`,
          );
          assert.equal(await count(f, "contact_log", caseId), 1, name);
        };
        if (end) {
          await end(caseId);
          await over();
        } else await inNextSeason(f, everyone, over);
      }

      // Found by name only: in preparation, with an open request.
      const preparing = await f.assistedCase();
      await hidden(log(f.intaker, contactArgs({ caseId: preparing, entry: entry() })), "in preparation");

      // Losing the role.
      const caseId = await officeWaiting(f, ["W-2"]);
      const { contactId } = await ok(log(intaker2.client, contactArgs({ caseId, entry: entry() })));
      await f.clearStaff(intaker2.personId, []);
      await hidden(log(intaker2.client, contactArgs({ caseId, entry: entry() })), "no longer an Intaker");
      await hidden(
        correct(intaker2.client, editContactArgs({ contactId, revision: 1, entry: entry() })),
        "their own entry, no longer an Intaker",
      );
      await f.clearStaff(intaker2.personId, ["receive_documents", "assist"]);
    });

    await t.test("the last document arrives first", async () => {
      const caseId = await officeWaiting(f, ["W-2"]);
      const recording = applyArgs({
        caseId, revision: await revisionOf(f, caseId), type: "RECORD_DOCUMENT_RESPONSE",
        payload: { requestId: await requestId(f, caseId, "W-2") },
      });
      const contact = contactArgs({ caseId, entry: entry() });
      await hidden(behind(f, f.siteCoordinatorUserId, applySql(recording), () => log(f.intaker, contact)), "the contact");
      assert.equal(await count(f, "contact_log", caseId), 0);
      assert.equal(await f.receiptsFor(contact.p_action_id), 0);
    });

    await t.test("an Intaker records a document", async () => {
      const record = async (caseId, id) => send(f, f.intaker, caseId, "RECORD_DOCUMENT_RESPONSE", { requestId: id });
      const corrections = await officeCase(f);
      await f.act(f.preparer, corrections, "CLAIM_PREPARATION", {});
      await f.act(f.preparer, corrections, "SUBMIT_REVIEW", { questionnaire: PREPARER });
      await f.act(f.reviewer, corrections, "CLAIM_REVIEW", {});
      await toCorrections(f, corrections);
      await f.act(f.preparer, corrections, "REQUEST_DOCUMENT", f.sampleRequest);
      const held = await officeWaiting(f, [f.sampleRequest.title]);
      await f.act(f.siteCoordinator, held, "PUT_ON_HOLD", { confirmed: true });
      const accepted = {
        preparing: await f.assistedCase(),
        corrections_required: corrections,
        awaiting_documents: await officeWaiting(f, [f.sampleRequest.title]),
        on_hold: held,
      };
      for (const [stage, caseId] of Object.entries(accepted)) {
        assert.equal((await one(f, "select stage from public.cases where id=$1", [caseId])).stage, stage);
        const id = await requestId(f, caseId, f.sampleRequest.title);
        await ok(record(caseId, id), stage);
        assert.equal(await count(f, "documents", caseId), 1, stage);
        await refused(record(caseId, id), "INVALID_TRANSITION", `${stage}: again`);
        const seen = await rowsOfCase(f, f.intakerUserId, caseId);
        assert.deepEqual(Object.values(seen).filter((n) => n > 0), [], `${stage}: still no row`);
      }

      const account = await f.readyCase();
      await f.act(f.preparer, account, "CLAIM_PREPARATION", {});
      await f.act(f.preparer, account, "REQUEST_DOCUMENT", f.sampleRequest);
      await refused(record(account, await requestId(f, account, f.sampleRequest.title)), "FORBIDDEN", "a client account");
      const past = await officeWaiting(f, ["W-2"]);
      const pastRequest = await requestId(f, past, "W-2");
      await inNextSeason(f, everyone, () => hidden(record(past, pastRequest), "a past season"));
      const { caseId: officeDraft } = await f.draftCase(f.siteCoordinator, { mode: "assisted" });
      const { caseId: clientDraft } = await f.draftCase(f.applicantB);
      for (const draft of [officeDraft, clientDraft]) await hidden(record(draft, randomUUID()), "a draft");
      await hidden(send(f, f.preparer, accepted.awaiting_documents, "RECORD_DOCUMENT_RESPONSE", {}), "without the Intaker role");
    });

    await t.test("admins and site coordinators work as before", async () => {
      const past = await officeWaiting(f, ["W-2"]);
      const { contactId } = await f.logContact(f.siteCoordinator, past, entry());
      const itemId = await helpItem(f, past);
      const PAST = { code: "VT004", message: "INVALID_TRANSITION", details: "PAST_SEASON", hint: null };
      await inNextSeason(f, everyone, async () => {
        for (const client of [f.siteCoordinator, coordinator.client]) {
          const calls = {
            action: send(f, client, past, "PUT_ON_HOLD", { confirmed: true }),
            log: log(client, contactArgs({ caseId: past, entry: entry() })),
            correct: correct(client, editContactArgs({ contactId, revision: 1, entry: entry() })),
            label: f.setCaseLabel(client, past, labelId, true),
            help: helpAction(client, assistanceArgs({ itemId, revision: 1, type: "CLAIM", note: "" })),
          };
          for (const [name, call] of Object.entries(calls)) assert.deepEqual(refusal(await call), PAST, name);
        }
        const total = await rowsOfCase(f, null, past);
        for (const userId of [f.siteCoordinatorUserId, coordinator.userId])
          assert.deepEqual(await rowsOfCase(f, userId, past), total, "a past-season case is read as before");
      });

      const caseId = await officeCase(f);
      await assign(f, caseId, "preparer", f.preparerId, null);
      await assign(f, caseId, "preparer", preparer2.personId, f.preparerId);
      const { data, error } = await f.siteCoordinator.from("cases").select("id,preparer_id").eq("id", caseId);
      assert.equal(error, null);
      assert.deepEqual(data, [{ id: caseId, preparer_id: preparer2.personId }]);
      // A site coordinator without Admin reads and logs, and edits nothing.
      await ok(log(coordinator.client, contactArgs({ caseId, entry: entry() })));
      for (const [type, payload] of EDITS) await refused(send(f, coordinator.client, caseId, type, payload), "FORBIDDEN", type);
      await refused(f.setCaseLabel(coordinator.client, caseId, labelId, true), "FORBIDDEN", "a label");
      const exported = await ok(f.siteCoordinator.rpc("vitally_export_season"));
      assert.ok(JSON.stringify(exported).length > 2, "the season export answers");
      for (const client of [f.preparer, f.intaker]) await refused(client.rpc("vitally_export_season"), "FORBIDDEN");
    });
  } finally {
    await f.close();
  }
});
