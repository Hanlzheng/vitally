import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createDatabaseFixture } from "./support/database-fixture.mjs";
import { openDatabase } from "../tools/admin/database.mjs";
import { assertTestTarget } from "../tools/admin/test-target.mjs";
import { relabelSeason } from "../tools/admin/relabel-season.mjs";
import { TRAINING_SEASON } from "../tools/admin/training-target.mjs";
import { PRACTICE_STAFF, ensurePracticeStaff, readPracticeStaff } from "../tools/admin/training-staff.mjs";

// tools/admin/training-cases.mjs and its parts, against real Supabase: the two
// practice staff accounts (OpenSpec change add-training-cases).

const AUTH_OPTIONS = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

// A workspace in the training season, and practice staff with addresses of
// their own: test files run in parallel on one stack, and an address has one
// account there.
async function trainingFixture() {
  const f = await createDatabaseFixture();
  const client = await openDatabase({ kind: "test" });
  const target = await assertTestTarget();
  const admin = createClient(target.apiUrl, target.adminKey, AUTH_OPTIONS);
  const staff = Object.fromEntries(
    Object.entries(PRACTICE_STAFF).map(([who, person]) => [
      who,
      { ...person, email: `${randomUUID()}@vitally.invalid` },
    ]),
  );
  const authUsers = async () =>
    (
      await client.query(
        "select id::text, banned_until::text from auth.users where email = any($1) order by id",
        [Object.values(staff).map((person) => person.email)],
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
  return { f, client, admin, staff, authUsers, close, publicClient: () => createClient(target.apiUrl, target.publishableKey, AUTH_OPTIONS) };
}

test("practice staff against real Supabase", async (t) => {
  const { f, client, admin, staff, authUsers, close, publicClient } = await trainingFixture();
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

  const snapshot = async () => {
    const rows = {};
    for (const table of ["people", "volunteer_profiles", "roster_entries", "certificates", "accounts"])
      rows[table] = (
        await client.query(
          `select to_jsonb(t.*) as record from public.${table} t where t.workspace_id = $1 order by to_jsonb(t.*)::text`,
          [f.workspaceId],
        )
      ).rows.map((row) => row.record);
    return { ...rows, authUsers: await authUsers() };
  };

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
      const others = async () =>
        (await snapshot()).roster_entries.filter((row) => Object.values(f.roleAccounts).some((r) => r.personId === row.person_id));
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
