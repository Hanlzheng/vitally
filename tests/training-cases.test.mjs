import test from "node:test";
import assert from "node:assert/strict";
import { callRpcsTogether } from "../tools/admin/act-as.mjs";
import {
  TRAINING_PROJECT_REF,
  TRAINING_SEASON,
  assertTrainingTarget,
} from "../tools/admin/training-target.mjs";

// A complete classroom configuration for `ref` in which every setting agrees.
function classroomSetup(ref) {
  const database = (projectRef, host) => ({
    host,
    port: 5432,
    database: "postgres",
    user: `postgres.${projectRef}`,
    connectionMode: "session",
  });
  const host = "aws-0-class.pooler.supabase.com";
  return {
    env: {
      VITALLY_ADMIN_SUPABASE_URL: `https://${ref}.supabase.co`,
      VITALLY_ADMIN_AUTH_KEY: "secret",
      VITALLY_ADMIN_DATABASE_URL: `postgresql://postgres.${ref}:secret@${host}:5432/postgres?sslmode=verify-full`,
      VITALLY_CLASSROOM_PROJECT_REF: ref,
      VITALLY_ADMIN_CONFIRMED_PROJECT_REF: ref,
    },
    manifest: {
      version: 1,
      test: {
        mode: "hosted",
        projectRef: "testref",
        apiOrigin: "https://testref.supabase.co",
        database: database("testref", "aws-0-test.pooler.supabase.com"),
      },
      classroom: {
        projectRef: ref,
        apiOrigin: `https://${ref}.supabase.co`,
        database: database(ref, host),
      },
    },
  };
}

test("only the training project is accepted", async () => {
  assert.equal(TRAINING_PROJECT_REF, "wsidbnuvkrvknesrqswp");
  assert.equal(TRAINING_SEASON, 2027);
  assert.equal((await assertTrainingTarget(classroomSetup(TRAINING_PROJECT_REF))).mode, "classroom");
  // Every setting agrees with the others, and it is still refused.
  await assert.rejects(assertTrainingTarget(classroomSetup("productionref")), { code: "TARGET_REJECTED" });
});
test("another project is refused before the classroom check runs", async () => {
  let called = false;
  await assert.rejects(
    assertTrainingTarget({ ...classroomSetup("productionref"), assertClassroom: async () => { called = true; } }),
    { code: "TARGET_REJECTED" },
  );
  assert.equal(called, false);
});
test("the training ref with another project's addresses is refused", async () => {
  const setup = classroomSetup("productionref");
  setup.env.VITALLY_CLASSROOM_PROJECT_REF = TRAINING_PROJECT_REF;
  setup.env.VITALLY_ADMIN_CONFIRMED_PROJECT_REF = TRAINING_PROJECT_REF;
  await assert.rejects(assertTrainingTarget(setup), { code: "TARGET_REJECTED" });
});

// Records each statement; an RPC returns its own name, or fails if listed.
function fakeClient(failing) {
  const log = [];
  return {
    log,
    async query(sql, values) {
      const name = sql.match(/public\.(\w+)/)?.[1];
      log.push(name ? `${name}(${values})` : values ? `claims ${JSON.parse(values[0]).sub}` : sql);
      if (name && name === failing) throw Object.assign(new Error("refused"), { code: "P0001" });
      return { rows: name ? [{ result: `${name} done` }] : [] };
    },
  };
}
const together = [
  () => ({ userId: "a", name: "first", args: { p_x: 1 } }),
  (previous) => ({ userId: "b", name: "second", args: { p_y: previous } }),
];

test("callRpcsTogether runs each call as its own user in one transaction", async () => {
  const client = fakeClient();
  assert.deepEqual(await callRpcsTogether(client, together), ["first done", "second done"]);
  assert.deepEqual(client.log, [
    "begin",
    "set local role authenticated", "claims a", "first(1)",
    "set local role authenticated", "claims b", "second(first done)",
    "commit",
  ]);
});
test("callRpcsTogether rolls back every call when one is refused", async () => {
  const client = fakeClient("second");
  await assert.rejects(callRpcsTogether(client, together), { code: "P0001" });
  assert.equal(client.log.at(-1), "rollback");
  assert.equal(client.log.includes("commit"), false);
});
