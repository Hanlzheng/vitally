import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { callRpcsTogether } from "../tools/admin/act-as.mjs";
import { errorLine } from "../tools/admin/training-cases.mjs";
import { ensurePracticeStaff } from "../tools/admin/training-staff.mjs";
import {
  TRAINING_PROJECT_REF,
  TRAINING_SEASON,
  assertTrainingTarget,
} from "../tools/admin/training-target.mjs";
import {
  checkScenario,
  csvFor,
  handOffDate,
  loadTrainingFiles,
  parseTrainingArgs,
  planCopies,
  stepId,
} from "../tools/admin/training-plan.mjs";
import { parseCsv } from "./support/parse-csv.mjs";
import { checkValue, findQuestion, missingToSubmit, visibleAnswers, withTaxYear } from "../src/intake-catalogue.mjs";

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
  // The manifest names the training project too, so only the addresses are left to refuse it.
  setup.manifest.classroom.projectRef = TRAINING_PROJECT_REF;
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

// The scenario files and the plan of copies.
const files = await loadTrainingFiles();
const plan = (options) => planCopies({ ...files, seed: "jan-3", copies: 20, start: "waiting", ...options });
const everything = [...plan({}), ...plan({ start: "review" })];

test("every copy of every scenario is a complete 2026 intake", () => {
  assert.deepEqual(files.scenarios.map((s) => s.id), ["1", "2", "3", "4", "5", "6"]);
  assert.equal(everything.length, 20 * 6 + 20 * 5);
  withTaxYear(2026, () => {
    for (const { key, answers } of everything) {
      assert.deepEqual(missingToSubmit(2, answers, answers), [], key);
      for (const [id, value] of Object.entries(answers)) {
        assert.ok(findQuestion(2, id), `${key}: ${id}`);
        assert.equal(checkValue(findQuestion(2, id), value), null, `${key}: ${id}`);
      }
      assert.ok(answers.work_states && answers.same_bank_account, key);
    }
  });
});
test("sets name the same amounts, and W-2 taxes add up", () => {
  for (const s of files.scenarios) {
    const sets = Object.values(s.sets);
    assert.ok(sets.length === 2 || sets.length === 3, s.id);
    for (const set of sets) {
      assert.deepEqual(Object.keys(set), Object.keys(sets[0]), s.id);
      for (const w2 of ["W-2", "W-2 (spouse)"]) {
        if (!set[`${w2} box 1`]) continue;
        assert.equal(set[`${w2} box 4`], (Number(set[`${w2} box 3`]) * 0.062).toFixed(2));
        assert.equal(set[`${w2} box 6`], (Number(set[`${w2} box 5`]) * 0.0145).toFixed(2));
        assert.equal(set[`${w2} box 15`], "PA");
        for (const box of ["3", "5", "16"]) assert.equal(set[`${w2} box ${box}`], set[`${w2} box 1`], `${s.id}: box ${box}`);
        assert.equal(set[`${w2} box 18`], s.id === "4" ? "0.00" : set[`${w2} box 1`], s.id);
        assert.ok(Math.abs(Number(set[`${w2} box 17`]) - Number(set[`${w2} box 1`]) * 0.0307) <= 0.0051, s.id);
        const local = { 4: 0, 6: 0.0374 }[s.id] ?? 0.037375;
        assert.ok(Math.abs(Number(set[`${w2} box 19`]) - Number(set[`${w2} box 1`]) * local) <= 0.0051, s.id);
      }
      // A scholarship below the tuition keeps scenario 5 simple.
      if (s.id === "5") assert.ok(Number(set["1098-T box 5"]) < Number(set["1098-T box 1"]));
    }
  }
});
test("scenario 1's code TT is the premium half of its overtime pay", () => {
  const premiums = Object.values(files.scenarios[0].sets).map((set) => set["W-2 box 12 TT (overtime premium)"]);
  assert.deepEqual(premiums, ["560.00", "750.00", "405.00"]);
});
test("nobody signs after January 1, 2027, the first day a copy can be made", () => {
  for (const { key, answers } of everything) {
    assert.equal(answers.vc_tp_date, "2027-01-01", key);
    assert.equal(answers.vc_sp_date, answers.marital_status === "married" ? "2027-01-01" : undefined, key);
  }
});
test("scenario 2's children are nobody else's qualifying child", () => {
  const { volunteerFields } = files.scenarios[1];
  assert.equal(volunteerFields.household1QualifyingChild, "no");
  assert.equal(volunteerFields.household2QualifyingChild, "no");
});
test("each job has employers of its own kind", () => {
  const kinds = files.scenarios.map((s) => s.employers.map((e) => `${e.for}:${e.list}`));
  assert.deepEqual(kinds, [
    ["client:restaurant"], ["client:warehouse", "spouse:homeCare"], [], ["client:nj"], ["client:shop"], ["client:shop"],
  ]);
  const names = Object.values(files.lists.employers).flat().map((e) => e.name);
  assert.equal(new Set(names).size, names.length);
});
test("nothing looks like an SSN, an employer ID or an email, and phones are fictional", () => {
  const text = JSON.stringify([files, everything]);
  assert.doesNotMatch(text, /\b\d{3}-\d{2}-\d{4}\b/);
  assert.doesNotMatch(text, /\b\d{2}-\d{7}\b/);
  assert.doesNotMatch(text, /@/);
  for (const { answers } of everything) assert.match(answers.tp_phone, /^21555501\d\d$/);
});
test("the same seed repeats, more copies only add, another seed differs", () => {
  assert.deepEqual(plan({ copies: 5 }), plan({ copies: 5 }));
  const few = plan({ copies: 3 });
  const more = new Map(plan({ copies: 5 }).map((c) => [c.key, c]));
  for (const copy of few) assert.deepEqual(more.get(copy.key), copy);
  const names = (copies) => copies.map((c) => c.client.name);
  assert.notDeepEqual(names(plan({ seed: "feb-1" })), names(plan({})));
});
test("no two copies of a seed share a client name, and none holds a digit", () => {
  const names = everything.map((c) => c.client.name);
  assert.equal(new Set(names).size, names.length);
  for (const name of names) assert.doesNotMatch(name, /\d/);
});
test("the notes name the packet", () => {
  const one = plan({ only: ["1"] })[0];
  assert.equal(one.answers.additional_notes, `Practice packet 1-${one.set}. Employer: ${one.employers[0].name}.`);
  const widow = plan({ only: ["3"] })[0];
  assert.equal(widow.answers.additional_notes, `Practice packet 3-${widow.set}.`);
});
test("scenario 6 leaves the 1099-G out and has no review start", () => {
  assert.ok(!plan({ only: ["6"] })[0].cards.includes("1099g_unemployment.household"));
  assert.throws(() => plan({ only: ["6"], start: "review" }), { code: "TRAINING_USAGE" });
});
test("scenario 1 has no tips", () => {
  const one = plan({ only: ["1"] })[0];
  assert.equal(one.answers.inc_tips, "no");
  assert.ok(!one.cards.includes("tip_records.household"));
});
test("the hand-off date is never before the season", () => {
  assert.equal(handOffDate("2026-12-31"), "2027-01-01");
  assert.equal(handOffDate("2027-01-01"), "2027-01-01");
  assert.equal(handOffDate("2027-01-03"), "2027-01-03");
});

test("the lists have the planned sizes and no name on two lists of one kind", () => {
  const { last, first, spouse, child, addresses, employers } = files.lists;
  for (const list of Object.values(last)) assert.equal(list.length, 16);
  for (const list of Object.values(first)) assert.equal(list.length, 15);
  assert.deepEqual([spouse, child, addresses].map((l) => l.length), [12, 12, 24]);
  assert.deepEqual(Object.keys(employers), ["restaurant", "warehouse", "homeCare", "shop", "nj"]);
  for (const list of Object.values(employers)) assert.equal(list.length, 6);
  const lasts = Object.values(last).flat();
  const firsts = [...Object.values(first).flat(), ...spouse, ...child];
  assert.equal(new Set(lasts).size, lasts.length);
  assert.equal(new Set(firsts).size, firsts.length);
});
test("sets rotate, so any run of copies is balanced", () => {
  const sets = plan({ only: ["1"], copies: 6 }).map((c) => c.set);
  assert.deepEqual([...sets.slice(0, 3)].sort(), ["A", "B", "C"]);
  assert.deepEqual(sets.slice(3), sets.slice(0, 3));
});
test("a family shares the client's last name, and its people and employers differ", () => {
  for (const copy of everything) {
    const { answers, client, spouse, household, employers } = copy;
    assert.equal(client.name, `${answers.tp_first_name} ${answers.tp_last_name}`, copy.key);
    assert.equal(answers.vc_tp_signature, client.name);
    assert.equal(spouse?.name, answers.sp_first_name && `${answers.sp_first_name} ${answers.tp_last_name}`);
    assert.equal(spouse?.name, answers.vc_sp_signature);
    assert.deepEqual(household.map((m) => m.name), (answers.hh ?? []).map((m) => `${m.first_name} ${answers.tp_last_name}`));
    const people = [client, spouse, ...household].filter(Boolean).map((p) => p.name);
    assert.equal(new Set(people).size, people.length, copy.key);
    assert.equal(new Set(employers.map((e) => e.name)).size, employers.length, copy.key);
    for (const member of answers.hh ?? []) assert.match(member.member_id, /^[0-9a-f]{32}$/);
  }
  const ids = everything.flatMap((c) => (c.answers.hh ?? []).map((m) => m.member_id));
  assert.equal(new Set(ids).size, ids.length);
  const couple = plan({ only: ["2"] })[0];
  assert.equal(
    couple.answers.additional_notes,
    `Practice packet 2-${couple.set}. Employers: ${couple.employers[0].name}; ${couple.employers[1].name}.`,
  );
});
test("a copy holds no answer to a question its client isn't asked", () => {
  withTaxYear(2026, () => {
    for (const { key, answers } of everything) assert.deepEqual(visibleAnswers(2, answers), answers, key);
  });
});
test("a step's id is a UUID fixed by the copy and the step", () => {
  const [one, two] = plan({ copies: 2, only: ["1"] });
  assert.match(stepId(one, "create"), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(stepId(one, "create"), stepId({ key: one.key }, "create"));
  assert.notEqual(stepId(one, "create"), stepId(one, "submit"));
  assert.notEqual(stepId(one, "create"), stepId(two, "create"));
});

test("a mistake in a scenario file is refused with the file's id and the key", () => {
  const broken = (change) => {
    const scenario = structuredClone(files.scenarios[0]);
    change(scenario);
    return () => checkScenario(scenario, files.lists);
  };
  const refusal = (message) => ({ code: "TRAINING_SCENARIO", message });
  assert.doesNotThrow(broken(() => {}));
  assert.throws(broken((s) => { s.answers.inc_tips = "maybe"; }), refusal(/^Scenario 1: inc_tips\b/));
  assert.throws(broken((s) => { s.answers.inc_lottery = "no"; }), refusal(/^Scenario 1: inc_lottery\b/));
  assert.throws(broken((s) => { s.answers.divorce_date = "2022-05-16"; }), refusal(/^Scenario 1: divorce_date\b/));
  assert.throws(broken((s) => { delete s.answers.inc_tips; }), refusal(/^Scenario 1: inc_tips\b/));
  assert.throws(broken((s) => { delete s.sets.B["W-2 box 4"]; }), refusal(/^Scenario 1: W-2 box 4\b/));
  assert.throws(broken((s) => { s.sets.C["W-2 box 7"] = "1.00"; }), refusal(/^Scenario 1: W-2 box 7\b/));
  assert.throws(broken((s) => { s.volunteerFields.incomeW2 = true; }), refusal(/^Scenario 1: volunteerFields\b.*incomeW2/));
  assert.throws(broken((s) => { s.notReceived = ["w2.nobody"]; }), refusal(/^Scenario 1: w2\.nobody\b/));
  assert.throws(broken((s) => { s.names.last = "welsh"; }), refusal(/^Scenario 1: names\b/));
  assert.throws(broken((s) => { s.employers[0].list = "de"; }), refusal(/^Scenario 1: employers\b/));
});

test("a folder without every scenario is refused, naming the missing ones", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "training-"));
  try {
    await cp(fileURLToPath(new URL("../tools/admin/training/", import.meta.url)), dir, { recursive: true });
    assert.deepEqual(await loadTrainingFiles(dir), files);
    await rm(path.join(dir, "scenario-4-works-in-new-jersey.json"));
    await assert.rejects(loadTrainingFiles(dir), { code: "TRAINING_SCENARIO", message: /\b4\b/ });
    await cp(path.join(dir, "scenario-5-college-student.json"), path.join(dir, "scenario-5-copy.json"));
    await assert.rejects(loadTrainingFiles(dir), { code: "TRAINING_SCENARIO", message: /\b4\b.*\b5\b/ });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

const fullCommand = {
  "--roster": "roster.json", "--site-coordinator": "coordinator", "--seed": "jan-3", "--copies": "5",
};
const argv = (changes = {}) =>
  Object.entries({ ...fullCommand, ...changes }).flatMap(([flag, value]) => (value === undefined ? [] : [flag, value]));
test("the command line is read, and is a dry run without --apply", () => {
  const expected = {
    rosterPath: "roster.json", siteCoordinator: "coordinator", seed: "jan-3", copies: 5,
    start: "waiting", only: undefined, apply: false,
  };
  assert.deepEqual(parseTrainingArgs(argv()), expected);
  assert.deepEqual(parseTrainingArgs([...argv(), "--apply"]), { ...expected, apply: true });
  assert.deepEqual(
    parseTrainingArgs(argv({ "--start": "review", "--scenario": "1,3", "--copies": "20" })),
    { ...expected, start: "review", only: ["1", "3"], copies: 20 },
  );
});
test("a command line with any mistake is refused", () => {
  const mistakes = [
    ...Object.keys(fullCommand).map((flag) => argv({ [flag]: undefined })),
    ...["0", "21", "2.5", "", "x"].map((copies) => argv({ "--copies": copies })),
    ...["7", "1,1", "", "1,", "1, 2"].map((scenario) => argv({ "--scenario": scenario })),
    argv({ "--start": "reviewing" }),
    ...["jan 3", "jan/3", "Jan-3", "", "a".repeat(41)].map((seed) => argv({ "--seed": seed })),
    [...argv(), "--seed", "jan-3"],
    [...argv(), "--apply", "--apply"],
    [...argv(), "--aply"],
    [...argv(), "--start"],
    // An option without its value must not swallow --apply.
    [...argv({ "--seed": undefined }), "--seed", "--apply"],
  ];
  for (const mistake of mistakes)
    assert.throws(() => parseTrainingArgs(mistake), { code: "TRAINING_USAGE" }, mistake.join(" "));
});

test("the CSV has a row per copy and every scenario's amounts", () => {
  const [one] = plan({ only: ["1"] });
  const [two] = plan({ only: ["2"] });
  const csv = csvFor([{ copy: one, clientNumber: "2027-0001" }, { copy: two, clientNumber: "2027-0002" }], files.scenarios);
  const [header, ...rows] = parseCsv(csv);
  const fixed = (
    "clientNumber,scenario,title,set,start,firstName,lastName,dateOfBirth,street,city,state,zip,phone," +
    "spouseName,spouseDateOfBirth,householdMembers,householdDatesOfBirth," +
    "employer1,employer1Address,employer2,employer2Address"
  ).split(",");
  const amounts = [...new Set(files.scenarios.flatMap((s) => Object.keys(Object.values(s.sets)[0])))];
  assert.deepEqual(header, [...fixed, ...amounts]);
  assert.equal(rows.length, 2);
  const [first, second] = rows.map((row) => Object.fromEntries(header.map((name, i) => [name, row[i]])));
  assert.equal(first.clientNumber, "2027-0001");
  assert.equal(`${first.firstName} ${first.lastName}`, one.client.name);
  assert.equal(first.street, one.answers.addr_street);
  assert.equal(first.employer1Address, one.employers[0].address);
  assert.equal(first.employer2, "");
  assert.equal(first["W-2 box 1"], one.amounts["W-2 box 1"]);
  assert.equal(first["1099-INT box 1"], "");
  assert.equal(second["1099-INT box 1"], two.amounts["1099-INT box 1"]);
  assert.equal(second.spouseName, two.spouse.name);
  assert.equal(second.spouseDateOfBirth, "1987-01-25");
  assert.equal(second.householdMembers, two.household.map((m) => m.name).join("; "));
  assert.equal(second.householdDatesOfBirth, "2014-06-11; 2018-02-27");
  assert.equal(second.employer2, two.employers[1].name);
});

// The command itself, with only the environment given: nothing from this shell.
function command(args, { env = {}, cwd }) {
  const script = fileURLToPath(new URL("../tools/admin/training-cases.mjs", import.meta.url));
  const { PATH, SystemRoot } = process.env;
  return spawnSync(process.execPath, [script, ...args], { cwd, env: { PATH, SystemRoot, ...env }, encoding: "utf8", timeout: 60_000 });
}
test("the command refuses a mistyped option before anything else", () => {
  const { status, stderr, stdout } = command([...argv(), "--aply"], { cwd: tmpdir() });
  assert.equal(status, 2);
  assert.match(stderr, /Usage: training-cases\.mjs/);
  assert.equal(stdout, "");
});
test("the command refuses scenario 6 at Pending review before reading the roster file", () => {
  const { status, stderr } = command(argv({ "--start": "review", "--scenario": "6" }), { cwd: tmpdir() });
  assert.equal(status, 2);
  assert.match(stderr, /Scenario 6 has no review start/);
});
test("an error is printed as its code and what to do next, never its own words", () => {
  const error = (code, cause) => Object.assign(new Error("postgresql://someone@example.org"), { code, cause });
  assert.equal(
    errorLine(error("CONNECTION_FAILED")),
    "CONNECTION_FAILED: Could not connect. Check NODE_EXTRA_CA_CERTS, the database password in .env.admin and your network, then run the same command again.",
  );
  // Lost after connecting.
  assert.equal(
    errorLine(error("ECONNRESET")),
    "ECONNRESET: The command failed. Run the same command again to finish it.",
  );
  assert.equal(errorLine(error("FORBIDDEN")), "FORBIDDEN: The command failed. Stop here and ask the developer.");
});
test("a practice account that can't be created says what to check", async () => {
  const rowsFor = (text) => (text.includes("as taken") ? [{ taken: false }] : text.includes("is_site_coordinator") ? [{ user_id: "u" }] : []);
  const client = { query: async (text) => ({ rows: rowsFor(text) }) };
  const createUser = async () => ({ data: {}, error: { code: "bad_jwt", message: "secret" } });
  await assert.rejects(
    ensurePracticeStaff(client, { admin: { auth: { admin: { createUser } } }, workspaceId: "w", siteCoordinator: "c" }),
    {
      code: "TRAINING_SETUP",
      message:
        "Practice Office's account could not be created (bad_jwt). This run added no cases. " +
        "Check VITALLY_ADMIN_AUTH_KEY in .env.admin, then run the same command again.",
    },
  );
});
test("the command refuses another project, and prints nothing private", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "training-"));
  try {
    const { env, manifest } = classroomSetup("productionref");
    await writeFile(path.join(dir, "targets.json"), JSON.stringify(manifest));
    const roster = { workspaceId: "11111111-1111-4111-8111-111111111111", staff: [{ email: "someone@example.org" }] };
    await writeFile(path.join(dir, "roster.json"), JSON.stringify(roster));
    await writeFile(path.join(dir, "broken.json"), '{ "staff": someone@example.org');
    const settings = { cwd: dir, env: { ...env, VITALLY_TARGET_MANIFEST: path.join(dir, "targets.json") } };

    const other = command([...argv(), "--apply"], settings);
    assert.equal(other.status, 1);
    assert.match(other.stderr, /TARGET_REJECTED/);
    const broken = command(argv({ "--roster": "broken.json" }), settings);
    assert.equal(broken.status, 2);
    assert.match(broken.stderr, /TRAINING_USAGE.*roster file/);
    await writeFile(path.join(dir, "no-workspace.json"), JSON.stringify({ staff: roster.staff }));
    const incomplete = command(argv({ "--roster": "no-workspace.json" }), settings);
    assert.equal(incomplete.status, 2);
    assert.match(incomplete.stderr, /TRAINING_USAGE.*workspaceId/);
    for (const { stdout, stderr } of [other, broken, incomplete]) assert.doesNotMatch(stdout + stderr, /@|secret|postgresql/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
