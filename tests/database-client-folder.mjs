import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { applyArgs, createDatabaseFixture, PREPARER, REVIEWER } from "./support/database-fixture.mjs";
import { assign, behind, holdHelp, officeCase, officeWaiting } from "./support/case-visibility.mjs";

// OpenSpec change add-client-folder-link (#343), migration 079: a case holds
// the link to its client's folder in OneDrive. Only admins change it, the
// database decides on every read who gets it, and the address is in its own
// table and nowhere else. All addresses are fictional.

const HOST = "https://pcdc-example.sharepoint.com";
const URL_A = `${HOST}/:f:/s/clients/Ab12?e=x1`;
const URL_B = `${HOST}/:f:/s/clients/Cd34?e=x2`;
const error = (code, message, details = null) => Object.freeze({ code, message, details, hint: null });
const FORBIDDEN = error("VT001", "FORBIDDEN");
const NOT_FOUND = error("VT002", "NOT_FOUND");
const CONFLICT = error("VT003", "CONFLICT");
const INVALID_TRANSITION = error("VT004", "INVALID_TRANSITION");
const VALIDATION = error("VT007", "VALIDATION");
const BAD_LINK = error("VT007", "VALIDATION", "CLIENT_FOLDER_LINK");
const NOT_CLEARED = error("VT009", "NOT_CLEARED");

const one = async (f, text, values) => (await f.sql(text, values)).rows[0];
const ok = async (promise, label = "") => {
  const { data, error: failure } = await promise;
  assert.equal(failure, null, `${label} ${failure?.code} ${failure?.message} ${failure?.details}`);
  return data;
};
const refused = async (promise, expected, label) => {
  const { data, error: failure } = await promise;
  assert.equal(data, null, label);
  assert.deepEqual(
    { code: failure.code, message: failure.message, details: failure.details, hint: failure.hint },
    expected,
    label,
  );
  return failure;
};
const folderRow = (f, caseId) =>
  one(f, "select url,shown_when_finished as shown,revision::int from public.case_client_folders where case_id=$1", [caseId]);
const folderHistory = async (f, caseId) =>
  (
    await f.sql(
      `select action,detail,actor_person_id from public.case_events
        where case_id=$1 and action like '%\\_CLIENT\\_FOLDER' order by created_at,id`,
      [caseId],
    )
  ).rows;
const approve = async (f, caseId, reviewer = f.reviewer) => {
  await f.act(reviewer, caseId, "APPROVE_REVIEW", { questionnaire: REVIEWER });
  await f.act(f.siteCoordinator, caseId, "MARK_READY_TO_EFILE", { confirmed: true });
  await f.act(f.siteCoordinator, caseId, "MARK_EFILED", {
    confirmed: true, methods: { federal: "paper", state: "paper" },
  });
  assert.equal((await one(f, "select stage from public.cases where id=$1", [caseId])).stage, "accepted");
};
const reviewingCase = async (f, reviewer = f.reviewer) => {
  const caseId = await f.preparedCase();
  await f.act(reviewer, caseId, "CLAIM_REVIEW", {});
  return caseId;
};
const acceptedCase = async (f, reviewer = f.reviewer) => {
  const caseId = await reviewingCase(f, reviewer);
  await approve(f, caseId, reviewer);
  return caseId;
};
const close = (f, caseId) => f.act(f.siteCoordinator, caseId, "CLOSE_CASE", { confirmed: true, reason: "duplicate" });

test("client folder: who gets the link", async (t) => {
  const f = await createDatabaseFixture();
  try {
    const staff = (key, name, capabilities, options) => f.staff({ key, name, capabilities, ...options });
    const admin = await staff("cf_admin", "Drew Ellison", ["admin"]);
    const coordinator = await staff("cf_coordinator", "Morgan Lee", ["prepare"], { siteCoordinator: true });
    const preparer2 = await staff("cf_preparer", "Jordan Park", ["prepare"]);
    const greeter = await staff("cf_greeter", "Casey Rivera", []);
    const people = {
      preparer: f.preparer, preparer2: preparer2.client, reviewer: f.reviewer, helper: f.intaker,
      admin: admin.client, coordinator: coordinator.client,
    };
    // What one kind of access answers, with the link as it is stored.
    const answer = (access, { url, shown, revision }) => ({
      access,
      url: ["manage", "view", "work"].includes(access) ? url : null,
      revision: access === "manage" ? revision : null,
      shownWhenFinished: ["manage", "view"].includes(access) ? shown : null,
    });
    // `expected` names the preparer's, second preparer's and reviewer's access.
    const check = async (step, caseId, expected) => {
      const row = await folderRow(f, caseId);
      for (const [name, access] of Object.entries({ helper: "none", admin: "manage", coordinator: "view", ...expected })) {
        const label = `${step}: ${name}`;
        const call = f.clientFolder(people[name], caseId);
        if (access === "NOT_FOUND") await refused(call, NOT_FOUND, label);
        else assert.deepEqual(await ok(call, label), answer(access, row), label);
      }
    };

    await t.test("each step of a case", async () => {
      const caseId = await f.readyCase();
      await f.act(f.preparer, caseId, "CLAIM_PREPARATION", {});
      await holdHelp(f, caseId, f.intakerId);
      await ok(f.setClientFolder(admin.client, caseId, URL_A));
      assert.deepEqual(await folderRow(f, caseId), { url: URL_A, shown: false, revision: 1 });

      const show = (shown) => ok(f.showClientFolder(admin.client, caseId, shown));
      const steps = [
        ["preparing", async () => {}, { preparer: "work", preparer2: "NOT_FOUND", reviewer: "NOT_FOUND" }],
        ["reviewing", async () => {
          await f.act(f.preparer, caseId, "SUBMIT_REVIEW", { questionnaire: PREPARER });
          await f.act(f.reviewer, caseId, "CLAIM_REVIEW", {});
        }, { preparer: "work", preparer2: "NOT_FOUND", reviewer: "work" }],
        ["corrections", () => f.act(f.reviewer, caseId, "REQUEST_CORRECTIONS", { findings: "A fictional finding." }),
          { preparer: "work", preparer2: "NOT_FOUND", reviewer: "work" }],
        ["resubmitted", () =>
          f.act(f.preparer, caseId, "RESUBMIT_REVIEW", { questionnaire: PREPARER, resolution: "Corrected." }),
          { preparer: "work", preparer2: "NOT_FOUND", reviewer: "work" }],
        ["preparer reassigned", () => assign(f, caseId, "preparer", preparer2.personId, f.preparerId),
          { preparer: "NOT_FOUND", preparer2: "work", reviewer: "work" }],
        ["the old preparer claims a help request", () => holdHelp(f, caseId, f.preparerId),
          { preparer: "none", preparer2: "work", reviewer: "work" }],
        ["accepted", () => approve(f, caseId), { preparer: "none", preparer2: "finished", reviewer: "finished" }],
        ["shown again", () => show(true), { preparer: "none", preparer2: "work", reviewer: "work" }],
        ["not shown any more", () => show(false), { preparer: "none", preparer2: "finished", reviewer: "finished" }],
      ];
      for (const [step, move, expected] of steps) {
        await move();
        await check(step, caseId, expected);
      }
    });

    // Not finished yet: between the approval and Accepted the two still work on it.
    await t.test("from the approval to a rejected return", async () => {
      const caseId = await reviewingCase(f);
      await holdHelp(f, caseId, f.intakerId);
      await ok(f.setClientFolder(admin.client, caseId, URL_A));
      const office = (type, payload) => f.act(f.siteCoordinator, caseId, type, payload);
      const { day } = await one(f, "select (now() at time zone 'America/New_York')::date::text as day");
      for (const [stage, move] of [
        ["review_approved", () => f.act(f.reviewer, caseId, "APPROVE_REVIEW", { questionnaire: REVIEWER })],
        ["ready_to_efile", () => office("MARK_READY_TO_EFILE", { confirmed: true })],
        ["efiled", () => office("MARK_EFILED", { confirmed: true, methods: { federal: "efile", state: "efile" } })],
        ["rejected", () => office("RECORD_FILING_RESULT", {
          confirmed: true, results: { federal: { result: "rejected", date: day, code: "C1" } },
        })],
      ]) {
        await move();
        assert.equal((await one(f, "select stage from public.cases where id=$1", [caseId])).stage, stage);
        await check(stage, caseId, { preparer: "work", preparer2: "NOT_FOUND", reviewer: "work" });
      }
    });

    await t.test("a closed case", async () => {
      const caseId = await reviewingCase(f);
      await holdHelp(f, caseId, f.intakerId);
      await ok(f.setClientFolder(admin.client, caseId, URL_A));
      await close(f, caseId);
      await check("closed", caseId, { preparer: "finished", preparer2: "NOT_FOUND", reviewer: "finished" });
      await ok(f.showClientFolder(admin.client, caseId, true));
      await check("closed, shown again", caseId, { preparer: "work", preparer2: "NOT_FOUND", reviewer: "work" });
      await ok(f.showClientFolder(admin.client, caseId, false));
      await check("closed, not shown any more", caseId, { preparer: "finished", preparer2: "NOT_FOUND", reviewer: "finished" });
    });

    await t.test("a case with no link", async () => {
      const caseId = await reviewingCase(f);
      await holdHelp(f, caseId, f.intakerId);
      const none = { url: null, shown: false, revision: 0 };
      for (const [name, access] of [
        ["preparer", "work"], ["reviewer", "work"], ["helper", "none"], ["admin", "manage"], ["coordinator", "view"],
      ])
        assert.deepEqual(await ok(f.clientFolder(people[name], caseId)), answer(access, none), name);
    });

    await t.test("an admin who prepares it, and a site coordinator who reviews it", async () => {
      const both = await staff("cf_admin_preparer", "Robin Vale", ["admin", "prepare"]);
      const own = await officeCase(f);
      await f.act(both.client, own, "CLAIM_PREPARATION", {});
      await ok(f.setClientFolder(admin.client, own, URL_A));
      assert.deepEqual(await ok(f.clientFolder(both.client, own)), answer("manage", await folderRow(f, own)));

      const lead = await staff("cf_coordinator_reviewer", "Sam Okafor", ["review"], { siteCoordinator: true });
      const caseId = await reviewingCase(f, lead.client);
      await ok(f.setClientFolder(admin.client, caseId, URL_A));
      const view = answer("view", { url: URL_A, shown: false });
      assert.deepEqual(await ok(f.clientFolder(lead.client, caseId)), view, "reviewing");
      await approve(f, caseId, lead.client);
      assert.deepEqual(await ok(f.clientFolder(lead.client, caseId)), view, "accepted");
    });

    await t.test("who is refused", async () => {
      const caseId = await f.readyCase();
      await f.act(f.preparer, caseId, "CLAIM_PREPARATION", {});
      await ok(f.setClientFolder(admin.client, caseId, URL_A));
      for (const [who, client, id] of [
        ["another volunteer", preparer2.client, caseId],
        ["another workspace's staff", f.foreignStaff, caseId],
        ["a Greeter", greeter.client, caseId],
        ["an unknown id, an admin", admin.client, randomUUID()],
        ["an unknown id, a volunteer", preparer2.client, randomUUID()],
      ])
        await refused(f.clientFolder(client, id), NOT_FOUND, who);
      const { caseId: draft } = await f.draftCase(f.applicantA);
      await refused(f.clientFolder(admin.client, draft), NOT_FOUND, "a client's private draft");
      await refused(f.clientFolder(f.applicantA, caseId), FORBIDDEN, "the client");
      await refused(f.clientFolder(f.applicantA, null), FORBIDDEN, "the client, a null id");
      await refused(f.clientFolder(f.preparer, null), VALIDATION, "a null id");

      const lapsed = await staff("cf_lapsed", "Quinn Harlow", ["prepare"]);
      const theirs = await officeCase(f);
      await f.act(lapsed.client, theirs, "CLAIM_PREPARATION", {});
      assert.equal((await ok(f.clientFolder(lapsed.client, theirs))).access, "work");
      await f.sql(
        `update public.roster_entries r set roles='{}' from public.workspaces w
          where w.id=r.workspace_id and r.season=w.current_season and r.workspace_id=$1 and r.person_id=$2`,
        [f.workspaceId, lapsed.personId],
      );
      await refused(f.clientFolder(lapsed.client, theirs), NOT_CLEARED, "an uncleared preparer of the case");
      await refused(f.clientFolder(lapsed.client, null), NOT_CLEARED, "uncleared, a null id");

      await ok(f.siteCoordinator.rpc("vitally_pause_service"));
      try {
        for (const client of [f.preparer, admin.client]) {
          const { data, error: failure } = await f.clientFolder(client, caseId);
          assert.equal(data, null);
          assert.equal(failure.message, "PAUSED");
        }
      } finally {
        await ok(f.siteCoordinator.rpc("vitally_resume_service"));
      }
      assert.equal((await ok(f.clientFolder(f.preparer, caseId))).url, URL_A);
    });
  } finally {
    await f.close();
  }
});

test("client folder: the two writes", async (t) => {
  const f = await createDatabaseFixture();
  try {
    const staff = (key, name, capabilities, options) => f.staff({ key, name, capabilities, ...options });
    const admin = await staff("cw_admin", "Drew Ellison", ["admin"]);
    const coordinator = await staff("cw_coordinator", "Morgan Lee", ["prepare"], { siteCoordinator: true });
    const preparer2 = await staff("cw_preparer", "Jordan Park", ["prepare"]);
    const caseState = (caseId) => one(f, "select revision,updated_at from public.cases where id=$1", [caseId]);
    const set = (caseId, url, options) => f.setClientFolder(admin.client, caseId, url, options);
    const show = (caseId, shown, options) => f.showClientFolder(admin.client, caseId, shown, options);

    await t.test("each change raises the link's revision and adds one history line", async () => {
      const caseId = await acceptedCase(f);
      const before = await caseState(caseId);
      const actions = [];
      // Each step: the call, its answer, and the history line it adds, if any.
      const step = async (label, call, expected, action) => {
        const { actionId, ...result } = await ok(call, label);
        assert.match(actionId, /^[0-9a-f-]{36}$/, label);
        assert.deepEqual(result, { caseId, ...expected }, label);
        if (action) actions.push(action);
        assert.deepEqual(
          await folderHistory(f, caseId),
          actions.map((name) => ({ action: name, detail: {}, actor_person_id: admin.personId })),
          label,
        );
        assert.deepEqual(await caseState(caseId), before, `${label}: the case itself is untouched`);
      };
      await step("clear with none", set(caseId, ""), { revision: 0, set: false });
      await step("stop showing with none", show(caseId, false), { revision: 0, shown: false });
      assert.equal(await folderRow(f, caseId), undefined);
      await step("set", set(caseId, URL_A), { revision: 1, set: true }, "SET_CLIENT_FOLDER");
      await step("the same again", set(caseId, ` ${URL_A} `), { revision: 1, set: true });
      await step("change", set(caseId, URL_B), { revision: 2, set: true }, "CHANGE_CLIENT_FOLDER");
      await step("clear", set(caseId, "  "), { revision: 3, set: false }, "CLEAR_CLIENT_FOLDER");
      assert.deepEqual(await folderRow(f, caseId), { url: null, shown: false, revision: 3 });
      await step("clear again", set(caseId, ""), { revision: 3, set: false });
      await step("set after a clear", set(caseId, URL_A), { revision: 4, set: true }, "SET_CLIENT_FOLDER");
      await step("show", show(caseId, true), { revision: 5, shown: true }, "SHOW_CLIENT_FOLDER");
      await step("show when shown", show(caseId, true), { revision: 5, shown: true });
      await step("hide", show(caseId, false), { revision: 6, shown: false }, "HIDE_CLIENT_FOLDER");
      await step("hide when hidden", show(caseId, false), { revision: 6, shown: false });
      assert.deepEqual(await folderRow(f, caseId), { url: URL_A, shown: false, revision: 6 });
      const { n } = await one(
        f, "select count(*)::int as n from public.client_events where case_id=$1 and action like '%CLIENT\\_FOLDER%'", [caseId],
      );
      assert.equal(n, 0, "the client's history gets no line");
    });

    await t.test("a preparer's form sent with the revision from before the link was saved", async () => {
      const caseId = await f.readyCase();
      await f.act(f.preparer, caseId, "CLAIM_PREPARATION", {});
      const revision = Number((await caseState(caseId)).revision);
      await ok(set(caseId, URL_A));
      await ok(f.preparer.rpc("vitally_apply_action", applyArgs({
        caseId, revision, type: "SUBMIT_REVIEW", payload: { questionnaire: PREPARER },
      })));
    });

    await t.test("a stale revision, and a repeated action", async () => {
      const caseId = await acceptedCase(f);
      const first = { expectedRevision: 0, actionId: randomUUID() };
      const saved = await ok(set(caseId, URL_A, first));
      assert.deepEqual(saved, { actionId: first.actionId, caseId, revision: 1, set: true });
      for (const expectedRevision of [0, 2]) {
        await refused(set(caseId, URL_B, { expectedRevision }), CONFLICT, `set at ${expectedRevision}`);
        await refused(show(caseId, true, { expectedRevision }), CONFLICT, `show at ${expectedRevision}`);
        await refused(set(caseId, "not a link", { expectedRevision }), CONFLICT, "the revision comes before the address");
      }
      assert.deepEqual(await ok(set(caseId, URL_A, first)), saved, "a repeat");
      await refused(set(caseId, URL_B, first), VALIDATION, "the same action id, another address");
      const shown = { expectedRevision: 1, actionId: randomUUID() };
      const answer = await ok(show(caseId, true, shown));
      assert.deepEqual(answer, { actionId: shown.actionId, caseId, revision: 2, shown: true });
      assert.deepEqual(await ok(show(caseId, true, shown)), answer, "a repeated show");
      await refused(show(caseId, false, shown), VALIDATION, "the same action id, the other way");
      assert.deepEqual((await folderHistory(f, caseId)).map((row) => row.action), ["SET_CLIENT_FOLDER", "SHOW_CLIENT_FOLDER"]);
      assert.deepEqual(await folderRow(f, caseId), { url: URL_A, shown: true, revision: 2 });
    });

    await t.test("a repeat by an admin who lost the role", async () => {
      const former = await staff("cw_former_admin", "Robin Vale", ["admin"]);
      const caseId = await acceptedCase(f);
      const first = { expectedRevision: 0, actionId: randomUUID() };
      const second = { expectedRevision: 1, actionId: randomUUID() };
      await ok(f.setClientFolder(former.client, caseId, URL_A, first));
      await ok(f.showClientFolder(former.client, caseId, true, second));
      await f.clearStaff(former.personId, ["prepare"]);
      await refused(f.setClientFolder(former.client, caseId, URL_A, first), FORBIDDEN, "set");
      await refused(f.showClientFolder(former.client, caseId, true, second), FORBIDDEN, "show");
    });

    await t.test("who is refused, on a finished case where both writes are open to an admin", async () => {
      const uncleared = await staff("cw_uncleared", "Quinn Harlow", ["admin"], { cleared: false });
      const caseId = await acceptedCase(f);
      await holdHelp(f, caseId, f.intakerId);
      await ok(set(caseId, URL_A));
      const { caseId: draft } = await f.draftCase(f.applicantA);
      const before = await f.stateSnapshot();
      for (const [who, client, id, expected] of [
        ["the preparer", f.preparer, caseId, FORBIDDEN],
        ["the reviewer", f.reviewer, caseId, FORBIDDEN],
        ["the help request's holder", f.intaker, caseId, FORBIDDEN],
        ["a site coordinator without Admin", coordinator.client, caseId, FORBIDDEN],
        ["the client", f.applicantA, caseId, FORBIDDEN],
        ["another volunteer", preparer2.client, caseId, NOT_FOUND],
        ["a volunteer, an unknown id", preparer2.client, randomUUID(), NOT_FOUND],
        ["an admin, an unknown id", admin.client, randomUUID(), NOT_FOUND],
        ["an admin, a client's private draft", admin.client, draft, NOT_FOUND],
        ["another workspace's admin", f.foreignStaff, caseId, NOT_FOUND],
        ["an uncleared admin", uncleared.client, caseId, NOT_CLEARED],
      ]) {
        const actionId = randomUUID();
        const options = { actionId, expectedRevision: 1 };
        await refused(f.setClientFolder(client, id, URL_B, options), expected, `${who} sets`);
        await refused(f.setClientFolder(client, id, "", options), expected, `${who} clears`);
        await refused(f.showClientFolder(client, id, true, options), expected, `${who} shows`);
        assert.equal(await f.receiptsFor(actionId), 0, who);
      }
      for (const [label, call] of [
        ["set, no action id", set(caseId, URL_B, { actionId: null })],
        ["set, no case", set(null, URL_B, { expectedRevision: 1 })],
        ["set, no revision", set(caseId, URL_B, { expectedRevision: null })],
        ["show, no action id", show(caseId, true, { actionId: null })],
        ["show, no case", show(null, true, { expectedRevision: 1 })],
        ["show, no revision", show(caseId, true, { expectedRevision: null })],
        ["show, neither on nor off", show(caseId, null)],
      ])
        await refused(call, VALIDATION, label);
      assert.deepEqual(await f.stateSnapshot(), before, "nothing is written, no receipt stored");
    });

    await t.test("the stages: a link at any, shown again only on a finished case that has one", async () => {
      const { caseId: draft } = await f.draftCase(f.siteCoordinator, { mode: "assisted" });
      assert.equal((await ok(set(draft, URL_A))).revision, 1, "an office draft");
      const closed = await reviewingCase(f);
      await refused(show(closed, true), INVALID_TRANSITION, "not finished, no link");
      await ok(set(closed, URL_A));
      const before = await f.stateSnapshot();
      await refused(show(closed, true), INVALID_TRANSITION, "not finished");
      assert.deepEqual(await f.stateSnapshot(), before, "nothing is written");
      assert.equal((await ok(show(closed, false))).revision, 1, "hiding is allowed there");
      await close(f, closed);
      await ok(set(closed, URL_B), "a closed case");
      assert.equal((await ok(show(closed, true))).shown, true, "a closed case is shown");

      const accepted = await acceptedCase(f);
      await refused(show(accepted, true), INVALID_TRANSITION, "finished, never a link");
      await ok(set(accepted, URL_A), "an accepted case");
      await ok(set(accepted, ""));
      await refused(show(accepted, true), INVALID_TRANSITION, "finished, the link cleared");
      assert.equal((await ok(show(accepted, false))).shown, false, "hiding is allowed there");
    });

    await t.test("the exception stays on while the link is cleared and set again", async () => {
      const caseId = await acceptedCase(f);
      await ok(set(caseId, URL_A));
      await ok(show(caseId, true));
      const work = (url) => ({ access: "work", url, revision: null, shownWhenFinished: null });
      assert.deepEqual(await ok(f.clientFolder(f.preparer, caseId)), work(URL_A));
      await ok(set(caseId, ""));
      assert.deepEqual(await ok(f.clientFolder(f.preparer, caseId)), work(null));
      await ok(set(caseId, URL_B));
      assert.deepEqual(await ok(f.clientFolder(f.preparer, caseId)), work(URL_B));
      assert.deepEqual(await folderRow(f, caseId), { url: URL_B, shown: true, revision: 4 });
      // Hiding works with no link too.
      await ok(set(caseId, ""));
      await ok(show(caseId, false));
      assert.deepEqual(await folderRow(f, caseId), { url: null, shown: false, revision: 6 });
    });

    await t.test("two admins at the same revision at the same time", async () => {
      // The second waits for the first's case lock, then finds a newer link:
      // with no link yet, and with one.
      for (const expectedRevision of [0, 1]) {
        const caseId = await f.readyCase();
        if (expectedRevision) await ok(set(caseId, `${HOST}/:f:/s/clients/Start`));
        await refused(
          behind(
            f,
            admin.userId,
            {
              text: "select public.vitally_set_client_folder($1,$2,$3,$4)",
              values: [randomUUID(), caseId, expectedRevision, URL_A],
            },
            () => f.setClientFolder(f.siteCoordinator, caseId, URL_B, { expectedRevision }),
          ),
          CONFLICT,
          `the second at ${expectedRevision}`,
        );
        assert.deepEqual(await folderRow(f, caseId), { url: URL_A, shown: false, revision: expectedRevision + 1 });
        assert.equal((await folderHistory(f, caseId)).length, expectedRevision + 1);
      }
    });
  } finally {
    await f.close();
  }
});

test("client folder: which addresses are accepted, and where one is kept", async (t) => {
  const f = await createDatabaseFixture();
  try {
    const set = (caseId, url, options) => f.setClientFolder(f.siteCoordinator, caseId, url, options);
    const ofLength = (length) => `${HOST}/`.padEnd(length, "a%20b/");

    await t.test("accepted, and stored trimmed", async () => {
      const caseId = await officeCase(f);
      for (const url of [
        URL_A,
        "https://pcdc-example-my.sharepoint.com/personal/office/Ab12",
        "https://1drv.ms/f/s!Ab12",
        "https://onedrive.live.com/?id=Ab12",
        "HTTPS://PCDC-Example.SharePoint.com/:f:/s/x",
        ofLength(600),
        ofLength(2000),
      ]) {
        await ok(set(caseId, url), url);
        assert.equal((await folderRow(f, caseId)).url, url);
      }
      await ok(set(caseId, ` \n\t${URL_B}\r\n `));
      assert.equal((await folderRow(f, caseId)).url, URL_B);
    });

    await t.test("refused, and the answer never holds the address", async () => {
      const caseId = await officeCase(f);
      await ok(set(caseId, URL_A));
      const before = await f.stateSnapshot();
      for (const url of [
        "http://1drv.ms/f/x",
        "https://sharepoint.com/x",
        "https://evilsharepoint.com/x",
        "https://a.sharepoint.com.example.com/x",
        "https://a.sharepoint.com@example.com/x",
        "https://example.com\\.sharepoint.com/x",
        "https://a.sharepoint.com:8443/x",
        "https://a.sharepoint.com",
        "javascript:alert(1)",
        ofLength(2001),
        "https://.sharepoint.com/x",
        "https://a..sharepoint.com/x",
        "https://a.sharepoint.com./x",
        "https://1drv.ms.example.com/x",
        "https://x.1drv.ms/f",
        "https://a.sharepoint.com/x y",
        "https://a.sharepoint.com/x\ny",
        "https://a.sharepoint.com/<x",
        "https://a.sharepoint.com/x\\y",
        'https://a.sharepoint.com/x"y',
      ]) {
        const actionId = randomUUID();
        const failure = await refused(set(caseId, url, { actionId }), BAD_LINK, url);
        const text = JSON.stringify(failure);
        for (const part of [url, JSON.stringify(url).slice(1, -1)]) assert.equal(text.includes(part), false, url);
        assert.equal(await f.receiptsFor(actionId), 0, url);
      }
      assert.deepEqual(await f.stateSnapshot(), before, "the link stays as it was");
    });

    await t.test("the address is in no other table and no other answer", async () => {
      const marker = `fictional-folder-marker-${randomUUID()}`;
      const url = (n) => `${HOST}/:f:/s/${marker}/${n}`;
      // Three cases: one accepted, one waiting for a preparer, one for documents.
      const accepted = await reviewingCase(f);
      await ok(set(accepted, url(1)));
      await ok(set(accepted, url(2)));
      await approve(f, accepted);
      await ok(f.showClientFolder(f.siteCoordinator, accepted, true));
      const waiting = await officeCase(f);
      await ok(set(waiting, url(3)));
      const owing = await officeWaiting(f, ["W-2"]);
      await ok(set(owing, url(4)));

      const { rows: tables } = await f.sql(
        `select n.nspname||'.'||c.relname as name,exists(select 1 from pg_attribute a
            where a.attrelid=c.oid and a.attname='workspace_id' and not a.attisdropped) as owned
          from pg_class c join pg_namespace n on n.oid=c.relnamespace
          where n.nspname in ('public','vitally_private') and c.relkind in ('r','p') order by 1`,
      );
      assert.ok(tables.length > 40, `only ${tables.length} tables found`);
      const holding = [];
      for (const { name, owned } of tables) {
        // A table with no workspace is searched whole: the marker is this run's.
        const { n } = await one(
          f,
          `select count(*)::int as n from ${name} t where position($1 in to_jsonb(t)::text)>0${owned ? " and t.workspace_id=$2" : ""}`,
          owned ? [marker, f.workspaceId] : [marker],
        );
        if (n) holding.push([name, n]);
      }
      assert.deepEqual(holding, [["public.case_client_folders", 3]]);

      const { first } = await one(f, "select answers->>'tp_first_name' as first from public.cases where id=$1", [owing]);
      const read = async (client, table, column, caseId) => {
        const { data, error: failure } = await client.from(table).select("*").eq(column, caseId);
        assert.equal(failure, null, table);
        return data;
      };
      // Each answer, and the case it must be about for the search to mean anything.
      for (const [label, answer, about] of [
        ["the waiting list", await ok(f.preparer.rpc("vitally_waiting_cases")), waiting],
        ["the documents list", await ok(f.intaker.rpc("vitally_documents_waiting")), owing],
        ["one client's documents", await ok(f.intaker.rpc("vitally_client_documents", { p_case_id: owing })), owing],
        ["the name search", await ok(f.intaker.rpc("vitally_find_client", { p_name: first })), owing],
        ["the season export", await ok(f.siteCoordinator.rpc("vitally_export_season")), accepted],
        ["the client's case", await read(f.applicantA, "cases", "id", accepted), accepted],
        ["the client's history", await read(f.applicantA, "client_events", "case_id", accepted), accepted],
      ]) {
        const text = JSON.stringify(answer);
        assert.ok(text.includes(about), `${label} is about the case`);
        assert.equal(text.includes(marker), false, label);
      }
    });

    await t.test("deleting the case deletes its link", async () => {
      const caseId = await officeCase(f);
      await ok(set(caseId, URL_A));
      await f.sql("delete from public.cases where id=$1", [caseId]);
      assert.equal(await folderRow(f, caseId), undefined);
    });
  } finally {
    await f.close();
  }
});
