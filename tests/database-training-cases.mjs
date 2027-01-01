import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { createDatabaseFixture } from "./support/database-fixture.mjs";
import { openDatabase } from "../tools/admin/database.mjs";
import { assertTestTarget } from "../tools/admin/test-target.mjs";
import { relabelSeason } from "../tools/admin/relabel-season.mjs";
import { TRAINING_SEASON } from "../tools/admin/training-target.mjs";
import { PRACTICE_STAFF, ensurePracticeStaff, readPracticeStaff } from "../tools/admin/training-staff.mjs";
import { loadTrainingFiles, planCopies, stepId } from "../tools/admin/training-plan.mjs";
import { runTraining } from "../tools/admin/training-cases.mjs";
import { nyToday } from "../src/volunteer-schedule.mjs";
import { parseCsv } from "./support/parse-csv.mjs";

// tools/admin/training-cases.mjs and its parts, against real Supabase: the two
// practice staff accounts, then the practice cases (OpenSpec change
// add-training-cases).

const AUTH_OPTIONS = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

// A workspace in the training season, and practice staff with addresses of
// their own: test files run in parallel on one stack, and an address has one
// account there.
async function trainingFixture() {
  const f = await createDatabaseFixture();
  const client = await openDatabase({ kind: "test" });
  const target = await assertTestTarget();
  const admin = createClient(target.apiUrl, target.adminKey, AUTH_OPTIONS);
  const emails = [];
  // The two people with addresses of their own, cleaned up by close(). `suffix`
  // makes another pair in the same workspace.
  const practicePair = (suffix = "") =>
    Object.fromEntries(
      Object.entries(PRACTICE_STAFF).map(([who, person]) => {
        const email = `${randomUUID()}@vitally.invalid`;
        emails.push(email);
        return [who, { ...person, personKey: person.personKey + suffix, email }];
      }),
    );
  const staff = practicePair();
  const authUsers = async () =>
    (
      await client.query(
        "select id::text, banned_until::text from auth.users where email = any($1) order by id",
        [emails],
      )
    ).rows;
  const close = async () => {
    try {
      const made = await authUsers();
      await f.close();
      for (const { id } of made) {
        const { error } = await admin.auth.admin.deleteUser(id);
        if (error) throw new Error("Practice account cleanup failed.");
      }
    } finally {
      await client.end();
    }
  };
  try {
    const { rows } = await client.query("select current_season from public.workspaces where id = $1", [f.workspaceId]);
    const from = Number(rows[0].current_season);
    if (from !== TRAINING_SEASON)
      await relabelSeason(client, { workspaceId: f.workspaceId, from, to: TRAINING_SEASON, apply: true });
  } catch (error) {
    await close();
    throw error;
  }
  return { f, client, admin, staff, practicePair, authUsers, close, publicClient: () => createClient(target.apiUrl, target.publishableKey, AUTH_OPTIONS) };
}

const STAFF_TABLES = ["people", "volunteer_profiles", "roster_entries", "certificates", "accounts"];

// Every staff row of the workspace, by table.
async function staffRows(client, workspaceId) {
  const rows = {};
  for (const table of STAFF_TABLES)
    rows[table] = (
      await client.query(
        `select to_jsonb(t.*) as record from public.${table} t where t.workspace_id = $1 order by to_jsonb(t.*)::text`,
        [workspaceId],
      )
    ).rows.map((row) => row.record);
  return rows;
}

test("practice staff against real Supabase", async (t) => {
  const { f, client, admin, staff, practicePair, authUsers, close, publicClient } = await trainingFixture();
  const options = { admin, workspaceId: f.workspaceId, siteCoordinator: "site_coordinator", staff };
  // Under the fixture's setup lock, like every other add_staff_member call.
  const ensure = (changes = {}) =>
    f.withSetupLock(() => ensurePracticeStaff(client, { ...options, ...changes }));

  // Refused, in words that give away no address and no user id.
  const refused = (pattern) => (error) => {
    assert.equal(error.code, "TRAINING_SETUP");
    assert.match(error.message, pattern);
    assert.doesNotMatch(error.message, /@|[0-9a-f]{8}-[0-9a-f]{4}/);
    return true;
  };

  const practiceRow = async (personKey) =>
    (
      await client.query(
        `select p.name, p.user_id::text, e.roles, a.status, u.banned_until,
                vitally_private.cleared(p.workspace_id, p.id) as cleared
           from public.people p
           join public.roster_entries e on e.workspace_id = p.workspace_id and e.person_id = p.id and e.season = $3
           join public.accounts a on a.workspace_id = p.workspace_id and a.person_id = p.id
           join auth.users u on u.id = p.user_id
          where p.workspace_id = $1 and p.person_key = $2`,
        [f.workspaceId, personKey, TRAINING_SEASON],
      )
    ).rows[0];

  const snapshot = async () => ({
    ...(await staffRows(client, f.workspaceId)),
    authUsers: await authUsers(),
  });

  // As the dry run reads: a write would be refused.
  const readOnly = async () => {
    await client.query("begin read only");
    try {
      return await readPracticeStaff(client, options);
    } finally {
      await client.query("rollback");
    }
  };

  const setBan = async (email, ban_duration) => {
    const { rows } = await client.query("select id from auth.users where email = $1", [email]);
    const { error } = await admin.auth.admin.updateUserById(rows[0].id, { ban_duration });
    assert.equal(error, null);
  };

  // A correct one-time code, submitted as the sign-in page submits it.
  const signInWithGeneratedCode = async (email) => {
    const generate = () => admin.auth.admin.generateLink({ type: "magiclink", email });
    let made = await generate();
    if (made.error) {
      await setBan(email, "none");
      made = await generate();
      await setBan(email, "876000h");
    }
    assert.equal(made.error, null);
    assert.match(made.data.properties.email_otp, /^[0-9]+$/);
    const { data, error } = await publicClient().auth.verifyOtp({
      email,
      token: made.data.properties.email_otp,
      type: "email",
    });
    return { session: data?.session ?? null, error };
  };

  try {
    await t.test("someone who isn't a site coordinator is refused, and nothing is made", async () => {
      const before = await snapshot();
      for (const siteCoordinator of ["preparer", "nobody_here"])
        await assert.rejects(() => ensure({ siteCoordinator }), refused(/site coordinator/));
      assert.deepEqual(await snapshot(), before);
      assert.deepEqual(before.authUsers, []);
    });

    await t.test("a key or an address that is someone else's is refused, and nothing is made", async () => {
      const before = await snapshot();
      const taken = [
        { ...staff, preparer: { ...staff.preparer, personKey: "preparer" } },
        { ...staff, preparer: { ...staff.preparer, email: f.roleAccounts.preparer.email } },
      ];
      for (const changed of taken)
        await assert.rejects(() => ensure({ staff: changed }), refused(/someone else/));
      assert.deepEqual(await snapshot(), before);
      const { rows } = await client.query("select banned_until from auth.users where id = $1", [f.preparerUserId]);
      assert.equal(rows[0].banned_until, null);
    });

    await t.test("before the first run, neither person is there", async () => {
      assert.deepEqual(await readOnly(), {
        coordinatorUserId: f.siteCoordinatorUserId,
        office: null,
        preparer: null,
      });
    });

    await t.test("both people are set up, cleared and banned", async () => {
      const others = async () => {
        const rows = await staffRows(client, f.workspaceId);
        const keys = Object.values(staff).map((person) => person.personKey);
        const practice = rows.people.filter((row) => keys.includes(row.person_key)).map((row) => row.id);
        return Object.fromEntries(
          Object.entries(rows).map(([table, list]) => [
            table,
            list.filter((row) => !practice.includes(table === "people" ? row.id : row.person_id)),
          ]),
        );
      };
      const before = await others();
      const made = await ensure();
      for (const [who, roles] of [["office", ["admin"]], ["preparer", ["preparer"]]]) {
        const row = await practiceRow(staff[who].personKey);
        assert.equal(row.name, staff[who].name);
        assert.deepEqual(row.roles, roles);
        assert.equal(row.cleared, true);
        assert.equal(row.status, "active");
        assert.ok(new Date(row.banned_until) > new Date("2070-01-01"));
        assert.equal(row.user_id, made[who].userId);
      }
      assert.deepEqual(await others(), before);
      assert.deepEqual(await readOnly(), {
        coordinatorUserId: f.siteCoordinatorUserId,
        office: { userId: made.office.userId, ready: true },
        preparer: { userId: made.preparer.userId, ready: true },
      });
    });

    const createBanned = async ({ email }) => {
      const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true, ban_duration: "876000h" });
      assert.equal(error, null);
      return data.user.id;
    };
    const setUp = async (pair, ids) => {
      for (const who of ["office", "preparer"]) {
        const row = await practiceRow(pair[who].personKey);
        assert.equal(row.cleared, true);
        assert.deepEqual(row.roles, pair[who].roles);
        if (ids[who]) assert.equal(row.user_id, ids[who]);
      }
    };

    await t.test("a run that stopped after making a banned account is finished", async () => {
      const pair = practicePair("_stopped_account");
      const office = await createBanned(pair.office);
      await ensure({ staff: pair });
      await setUp(pair, { office });
    });

    await t.test("a run that stopped before saving someone's roles is finished", async () => {
      const pair = practicePair("_stopped_roles");
      const office = await createBanned(pair.office);
      await f.withSetupLock(() =>
        client.query("select vitally_private.add_staff_member($1, $2, $3, $4)", [
          f.workspaceId,
          office,
          pair.office.personKey,
          pair.office.name,
        ]),
      );
      await ensure({ staff: pair });
      await setUp(pair, { office });
    });

    await t.test("a second run changes nothing", async () => {
      const before = await snapshot();
      await ensure();
      assert.deepEqual(await snapshot(), before);
    });

    await t.test("a correct code gives no session", async () => {
      // The control: the same steps sign in an account that isn't banned.
      const control = await f.provision();
      assert.ok((await signInWithGeneratedCode(control.email)).session);
      for (const { email } of [staff.office, staff.preparer]) {
        const answer = await signInWithGeneratedCode(email);
        assert.equal(answer.session, null);
        assert.equal(answer.error?.code, "user_banned");
      }
    });

    await t.test("an account that isn't banned for long is banned again", async () => {
      for (const duration of ["none", "24h"]) {
        await setBan(staff.preparer.email, duration);
        assert.equal((await readOnly()).preparer.ready, false);
        await ensure();
        const row = await practiceRow(staff.preparer.personKey);
        assert.ok(new Date(row.banned_until) > new Date("2070-01-01"));
      }
    });

    await t.test("a deactivated practice account is refused and stays deactivated", async () => {
      const { rows } = await client.query(
        `select a.person_id, a.revision::int from public.accounts a
           join public.people p on p.workspace_id = a.workspace_id and p.id = a.person_id
          where a.workspace_id = $1 and p.person_key = $2`,
        [f.workspaceId, staff.office.personKey],
      );
      const { error } = await f.siteCoordinator.rpc("vitally_deactivate_account", {
        p_action_id: randomUUID(),
        p_volunteer_id: rows[0].person_id,
        p_expected_revision: rows[0].revision,
      });
      assert.equal(error, null);
      const before = await snapshot();
      await assert.rejects(() => ensure(), refused(/Practice Office.*deactivated/));
      await assert.rejects(() => readOnly(), refused(/Practice Office.*deactivated/));
      assert.deepEqual(await snapshot(), before);
      assert.equal((await practiceRow(staff.office.personKey)).status, "deactivated");
    });
  } finally {
    await close();
  }
});

test("practice cases against real Supabase", async (t) => {
  const { f, client, admin, staff, authUsers, close } = await trainingFixture();
  const files = await loadTrainingFiles();
  const runDir = await mkdtemp(path.join(tmpdir(), "training-"));
  const csvPath = (seed) => path.join(runDir, "training-cases", `seed-${seed}.csv`);

  const defaults = { siteCoordinator: "site_coordinator", seed: "main", copies: 2, start: "waiting", only: undefined, apply: true };
  // Options first; `over` replaces what the command itself passes.
  const run = (changes = {}, over = {}) =>
    runTraining({
      client,
      admin,
      workspaceId: f.workspaceId,
      files,
      options: { ...defaults, ...changes },
      staff,
      runDir,
      today: nyToday(Date.now()),
      log: () => {},
      ...over,
    });
  const plan = (changes = {}) => planCopies({ ...files, ...defaults, ...changes });
  const copyOf = (scenario, number, changes = {}) =>
    plan({ only: [scenario], copies: number, ...changes }).at(-1);

  // The ids of the cases made for a copy: one, or none. On the fixture's own
  // connection, so it can also be read while the command is in a transaction.
  const casesOf = async (copy) =>
    (
      await f.sql(
        `select c.id from public.action_receipts r join public.cases c on c.id = r.target_id
          where r.workspace_id = $1 and r.action_id = $2`,
        [f.workspaceId, stepId(copy, "create")],
      )
    ).rows.map((row) => row.id);
  const caseOf = async (copy) => {
    const ids = await casesOf(copy);
    assert.equal(ids.length, 1, copy.key);
    return ids[0];
  };
  const caseRow = async (copy) =>
    (await f.sql("select * from public.cases where id = $1", [await caseOf(copy)])).rows[0];
  const caseCount = async () =>
    (await client.query("select count(*)::int as n from public.cases where workspace_id = $1", [f.workspaceId])).rows[0].n;

  const everythingIn = async () => ({
    ...(await f.stateSnapshot()),
    ...(await staffRows(client, f.workspaceId)),
    authUsers: await authUsers(),
  });
  const waiting = async (actor, queue) => {
    const { data, error } = await actor.rpc("vitally_waiting_cases");
    assert.equal(error, null);
    return data.filter((c) => c.queue === queue);
  };
  const csvRows = async (seed) => {
    const [header, ...rows] = parseCsv(await readFile(csvPath(seed), "utf8"));
    return rows.map((row) => Object.fromEntries(header.map((name, i) => [name, row[i]])));
  };
  const writesNothing = async (refusal, changes, over) => {
    const before = await everythingIn();
    await assert.rejects(() => run(changes, over), refusal);
    assert.deepEqual(await everythingIn(), before);
  };
  const refused = (message) => ({ code: "TRAINING_REFUSED", message });

  // The connection, failing once at one step: before it runs, or after it
  // committed, as when the answer is lost on the way back.
  const failingAt = (copy, step, { committed = false, code = "XX000" } = {}) => {
    const id = stepId(copy, step);
    const broken = () => Object.assign(new Error(`lost ${staff.office.email}`), { code });
    let reached = false;
    return {
      query: async (text, values) => {
        const here = Array.isArray(values) && values.includes(id);
        if (here && !committed) throw broken();
        if (here) reached = true;
        const result = await client.query(text, values);
        if (reached && text === "commit") {
          reached = false;
          throw broken();
        }
        return result;
      },
    };
  };
  // The connection, with `meanwhile` run between a step's check and its call.
  const interruptedAt = (copy, step, meanwhile) => ({
    query: async (text, values) => {
      if (Array.isArray(values) && values.includes(stepId(copy, step))) await meanwhile();
      return client.query(text, values);
    },
  });
  const ASK = /Stop here and ask the developer\.$/;
  const RETRY = /Run the same command again to finish it\.$/;
  const stoppedAt = (copy, step, advice = ASK) => (error) => {
    assert.equal(error.code, "TRAINING_STEP_FAILED");
    assert.match(error.message, advice);
    assert.ok(error.message.includes(copy.key) && error.message.includes(step), error.message);
    assert.doesNotMatch(error.message, /@|lost/);
    return true;
  };

  // Every row of one case, and the lines a run prints for its copies.
  const rowsOf = async (caseId) =>
    Object.fromEntries(
      Object.entries(await f.stateSnapshot()).map(([table, rows]) => [
        table,
        rows.filter((row) => [row.id, row.case_id, row.target_id].includes(caseId)),
      ]),
    );
  const reassign = async (copy) => {
    const { id, preparer_id } = await caseRow(copy);
    await f.act(f.siteCoordinator, id, "ASSIGN_CASE", {
      slot: "preparer",
      personId: f.roleAccounts.preparer.personId,
      expectedHolderId: preparer_id,
    });
  };
  const copyLines = (lines) => lines.filter((line) => line.startsWith("Scenario "));
  const SET_ASIDE =
    "Someone has already worked on this case, so it was left as it is. Ask an Admin to close it if it isn't needed.";

  try {
    const planned = [];
    await t.test("a dry run writes nothing", async () => {
      const before = await everythingIn();
      const lines = [];
      const result = await run({ apply: false }, { log: (line) => lines.push(line) });
      planned.push(...copyLines(lines));
      assert.ok(lines.includes("Practice accounts: Practice Office will be created; Practice Preparer will be created."));
      assert.equal(
        lines.at(-1),
        "Dry run, nothing written: 12 to add, 0 to finish, 0 already there. Run again with --apply to write it.",
      );
      assert.equal(result.csvPath, null);
      assert.deepEqual(await everythingIn(), before);
      assert.deepEqual(before.authUsers, []);
      await assert.rejects(readFile(csvPath("main")), { code: "ENOENT" });
      assert.equal(planned.length, 12);
      for (const [i, copy] of plan().entries()) {
        for (const text of [`Scenario ${copy.scenario}`, `set ${copy.set}`, copy.start, copy.client.name, copy.client.street, ...copy.employers.map((e) => e.name)])
          assert.ok(planned[i].includes(text), `${planned[i]} names ${text}`);
        assert.match(planned[i], /: new$/);
      }
    });

    await t.test("another season is refused, and nothing is written", async () => {
      const move = (from, to) => relabelSeason(client, { workspaceId: f.workspaceId, from, to, apply: true });
      await move(TRAINING_SEASON, 2026);
      try {
        await writesNothing(refused(/2027/));
        await writesNothing(refused(/2027/), { apply: false });
      } finally {
        await move(2026, TRAINING_SEASON);
      }
    });

    await t.test("a paused workspace is refused, and nothing is written", async () => {
      assert.equal((await f.siteCoordinator.rpc("vitally_pause_service")).error, null);
      try {
        await writesNothing(refused(/paused/));
      } finally {
        assert.equal((await f.siteCoordinator.rpc("vitally_resume_service")).error, null);
      }
    });

    await t.test("a database without migration 079 is refused, and nothing is written", async () => {
      // Asks this stack for a migration it doesn't have.
      const older = {
        query: (text, values) =>
          client.query(text, values?.map((value) => (value === "079_client_folder_link.sql" ? "079_missing.sql" : value))),
      };
      await writesNothing(refused(/079_client_folder_link/), {}, { client: older });
    });

    await t.test("a missing label is refused, and nothing is written", async () => {
      const { rows } = await client.query(
        "select id, color from public.case_labels where workspace_id = $1 and name = 'City Tax'",
        [f.workspaceId],
      );
      const rename = async (expectedRevision, name) =>
        assert.equal(
          (await f.saveLabel(f.siteCoordinator, { labelId: rows[0].id, expectedRevision, name, color: rows[0].color })).error,
          null,
        );
      await rename(1, "Philadelphia");
      try {
        await writesNothing(refused(/City Tax/));
      } finally {
        await rename(2, "City Tax");
      }
    });

    await t.test("waiting copies can be claimed by a preparer", async () => {
      const lines = [];
      // Under the fixture's setup lock: this run adds the two people.
      const result = await f.withSetupLock(() => run({}, { log: (line) => lines.push(line) }));
      assert.deepEqual(result, { created: 12, finished: 0, unchanged: 0, setAside: 0, csvPath: csvPath("main") });
      const withoutState = (line) => line.slice(0, line.lastIndexOf(": "));
      assert.deepEqual(copyLines(lines).map(withoutState), planned.map(withoutState));
      assert.ok(lines.includes("12 added, 0 finished, 0 already there."));
      assert.equal((await waiting(f.preparer, "preparation")).length, 12);
      await f.act(f.preparer, await caseOf(copyOf("1", 1)), "CLAIM_PREPARATION");
    });

    await t.test("Pending review copies can be claimed by a reviewer", async () => {
      const result = await run({ start: "review" });
      assert.equal(result.created, 10);
      const review = await waiting(f.reviewer, "review");
      assert.equal(review.length, 10);
      for (const c of review) assert.equal(c.preparerName, staff.preparer.name);
      await f.act(f.reviewer, await caseOf(copyOf("2", 1, { start: "review" })), "CLAIM_REVIEW");
    });

    await t.test("each case holds what its copy says", async () => {
      for (const copy of [...plan(), ...plan({ start: "review" })]) {
        const id = await caseOf(copy);
        const { rows } = await client.query(
          `select c.owner_user_id, c.origin, c.season, c.answers,
                  (select phone from public.case_contacts where case_id = c.id) as phone,
                  (select count(*)::int from public.document_requests where case_id = c.id) as requests,
                  (select count(*)::int from public.case_client_folders where case_id = c.id) as folders,
                  (select fields from public.preparer_shaded_fields where case_id = c.id) as fields,
                  array(select l.name from public.case_label_links k join public.case_labels l on l.id = k.label_id
                         where k.case_id = c.id and k.active order by l.name) as labels,
                  (select jsonb_object_agg(slot_id, status) from public.case_document_cards where case_id = c.id) as cards
             from public.cases c where c.id = $1`,
          [id],
        );
        const { tp_phone, ...answers } = copy.answers;
        const review = copy.start === "review";
        assert.deepEqual(
          rows[0],
          {
            owner_user_id: null,
            origin: "assisted",
            season: TRAINING_SEASON,
            answers,
            phone: tp_phone,
            requests: 0,
            folders: 0,
            fields: review ? copy.volunteerFields : null,
            labels: [...copy.labels].sort(),
            cards: Object.fromEntries(copy.cards.map((slot) => [slot, review ? "verified" : "received"])),
          },
          copy.key,
        );
      }
    });

    await t.test("scenario 6's 1099-G is missing, and a preparer can request it", async () => {
      const id = await caseOf(copyOf("6", 1));
      const { rows } = await client.query(
        "select slot_id from public.case_document_cards where case_id = $1 and slot_id like '1099g%'",
        [id],
      );
      assert.deepEqual(rows, []);
      await f.act(f.preparer, id, "CLAIM_PREPARATION");
      await f.act(f.preparer, id, "REQUEST_DOCUMENT", { title: "1099-G", message: "Please send your fictional 1099-G." });
    });

    await t.test("a case's history follows the steps", async () => {
      for (const start of ["waiting", "review"]) {
        const copy = copyOf("4", 1, { start });
        const { rows } = await client.query(
          // The two that share one time are read in the order they were made.
          `select action, detail from public.case_events where case_id = $1
            order by created_at, action = 'CLAIM_PREPARATION'`,
          [await caseOf(copy)],
        );
        const label = ({ action, detail }) =>
          [action, detail.name ?? (action === "SET_DOCUMENT_CARD" && `${detail.slotId} ${detail.status}`)].filter(Boolean).join(" ");
        const cards = (status) => copy.cards.map((slot) => `SET_DOCUMENT_CARD ${slot} ${status}`);
        assert.deepEqual(rows.map(label), [
          "SAVE_ANSWERS",
          "SUBMIT",
          ...copy.labels.map((name) => `ADD_CASE_LABEL ${name}`),
          ...cards("received"),
          "VERIFY_INTAKE",
          ...(start === "review"
            ? ["CLAIM_PREPARATION", ...cards("verified"), "SAVE_PREPARER_FIELDS", "SUBMIT_REVIEW"]
            : []),
        ]);
      }
    });

    await t.test("the same command twice changes nothing, claimed cases included", async () => {
      const before = await everythingIn();
      assert.deepEqual(await run(), { created: 0, finished: 0, unchanged: 12, setAside: 0, csvPath: csvPath("main") });
      assert.deepEqual(await everythingIn(), before);
    });

    await t.test("more copies only add", async () => {
      const old = await Promise.all(plan().map(caseRow));
      const before = await caseCount();
      const result = await run({ copies: 3 });
      assert.deepEqual([result.created, result.finished, result.unchanged], [6, 0, 12]);
      assert.equal(await caseCount(), before + 6);
      assert.deepEqual(await Promise.all(plan().map(caseRow)), old);
      for (const { id } of files.scenarios) await caseOf(copyOf(id, 3));
    });

    await t.test("a stopped run is finished by the same command, with one case per copy", async () => {
      const stops = [
        { start: "waiting", step: (copy) => `received:${copy.cards[1]}` },
        { start: "review", step: () => "claimed" },
        { start: "review", step: (copy) => `verified:${copy.cards[1]}` },
      ];
      for (const [i, { start, step }] of stops.entries()) {
        const options = { seed: `stop-${i}`, only: ["3"], start };
        const [first, second] = plan(options);
        const before = await caseCount();
        const stopped = [];
        await assert.rejects(
          () => run(options, { client: failingAt(second, step(second), { code: "ECONNRESET" }), log: (line) => stopped.push(line) }),
          stoppedAt(second, step(second), RETRY),
        );
        assert.ok(stopped.includes("Stopped: 1 added, 0 finished, 0 already there."), stopped.join("\n"));
        assert.deepEqual((await csvRows(options.seed)).map((row) => row.lastName), [first.client.lastName]);
        const unfinished = await caseOf(second);
        for (const [actor, queue] of [[f.preparer, "preparation"], [f.reviewer, "review"]])
          assert.ok(!(await waiting(actor, queue)).some((c) => c.caseId === unfinished), `${start} ${queue}`);

        const lines = [];
        await run({ ...options, apply: false }, { log: (line) => lines.push(line) });
        assert.ok(lines.includes("Practice accounts: both are ready."));
        assert.match(copyLines(lines)[0], /: already there$/);
        assert.match(copyLines(lines)[1], /: unfinished$/);

        const result = await run(options);
        assert.deepEqual([result.created, result.finished, result.unchanged], [0, 1, 1]);
        assert.equal(await caseOf(second), unfinished);
        assert.equal(await caseCount(), before + 2);
        assert.equal((await csvRows(options.seed)).length, 2);
        const [actor, queue] = start === "waiting" ? [f.preparer, "preparation"] : [f.reviewer, "review"];
        assert.ok((await waiting(actor, queue)).some((c) => c.caseId === unfinished));
      }
    });

    await t.test("a step whose answer was lost is not done twice", async () => {
      const options = { seed: "answer", only: ["3"], copies: 1 };
      const [copy] = plan(options);
      for (const step of ["create", "submit"])
        await assert.rejects(
          () => run(options, { client: failingAt(copy, step, { committed: true }) }),
          stoppedAt(copy, step),
        );
      const before = await caseCount();
      assert.equal((await run(options)).finished, 1);
      assert.equal(await caseCount(), before);
      assert.equal((await csvRows("answer")).length, 1);
    });

    await t.test("an unfinished copy someone has worked on is set aside, and the others are added", async () => {
      const received = (copy) => `received:${copy.cards[1]}`;
      const admin = f.siteCoordinator;
      const situations = {
        claimed: {
          start: "waiting",
          step: received,
          acted: async (id, copy) => {
            await f.act(admin, id, "VERIFY_INTAKE", { checks: await f.checksFor(id) });
            await f.act(f.preparer, id, "CLAIM_PREPARATION");
            await f.act(f.preparer, id, "SET_DOCUMENT_CARD", { slotId: copy.cards[0], status: "verified" });
          },
        },
        closed: {
          start: "waiting",
          step: received,
          acted: (id) => f.act(admin, id, "CLOSE_CASE", { confirmed: true, reason: "duplicate" }),
          says: "Someone has already closed this case, so it was left as it is.",
        },
        // Still at the stage the next step expects, with another preparer.
        reassigned: { start: "review", step: (copy) => `verified:${copy.cards[1]}`, acted: (id, copy) => reassign(copy) },
      };
      for (const [name, { start, step, acted, says = SET_ASIDE }] of Object.entries(situations)) {
        const options = { seed: `aside-${name}`, only: ["3"], start };
        const [first, second] = plan(options);
        await assert.rejects(
          () => run(options, { client: failingAt(first, step(first)) }),
          stoppedAt(first, step(first)),
        );
        const id = await caseOf(first);
        await acted(id, first);
        const before = await rowsOf(id);
        const ending = `: set aside (client number ${(await caseRow(first)).client_number}). ${says}`;

        const dry = [];
        assert.equal((await run({ ...options, apply: false }, { log: (line) => dry.push(line) })).setAside, 1);
        assert.ok(copyLines(dry)[0].endsWith(ending), dry[0]);
        assert.match(dry.at(-1), /, 1 set aside\./);

        const lines = [];
        const result = await run(options, { log: (line) => lines.push(line) });
        assert.deepEqual([result.created, result.finished, result.unchanged, result.setAside], [1, 0, 0, 1], name);
        assert.ok(copyLines(lines)[0].endsWith(ending), lines[0]);
        assert.ok(lines.includes("1 added, 0 finished, 0 already there, 1 set aside."));
        assert.deepEqual(await rowsOf(id), before, name);
        await caseOf(second);
        assert.deepEqual((await csvRows(options.seed)).map((row) => row.lastName), [second.client.lastName]);
      }
    });

    await t.test("a copy someone moves on during a step is set aside; any other conflict stops the run", async () => {
      const options = { seed: "during", only: ["3"] };
      const [first, second] = plan(options);
      const step = `received:${first.cards[1]}`;
      const contact = async () =>
        f.act(f.siteCoordinator, await caseOf(first), "UPDATE_CONTACT", { bestContactNote: "A fictional note." });
      await assert.rejects(
        () => run(options, { client: interruptedAt(first, step, contact) }),
        stoppedAt(first, step, RETRY),
      );

      let before;
      const screen = async () => {
        const id = await caseOf(first);
        await f.act(f.siteCoordinator, id, "VERIFY_INTAKE", { checks: await f.checksFor(id) });
        before = await rowsOf(id);
      };
      const result = await run(options, { client: interruptedAt(first, step, screen) });
      assert.deepEqual([result.created, result.finished, result.setAside], [1, 0, 1]);
      assert.deepEqual(await rowsOf(await caseOf(first)), before);
      await caseOf(second);

      const review = { ...options, start: "review", copies: 1 };
      const [held] = plan(review);
      const taken = interruptedAt(held, `verified:${held.cards[1]}`, () => reassign(held));
      assert.equal((await run(review, { client: taken })).setAside, 1);
    });

    await t.test("a spouse's phone is kept with the contact details, and the run can be repeated", async () => {
      const changed = structuredClone(files);
      changed.scenarios.find(({ id }) => id === "2").answers.sp_phone = "2155550199";
      const options = { seed: "spouse-phone", only: ["2"], copies: 1 };
      assert.equal((await run(options, { files: changed })).created, 1);
      assert.equal((await run(options, { files: changed })).unchanged, 1);
    });

    await t.test("changed answers need a new seed", async () => {
      const changed = structuredClone(files);
      changed.scenarios[0].answers.tp_job_title = "Line cook";
      await writesNothing(refused(/new seed/), {}, { files: changed });
      await writesNothing(refused(/new seed/), { apply: false }, { files: changed });
      // The CSV lists every scenario, so a run for another one is refused too.
      await writesNothing(refused(/new seed/), { only: ["3"] }, { files: changed });
    });

    await t.test("a changed amount only changes the CSV", async () => {
      const changed = structuredClone(files);
      for (const set of Object.values(changed.scenarios[0].sets)) set["W-2 box 2"] = "1.23";
      const before = await everythingIn();
      assert.equal((await run({}, { files: changed })).created, 0);
      assert.deepEqual(await everythingIn(), before);
      const amounts = (rows) => rows.filter((row) => row.scenario === "1").map((row) => row["W-2 box 2"]);
      assert.deepEqual([...new Set(amounts(await csvRows("main")))], ["1.23"]);
    });

    await t.test("the CSV lists every finished copy of the seed, as its case has it", async () => {
      await run({ only: ["1"], copies: 1 });
      const rows = await csvRows("main");
      const copies = [...plan({ copies: 3 }), ...plan({ start: "review" })];
      assert.equal(rows.length, copies.length);
      for (const copy of copies) {
        const { client_number, answers } = await caseRow(copy);
        const row = rows.find((r) => r.clientNumber === String(client_number));
        assert.deepEqual(
          [row.scenario, row.start, row.set, row.firstName, row.lastName, row.street, row.city, row.state, row.zip],
          [copy.scenario, copy.start, copy.set, answers.tp_first_name, answers.tp_last_name, answers.addr_street, answers.addr_city, answers.addr_state, answers.addr_zip],
        );
      }
    });

    await t.test("a CSV that can't be written says so, and the cases exist", async () => {
      const file = path.join(runDir, "a-file");
      await writeFile(file, "");
      const options = { seed: "csv", only: ["3"], copies: 1 };
      const [copy] = plan(options);
      // An earlier step's error is the one that is reported.
      await assert.rejects(
        () => run(options, { runDir: file, client: failingAt(copy, "submit") }),
        stoppedAt(copy, "submit"),
      );
      await assert.rejects(() => run(options, { runDir: file }), {
        code: "TRAINING_CSV",
        message: "The cases were added, but the CSV could not be written. Close it if it is open, then run the same command again.",
      });
      assert.equal((await caseRow(copy)).stage, "preparation_ready");
      assert.equal((await run(options)).unchanged, 1);
      assert.equal((await csvRows("csv")).length, 1);
    });

    await t.test("nobody is invited by email", async () => {
      const { rows } = await client.query(
        "select count(*)::int as n from public.accounts where workspace_id = $1 and status = 'invited'",
        [f.workspaceId],
      );
      assert.equal(rows[0].n, 0);
    });
  } finally {
    await rm(runDir, { recursive: true, force: true });
    await close();
  }
});
