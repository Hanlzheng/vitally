# Practice cases for training: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An admin command that adds repeatable, fictional practice cases to the training site, each matched to a set of papers.

**Architecture:** A pure module turns the scenario files and a seed into a list of copies. A second module sets up two banned practice staff accounts. A third builds each copy step by step through the public RPCs, using derived action ids and stored receipts so that a re-run never repeats a step. The command line checks the target first and only reads unless `--apply` is given.

**Tech Stack:** Node ES modules, `pg`, `@supabase/supabase-js` (Auth admin API), `node:test`, Supabase Postgres.

**Spec:** in `openspec/changes/add-training-cases/`, read `design.md` (D1 to D8) and `specs/training-cases/spec.md`.

## Global Constraints

- **Never run anything against the hosted database or project**, and never read `.env.admin` or a real roster file. Only Hailey runs the command there.
- **No migration**, and no change under `src/` or `supabase/`. If one seems needed, stop and report BLOCKED.
- **Exact values:** project `wsidbnuvkrvknesrqswp`; season `2027`; tax year `2026`; required migration `079_client_folder_link.sql`; copies 1 to 20.
- **Practice staff:** `practice_office`, "Practice Office", `practice-office@vitally.invalid`, role `admin`, certificates `vsc`, `itqr`. `practice_preparer`, "Practice Preparer", `practice-preparer@vitally.invalid`, role `preparer`, certificates `vsc`, `itqr`, `basic`. Ban: `876000h`.
- **Fictional data only.** Phones `2155550100` to `2155550199`. No email address, SSN, employer ID or bank number in any data file or CSV.
- **No Docker and no local stack.** Database tests run only on a pushed branch: `gh workflow run database-quick.yml --ref add-training-cases -f files="tests/database-training-cases.mjs"`.
- **No hanging commands.** Put a timeout on every command, and wait for CI in steps under 10 minutes. On a failure, read `gh run view <id> --log-failed` before changing or rerunning anything. If something needs approval, report BLOCKED.
- Database tests assert only on rows of their own workspace.
- Work only in `D:/dev/vitally-training-cases`. Never merge.

## Review Focus

1. **The operator repeats a seed after correcting a scenario file.** They should get a clear refusal, never a CSV that disagrees with the cases. Task 4 tests it.
2. **A volunteer has already changed a practice case when the command runs again.** That case must stay as it is and the run must succeed. Task 4 tests it.
3. **The command runs on December 31 or January 1.** The hand-off date must be one the database accepts. Task 2 tests `handOffDate`.
4. **The CSV is open in Excel when the run finishes, so writing fails.** The cases exist, so the message must say so and say that the same command writes the file again. Task 4 tests it.
5. **A misspelled option or scenario number.** It must be refused before connecting, never ignored. Task 2 tests it.

## Files

| File | Responsibility |
| --- | --- |
| `tools/admin/act-as.mjs` | Run RPCs as a given user (moved from `seed-cases.mjs`) |
| `tools/admin/training-target.mjs` | The fixed project and season |
| `tools/admin/training-plan.mjs` | Pure: load and check files, choose copies, arguments, CSV rows |
| `tools/admin/training-staff.mjs` | The two practice accounts |
| `tools/admin/training-cases.mjs` | Preflight, building, CSV file, command line |
| `tools/admin/training/*.json` | `lists.json` and six scenarios |
| `tests/training-cases.test.mjs` | Unit tests |
| `tests/database-training-cases.mjs` | Database tests |

## Scenario facts

**Corrected by Hailey on January 1, 2027. They are training content, not tax advice. The cases are meant to be simpler than the Basic exam.**

All scenarios: `service` `drop_off`, an address in Philadelphia, PA, `work_states` `["pa"]` unless noted, direct deposit, payment from a bank account, `same_bank_account` `yes`, `vc_agree` `["yes"]`, `vc_review` `yes`, `vc_tp_date` `2027-01-01`. The signature is the client's full name. Every other yes/no question is `no`, every other "who" question is `["none"]`, and `us_citizen` names the client and any spouse, as in `makeSampleAnswers({ seed: 0, taxYear: 2026 })`. Write the answers out in full in each file, and do not import the sample.

| | 1 kitchen-worker | 2 married-two-children | 3 retired-widow | 4 works-in-new-jersey | 5 college-student | 6 missing-1099-g |
| --- | --- | --- | --- | --- | --- | --- |
| Starts | waiting, review | waiting, review | waiting, review | waiting, review | waiting, review | waiting |
| Labels | City Tax | none | none | City Tax, Multi-state | none | none |
| `language` | mandarin | cantonese | english | english | english | english |
| `form_version` | general | general | senior | general | general | general |
| `tp_dob` | 1988-04-17 | 1985-09-12 | 1952-08-30 | 1991-12-05 | 2005-10-21 | 1985-07-08 |
| `tp_job_title` | Kitchen worker | Warehouse worker | Retired | Office assistant | Student and cashier | Retail worker |
| Marital status | never_married | married | widowed, `spouse_death_year` 2019 | never_married | never_married | divorced, `divorce_date` 2022-05-16 |
| Spouse | none | born 1987-01-25, Home health aide, signs 2027-01-01 | none | none | none | none |
| Children | none | 2014-06-11, 2018-02-27 | none | none | none | 2016-11-03 |
| Other answers | `inc_tips` no | `inc_wages_job_count` 2, `inc_interest_div` yes, `married_last_day` yes, `lived_apart_last_6mo` no | `inc_wages` no (no job count), `inc_retirement`, `inc_social_security`, `inc_interest_div` yes, `work_states` `["none"]` | `multi_state` no, `work_states` `["nj"]` | `claimed_by_other` not_sure, `fulltime_student` `["me"]`, `evt_education` yes | `inc_unemployment` yes |
| Not received | none | none | none | none | none | `1099g_unemployment.household` |
| Employers | one, `restaurant` | client `warehouse`, spouse `homeCare` | none | one, `nj` | one, `shop` | one, `shop` |
| Answer key notes | W-2 box 12, code TT is the premium half of overtime pay, not all of it | none | The client signs on paper: the reviewer chooses In person at approval | The employer withheld Pennsylvania tax, no New Jersey tax and no Philadelphia tax, so check what the client owes Philadelphia. `multi_state` No is correct: the 2026 question asks only about living in two or more states | Ask whether a parent can claim them. Pending review copies still say Not sure, so the reviewer should catch it | The child lived with the parent all year. The client worked January through June, then was out of work. The 1099-G is missing: request it |

Every child lived with the client all year: `son_daughter`, `months_lived` 12, single, `us_citizen` and `resident_na` yes, `fulltime_student` yes, `disabled` and `ippin` no.

**Amounts.** W-2 boxes 3, 5, 16 and 18 equal box 1. Box 4 is 6.2% of it and box 6 is 1.45%. State tax is 3.07% for PA, in every scenario with a W-2.

- **Philadelphia wage tax (box 19).** The 2026 resident rate is 3.74% for pay through June 30 and 3.735% from July 1 (phila.gov). Scenarios 1, 2 and 5 are paid evenly over the year, so they use 3.7375%. Scenario 6 worked January through June, so it uses 3.74%. Scenario 4's employer withheld none.
- **Scenario 1's overtime (box 12, code TT)** is only the premium half of overtime pay. Each set is 2,080 regular hours plus overtime at time and a half:

| Set | Hourly rate | Overtime hours | Regular pay | Overtime pay | Premium half (TT) | Box 1 |
| --- | --- | --- | --- | --- | --- | --- |
| A | 14.00 | 80 | 29120.00 | 1680.00 | 560.00 | 30800.00 |
| B | 15.00 | 100 | 31200.00 | 2250.00 | 750.00 | 33450.00 |
| C | 13.50 | 60 | 28080.00 | 1215.00 | 405.00 | 29295.00 |

| Amount | 1-A | 1-B | 1-C | 4-A | 4-B | 5-A | 5-B | 6-A | 6-B |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| W-2 box 1 | 30800.00 | 33450.00 | 29295.00 | 42000.00 | 51000.00 | 9800.00 | 13600.00 | 21500.00 | 17800.00 |
| W-2 box 2 | 1450.00 | 1770.00 | 1270.00 | 2800.00 | 3900.00 | 0.00 | 120.00 | 540.00 | 260.00 |
| W-2 box 4 | 1909.60 | 2073.90 | 1816.29 | 2604.00 | 3162.00 | 607.60 | 843.20 | 1333.00 | 1103.60 |
| W-2 box 6 | 446.60 | 485.03 | 424.78 | 609.00 | 739.50 | 142.10 | 197.20 | 311.75 | 258.10 |
| W-2 box 12 TT (overtime premium) | 560.00 | 750.00 | 405.00 |  |  |  |  |  |  |
| W-2 box 15 | PA | PA | PA | PA | PA | PA | PA | PA | PA |
| W-2 box 17 | 945.56 | 1026.92 | 899.36 | 1289.40 | 1565.70 | 300.86 | 417.52 | 660.05 | 546.46 |
| W-2 box 19 | 1151.15 | 1250.19 | 1094.90 | 0.00 | 0.00 | 366.28 | 508.30 | 804.10 | 665.72 |
| 1098-T box 1 |  |  |  |  |  | 6400.00 | 8200.00 |  |  |
| 1098-T box 5 |  |  |  |  |  | 4000.00 | 5000.00 |  |  |
| 1099-G box 1 |  |  |  |  |  |  |  | 5200.00 | 7800.00 |
| 1099-G box 4 |  |  |  |  |  |  |  | 520.00 | 0.00 |

| Amount | 2-A | 2-B |
| --- | --- | --- |
| W-2 box 1, 2, 4, 6, 17, 19 (client) | 38400.00, 900.00, 2380.80, 556.80, 1178.88, 1435.20 | 45000.00, 1400.00, 2790.00, 652.50, 1381.50, 1681.88 |
| W-2 (spouse) box 1, 2, 4, 6, 17, 19 | 24960.00, 300.00, 1547.52, 361.92, 766.27, 932.88 | 30000.00, 600.00, 1860.00, 435.00, 921.00, 1121.25 |
| 1099-INT box 1 | 186.00 | 412.00 |

| Amount | 3-A | 3-B |
| --- | --- | --- |
| SSA-1099 box 3, 4, 5 | 18600.00, 0.00, 18600.00 | 22800.00, 0.00, 22800.00 |
| 1099-R box 1, 2a, 4, 7 | 9600.00, 9600.00, 960.00, 7 | 14400.00, 14400.00, 1440.00, 7 |
| 1099-INT box 1 | 240.00 | 815.00 |

An amount's key is its label, one key per box, for example `W-2 box 4` and `W-2 (spouse) box 4`. Write boxes 3, 5, 16 and 18 out as well, and `W-2 box 15` in every scenario with a W-2. In scenario 4, boxes 18 and 19 are `0.00`.

**The volunteer section** (`volunteerFields`, Pending review copies only). All have `deductionStandard: true`.
- 1: `incomeW2s`, `incomeW2sCount: 1`, `incomeQualifiedOvertime`, `incomeQualifiedOvertimeCount: 1`
- 2: `incomeW2s`, `incomeW2sCount: 2`, `income1099Int`, `income1099IntCount: 1`; for `household1` and `household2`: `QualifyingChild` no (the form asks about "any **other** person"), `OwnSupport` no, `LowIncome` yes, `SupportProvided` yes, `CostOfHome` yes
- 3: `incomeSsaRrb`, `incomeSsaRrbCount: 1`, `income1099R`, `income1099RCount: 1`, `income1099Int`, `income1099IntCount: 1`
- 4: `incomeW2s`, `incomeW2sCount: 1`
- 5: `incomeW2s`, `incomeW2sCount: 1`, `info1098T`

---

### Task 1: Shared helpers and the target check

**Files:**
- Create: `tools/admin/act-as.mjs`, `tools/admin/training-target.mjs`, `tests/training-cases.test.mjs`
- Modify: `tools/admin/seed-cases.mjs` (lines 1 to 40)

**Interfaces:**
- Produces, in `act-as.mjs`:
  - `actAs(client, userId, fn)` and `callRpc(client, userId, name, args)`, moved unchanged
  - `callRpcsTogether(client, calls): Promise<result[]>`. `calls` is a list of `(previousResult) => ({ userId, name, args })`, run in one transaction. The JWT claims are set again before each call. Any refusal rolls all of them back.
- Produces, in `training-target.mjs`: `TRAINING_PROJECT_REF`, `TRAINING_SEASON`, `assertTrainingTarget({ env, manifest, assertClassroom = assertClassroomTarget })`.

- [ ] **Step 1: Write the failing target tests** in `tests/training-cases.test.mjs`. Build a complete, consistent classroom env and manifest for a given ref with a helper `classroomSetup(ref)`, modelled on `tests/targets.test.mjs`.

```js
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
```

- [ ] **Step 2:** Run `node --test tests/training-cases.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3:** Write `training-target.mjs`. Use `requireTarget` from `target-common.mjs` for the ref check, then return `assertClassroom({ env, manifest })`.
- [ ] **Step 4:** Move the two helpers to `act-as.mjs`, add `callRpcsTogether`, and in `seed-cases.mjs` import them and re-export them under the same names.
- [ ] **Step 5:** Run `node --test tests/training-cases.test.mjs tests/seed.test.mjs tests/targets.test.mjs`. Expected: PASS.
- [ ] **Step 6:** Commit: `Training cases: the fixed training target and shared RPC helpers`.

### Task 2: Scenario files and the plan of copies

**Files:**
- Create: `tools/admin/training/lists.json`, `scenario-1-kitchen-worker.json`, `scenario-2-married-two-children.json`, `scenario-3-retired-widow.json`, `scenario-4-works-in-new-jersey.json`, `scenario-5-college-student.json`, `scenario-6-missing-1099-g.json`, and `tools/admin/training-plan.mjs`
- Test: `tests/training-cases.test.mjs`

**Interfaces:**
- Scenario file keys: `id`, `title`, `taxYear`, `starts`, `labels`, `names` (`{ last, first }`, keys into `lists.json`), `answers`, `spouse` (boolean), `household` (answers per child, without id or name), `employers` (`[{ for: "client" | "spouse", list: "restaurant" | "warehouse" | "homeCare" | "shop" | "nj" }]`), `sets`, `volunteerFields`, `notReceived`, `answerKeyNotes`.
- `lists.json` keys: `last` (`mandarin`, `cantonese`, `english`; 16 each), `first` (`mandarin`, `cantonese`, `english`, `englishWomen`; 15 each, `english` and `englishWomen` disjoint), `spouse` and `child` (12 each), `addresses` (24 of `{ street, city, state, zip }`, with invented street names), `employers` (`restaurant`, `warehouse`, `homeCare`, `shop` and `nj`, 6 each of `{ name, address }`, each name clearly invented, for example "Example Noodle House"). Scenario 3 uses `englishWomen`.
- Produces, in `training-plan.mjs`:
  - `loadTrainingFiles(dir?): Promise<{ lists, scenarios }>`
  - `checkScenario(scenario, lists): void`, throwing `TRAINING_SCENARIO` with the file's id and the question or key
  - `planCopies({ lists, scenarios, seed, copies, start, only? }): Copy[]`
  - `Copy = { key, scenario, start, number, set, answers, client, spouse, household, employers, amounts, labels, cards, volunteerFields }`. `key` is `<seed>/<scenario>/<start>/<number>`. `cards` lists the slot ids to mark.
  - `stepId(copy, step): string`, a UUID from SHA-256 of the key and the step name
  - `handOffDate(today): string`, the later of `today` and `2027-01-01`
  - `parseTrainingArgs(argv): { rosterPath, siteCoordinator, seed, copies, start, only, apply }`, throwing `TRAINING_USAGE`
  - `csvFor(rows: { copy, clientNumber }[], scenarios): string`

Rules the tests pin:
- Names are dealt from a seeded shuffle of every first and last pair in the scenario's two lists. Each of the 12 scenario-and-start slots takes every 12th pair, starting at its own position.
- The set is `(seeded offset + number - 1) % number of sets`.
- `cards` is every card from `cardsFor` whose group isn't `optional`, minus `notReceived`. Call `cardsFor`, `missingToSubmit` and `checkValue` inside `withTaxYear(2026, …)`.
- Additional notes: `Practice packet 1-B. Employer: X.`; with two employers, `Employers: X; Y.`; with none, `Practice packet 3-A.`
- Member ids are 32 hex characters from SHA-256 of the key and the child's position.
- `--start` is `waiting` (default) or `review`. Without `--scenario`, every scenario that has the chosen start is used. `--scenario` takes a comma-separated list. `--seed` matches `/^[a-z0-9-]{1,40}$/`.

- [ ] **Step 1: Write the failing tests.**

```js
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
        const local = { 4: 0, 6: 0.0374 }[s.id] ?? 0.037375;
        assert.ok(Math.abs(Number(set[`${w2} box 19`]) - Number(set[`${w2} box 1`]) * local) <= 0.0051, s.id);
      }
      // A scholarship below the tuition keeps scenario 5 simple.
      if (s.id === "5") assert.ok(Number(set["1098-T box 5"]) < Number(set["1098-T box 1"]));
    }
  }
});
test("nothing looks like an SSN or an email, and phones are fictional", () => {
  const text = JSON.stringify([files, everything]);
  assert.doesNotMatch(text, /\b\d{3}-\d{2}-\d{4}\b/);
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
```

Also write:
- `checkScenario` refuses a scenario with one answer the catalogue refuses, one unknown question, one missing required answer, and sets with different keys. The message names the scenario and the key.
- `parseTrainingArgs` reads a full command with `apply: false`, and `true` with `--apply`. It refuses a missing `--seed`, `--roster`, `--site-coordinator` or `--copies`; copies `0`, `21` and `2.5`; scenario `7` and `1,1`; start `reviewing`; a seed with a space or `/`; a repeated option; and an unknown option `--aply`.
- `csvFor` for one copy of scenario 1 and one of scenario 2: the header starts `clientNumber,scenario,title,set,start,firstName,lastName,dateOfBirth,street,city,state,zip,phone,spouseName,spouseDateOfBirth,householdMembers,householdDatesOfBirth,employer1,employer1Address,employer2,employer2Address`, then every amount of every scenario in file order. Scenario 1's `1099-INT box 1` cell is empty, and scenario 2's household cell holds both children's names separated by `; `.

- [ ] **Step 2:** Run `node --test tests/training-cases.test.mjs`. Expected: FAIL, no `training-plan.mjs`.
- [ ] **Step 3:** Write the JSON files from "Scenario facts".
- [ ] **Step 4:** Write `training-plan.mjs`. Seed the shuffle from SHA-256 of the seed and the list's name. Use `toCsv` from `src/csv.mjs`.
- [ ] **Step 5:** Run `npm test`. Expected: PASS.
- [ ] **Step 6:** Commit: `Training cases: six scenarios and the seeded plan`.

### Task 3: The practice staff

**Files:**
- Create: `tools/admin/training-staff.mjs`, `tests/database-training-cases.mjs`

**Interfaces:**
- Consumes: `callRpc` (Task 1); `serializable` from `database.mjs`.
- Produces, in `training-staff.mjs`:
  - `PRACTICE_STAFF: { office, preparer }`, each `{ personKey, name, email, roles, certificates }`, with the Global Constraints values
  - `readPracticeStaff(client, { workspaceId, siteCoordinator, staff }): Promise<{ coordinatorUserId, office: { userId, ready } | null, preparer: … | null }>`. It only reads. It throws `TRAINING_SETUP` when the key isn't an active site coordinator, or a practice account is deactivated.
  - `ensurePracticeStaff(client, { admin, workspaceId, siteCoordinator, staff = PRACTICE_STAFF }): Promise<{ office: { userId }, preparer: { userId } }>`. `admin` is a Supabase client with the secret key.

Order for each person:
1. Find the auth user by email in `auth.users`.
2. Create it if missing, with `{ email, email_confirm: true, ban_duration: "876000h" }`. If it exists and isn't banned, ban it with `updateUserById`.
3. Read `banned_until` again. Throw `TRAINING_SETUP` if it is less than 50 years ahead.
4. Call `vitally_private.add_staff_member` only if the person doesn't exist.
5. Call `vitally_save_volunteer` as the site coordinator only if the season's roles or confirmed certificates are missing, or the entry is marked new. Send every key it needs; keep what is stored, as `clearRoleAccounts` does.

- [ ] **Step 1: Write the failing tests.** A helper `trainingFixture()` creates the database fixture. If its season isn't 2027, it moves it with `relabelSeason(client, { workspaceId, from, to: 2027, apply: true })`. It makes staff values with random `@vitally.invalid` addresses, because CI runs files in parallel on one stack. Its cleanup closes the fixture, then deletes those two auth users by id.

```js
await t.test("both people are set up, cleared and banned", async () => {
  const made = await ensurePracticeStaff(client, options);
  for (const [who, roles] of [["office", ["admin"]], ["preparer", ["preparer"]]]) {
    const row = await practiceRow(staff[who].personKey); // name, roles, cleared, account status, banned_until
    assert.equal(row.name, staff[who].name);
    assert.deepEqual(row.roles, roles);
    assert.equal(row.cleared, true);
    assert.ok(new Date(row.banned_until) > new Date("2070-01-01"));
    assert.equal(row.user_id, made[who].userId);
  }
});
await t.test("a correct code gives no session", async () => {
  // The control: the same steps sign in an account that isn't banned.
  assert.ok((await signInWithGeneratedCode(control.email)).session);
  for (const { email } of [staff.office, staff.preparer]) {
    const answer = await signInWithGeneratedCode(email);
    assert.equal(answer.session, null);
    assert.ok(answer.error);
  }
});
```

`signInWithGeneratedCode(email)` calls `admin.auth.admin.generateLink({ type: "magiclink", email })`, then `verifyOtp({ email, token: email_otp, type: "email" })` on a fresh publishable-key client. If `generateLink` itself refuses a banned user, unban that user, generate the code, ban again with `updateUserById`, then verify, so that the test proves a correct code is refused.

Also write:
- A second run leaves `people`, `volunteer_profiles`, `roster_entries`, `certificates`, `accounts` and the two `auth.users.banned_until` values of this workspace exactly as they were.
- An existing practice account that isn't banned is banned again by the next run.
- `siteCoordinator: "preparer"` is refused with `TRAINING_SETUP`, and no practice person or auth user exists afterwards.
- A deactivated Practice Office is refused with `TRAINING_SETUP`, and stays deactivated.

- [ ] **Step 2:** Commit, push, and run `database-quick.yml`. Expected: FAIL, no `training-staff.mjs`.
- [ ] **Step 3:** Write `training-staff.mjs`.
- [ ] **Step 4:** Commit, push, and run `database-quick.yml`. Expected: PASS.

### Task 4: Building the cases and the command

**Files:**
- Create: `tools/admin/training-cases.mjs`
- Test: `tests/database-training-cases.mjs`

**Interfaces:**
- Consumes: everything produced above; `workspaceFromRoster` from `relabel-season.mjs`; `screeningChecks` from `seed-values.mjs`; `nyToday` from `src/volunteer-schedule.mjs`.
- Produces: `runTraining({ client, admin, workspaceId, files, options, staff, runDir = ".vitally-runs", today, log }): Promise<{ created, finished, unchanged, csvPath }>`. `options` is `parseTrainingArgs`' answer. The three counts are of copies. `csvPath` is `null` on a dry run. Error codes: `TRAINING_REFUSED` (preflight and changed answers), `TRAINING_SETUP`, `TRAINING_STEP_FAILED`, `TRAINING_CSV`.

Steps of a copy, in order. Each is one transaction and has its own `stepId`:

| Step | Acts as | Call |
| --- | --- | --- |
| `create` | office | `vitally_create_case`, mode `assisted`, answers `{}` |
| `answers` | office | `SAVE_ANSWERS` |
| `submit` | office | `SUBMIT` |
| `label:<name>` | office | `vitally_set_case_label` |
| `received:<slot>` | office | `SET_DOCUMENT_CARD` `received` |
| `screened` (waiting, last) | office | `VERIFY_INTAKE` |
| `screened` and `claimed` (review, together) | office, then preparer | `VERIFY_INTAKE`, then `CLAIM_PREPARATION` with the revision the first returned |
| `verified:<slot>` (review) | preparer | `SET_DOCUMENT_CARD` `verified` |
| `section` (review) | preparer | `SAVE_PREPARER_FIELDS`, `basedOnVersion` 0 |
| `handed-off` (review, last) | preparer | `SUBMIT_REVIEW`; `confirmedBy` client, `confirmedMethod` phone, both ticks true, `readyForReviewOn` `handOffDate(today)` |

- A step is skipped when a receipt with its action id exists for that actor in the workspace. Read all receipts for a copy in one query. The case id comes from the `create` receipt. The expected revision is read from `cases` before each step.
- Preflight runs before `ensurePracticeStaff`, in this order: season, pause, migration 079, labels, `readPracticeStaff`, changed answers. For changed answers, compare every planned answer except `tp_phone`, `best_contact_time` and `best_contact_note` with `cases.answers`, for existing copies past the `answers` step.
- Without `--apply`, all reads happen in `begin read only`, and nothing else runs.
- CSV rows come from planning all 20 copies of every scenario and start, and keeping those whose last step has a receipt. Write the file in a `finally`, so a stopped run still writes it. A write failure after a good run throws `TRAINING_CSV`: `The cases were added, but the CSV could not be written. Close it if it is open, then run the same command again.` It must not hide an earlier step's error.

- [ ] **Step 1: Write the failing database tests**, using two copies per scenario unless noted.

```js
await t.test("a dry run writes nothing", async () => {
  const before = await everythingIn(f); // cases, people, receipts of this workspace
  const result = await run({ apply: false });
  assert.equal(result.csvPath, null);
  assert.deepEqual(await everythingIn(f), before);
  assert.equal(await practiceUsers(), 0);
});
await t.test("waiting copies can be claimed by a preparer", async () => {
  const result = await run({ copies: 2 });
  assert.equal(result.created, 12);
  const waiting = await rpc(f.preparer, "vitally_waiting_cases");
  assert.equal(waiting.filter((c) => c.queue === "preparation").length, 12);
  await f.act(f.preparer, await caseOf("1", 1), "CLAIM_PREPARATION");
});
await t.test("Pending review copies can be claimed by a reviewer", async () => {
  const result = await run({ copies: 2, start: "review" });
  assert.equal(result.created, 10);
  const review = (await rpc(f.reviewer, "vitally_waiting_cases")).filter((c) => c.queue === "review");
  assert.equal(review.length, 10);
  for (const c of review) assert.equal(c.preparerName, "Practice Preparer");
  await f.act(f.reviewer, review[0].caseId, "CLAIM_REVIEW");
});
```

Also write, each as its own subtest:
- **Contents:** every case has no owner, origin `assisted`, the right labels, no row in `document_requests` or `case_client_folders`, and its cards at `received` (waiting) or `verified` (review). Scenario 6 has no row for the 1099-G, and after claiming, `REQUEST_DOCUMENT` succeeds.
- **History:** apart from `VERIFY_INTAKE` and `CLAIM_PREPARATION` on a review copy, the order of `case_events` by time matches the step table.
- **Same command twice:** `created` is 0, and the cases' revisions and the receipt count are unchanged, including the case a volunteer claimed.
- **More copies:** from 2 to 3 adds one case per scenario and leaves the others unchanged.
- **Stop and resume:** make the client throw at a chosen step, once at `received:` and once at `verified:`. The run rejects with `TRAINING_STEP_FAILED`, naming the copy's key and the step, and the CSV lists only finished copies. At the first stop, the unfinished copy is not in `vitally_waiting_cases`. Running again finishes it, with one case per key.
- **Changed answers:** edit one answer in a copy of `files`, and the same seed is refused with `TRAINING_REFUSED` and a message containing `new seed`; nothing is written. Editing only an amount succeeds and changes the CSV.
- **Refusals that write nothing:** season 2026 (move it with `relabelSeason`, then back), a paused workspace, and City Tax renamed.
- **CSV:** client numbers, names and addresses match the cases. After a run with `only: ["1"]`, it still lists every scenario. With `runDir` pointing at a path that can't be created, the run rejects with `TRAINING_CSV` and the cases exist.
- **No email:** no practice account or case creates a row in `accounts` with status `invited`.

- [ ] **Step 2:** Commit, push, run `database-quick.yml`. Expected: FAIL, no `runTraining`.
- [ ] **Step 3:** Write `runTraining`.
- [ ] **Step 4:** Write the command line in the same file. Order: `parseTrainingArgs`, load and check the files, read the roster file's `workspaceId`, `assertTrainingTarget`, then `openDatabase({ kind: "classroom", env })` and the admin client. Print the plan, one line per copy, then the counts, and for `--apply` the CSV's absolute path. Errors print their code and message, never an address from the roster or a secret.
- [ ] **Step 5:** Add a unit test that runs the file with `--aply` and no environment. It exits 2 with the usage line. A second runs a valid command with an environment for `productionref` and gets `TARGET_REJECTED` with exit code 1.
- [ ] **Step 6:** Run `npm test`, commit, push, run `database-quick.yml`. Expected: PASS.

### Task 5: Documents and final checks

**Files:**
- Modify: `docs/setup.md` (new `### Practice cases for training` after `### Rosters`), `docs/developer/backend.md` (the "Privileged tooling" table)

- [ ] **Step 1: Write the setup section.** Commands, for Hailey to run, with `NODE_EXTRA_CA_CERTS` and `"$VITALLY_NODE"` as in the migration step:

```sh
NODE_EXTRA_CA_CERTS="$HOME/.vitally/supabase-ca.crt" \
  "$VITALLY_NODE" --env-file=.env.admin tools/admin/training-cases.mjs \
  --roster .vitally-roster.classroom.json --site-coordinator <person key> \
  --seed jan-3 --copies 5
```

Then the same with `--apply`, with `--start review`, and with `--scenario 1,3`. Say what a seed does, how to add more, how to finish a stopped run, where the CSV is, and that it stays on that computer. Say that the CSV has no Social Security, employer ID, routing or account numbers, and that the person making the papers decides what they show.

- [ ] **Step 2: Write "For the person running training"**, in these words:
  - When a reviewer asks for corrections on a Pending review case, it goes back to Practice Preparer, who can't sign in. An Admin reassigns it to a real preparer.
  - Practice Office and Practice Preparer count in the audience of every update to all volunteers, or to their role. They never read or confirm it.
  - Don't assign cases to Practice Preparer.
- [ ] **Step 3: Write "Next year"**:
  - Start next season is refused while any case is open, so close the leftover practice cases first, including unclaimed ones.
  - It deactivates both practice accounts, and the command then refuses to run.
  - The scenario files are for tax year 2026 only. The files, the season in `training-target.mjs` and the earliest hand-off date must all move to the new season together.
- [ ] **Step 4:** Add the five modules to the `backend.md` table.
- [ ] **Step 5:** Run `npm test` and `npx openspec validate --all`. Check that `git diff --stat origin/main` shows nothing under `src/` or `supabase/`.
- [ ] **Step 6:** Commit, push, and run the full CI with `gh workflow run ci.yml --ref add-training-cases`. `checks` and `database` cover the change. The story also runs, because it uses `seed-cases.mjs`.
