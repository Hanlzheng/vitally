// Adds fictional practice cases to the training site, ready for volunteers to
// claim (OpenSpec change add-training-cases).
//
//   node --env-file=.env.admin tools/admin/training-cases.mjs \
//     --roster .vitally-roster.classroom.json --site-coordinator <person key> \
//     --seed jan-3 --copies 5                                      (dry run)
//   ... the same with --apply                                      (writes)
//
// Every write is a public RPC, one transaction per step. A step's action id
// comes from its copy, so its stored receipt says whether it was done: the same
// command finishes a run that stopped, and never repeats or deletes anything.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { nyToday } from "../../src/volunteer-schedule.mjs";
import { callRpcsTogether } from "./act-as.mjs";
import { databaseError, openDatabase } from "./database.mjs";
import { workspaceFromRoster } from "./relabel-season.mjs";
import { screeningChecks } from "./seed-values.mjs";
import {
  MAX_COPIES,
  STARTS,
  csvFor,
  handOffDate,
  loadTrainingFiles,
  parseTrainingArgs,
  planCopies,
  stepId,
} from "./training-plan.mjs";
import { PRACTICE_STAFF, ensurePracticeStaff, readPracticeStaff } from "./training-staff.mjs";
import { TRAINING_SEASON, assertTrainingTarget } from "./training-target.mjs";

const REQUIRED_MIGRATION = "079_client_folder_link.sql";
// Kept with the case's contact details, not in its answers.
const CONTACT_ANSWERS = ["tp_phone", "sp_phone", "best_contact_time", "best_contact_note"];

const failure = (code, message) => Object.assign(new Error(message), { code });
const refused = (message) => failure("TRAINING_REFUSED", message);

// What the operator does about an error that isn't explained in its own words.
// A dropped connection reaches us as a socket error, as Postgres ending the
// session, or as pg's own errors, which have no code.
const RETRY_CODES = /^(CONFLICT|PAUSED|ECONN\w+|EPIPE|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|08\w{3}|57P0[1-3]|40001|40P01)$/;
const PG_DISCONNECTED = /^(Connection terminated|Client (has encountered a connection error|was closed))/;
function nextStep(error) {
  for (let e = error; e; e = e.cause)
    if (RETRY_CODES.test(e.code ?? "") || (!e.code && PG_DISCONNECTED.test(e.message ?? "")))
      return "Run the same command again to finish it.";
  return "Stop here and ask the developer.";
}

// ---------------------------------------------------------------------------
// The steps of a copy
// ---------------------------------------------------------------------------

const call = (step, who, rpc, args) => ({ step, who, rpc, args });
const action = (step, who, type, payload = {}) =>
  call(step, who, "vitally_apply_action", ({ caseId, revision }) => ({
    p_case_id: caseId,
    p_expected_revision: revision,
    p_type: type,
    p_payload: JSON.stringify(payload),
  }));

// In order. Each entry is one transaction, so the history keeps the order. It
// runs only while the case is at `stage`, and is Practice Preparer's if `held`:
// otherwise a person has worked on the case.
function stepsOf(copy, { labelIds, today }) {
  const cards = (status, who, expected) =>
    copy.cards.map((slotId) => ({
      ...expected,
      calls: [action(`${status}:${slotId}`, who, "SET_DOCUMENT_CARD", { slotId, status })],
    }));
  const draft = { stage: "draft" };
  const screening = { stage: "screening" };
  const preparing = { stage: "preparing", held: true };
  const screened = action("screened", "office", "VERIFY_INTAKE", { checks: screeningChecks(copy.answers.service) });
  const steps = [
    { calls: [call("create", "office", "vitally_create_case", () => ({ p_mode: "assisted", p_answers: "{}" }))] },
    { ...draft, calls: [action("answers", "office", "SAVE_ANSWERS", { answers: copy.answers })] },
    { ...draft, calls: [action("submit", "office", "SUBMIT", { confirmed: true })] },
    ...copy.labels.map((name) => ({
      ...screening,
      calls: [
        call(`label:${name}`, "office", "vitally_set_case_label", ({ caseId }) => ({
          p_case_id: caseId,
          p_label_id: labelIds.get(name.toLowerCase()),
          p_on: true,
        })),
      ],
    })),
    ...cards("received", "office", screening),
  ];
  if (copy.start === "waiting") return [...steps, { ...screening, calls: [screened] }];
  const questionnaire = {
    confirmedBy: "client",
    confirmedMethod: "phone",
    shadedPartsCompleted: true,
    stateForgivenessSet: true,
    readyForReviewOn: handOffDate(today),
  };
  return [
    ...steps,
    // Together, so that no volunteer can claim the copy in between.
    { ...screening, calls: [screened, action("claimed", "preparer", "CLAIM_PREPARATION")] },
    ...cards("verified", "preparer", preparing),
    {
      ...preparing,
      calls: [action("section", "preparer", "SAVE_PREPARER_FIELDS", { basedOnVersion: 0, fields: copy.volunteerFields })],
    },
    { ...preparing, calls: [action("handed-off", "preparer", "SUBMIT_REVIEW", { questionnaire })] },
  ];
}

const isDone = ({ steps, done }, { calls } = steps.at(-1)) => done.has(calls[0].step);

const CASE_COLUMNS = `c.id, c.revision, c.client_number, c.stage,
  (select p.user_id from public.people p where p.workspace_id = c.workspace_id and p.id = c.preparer_id) as preparer_user_id`;

const isAsExpected = ({ stage, held }, row, people) =>
  row?.stage === stage && (!held || row.preparer_user_id === people.preparer?.userId);

// ---------------------------------------------------------------------------
// Preflight: reads only
// ---------------------------------------------------------------------------

async function checkWorkspace(client, workspaceId, chosen) {
  const { rows } = await client.query(
    `select current_season, to_jsonb(w) ->> 'paused_at' is not null as paused,
            exists(select 1 from vitally_private.schema_migrations where name = $2) as migrated
       from public.workspaces w where id = $1`,
    [workspaceId, REQUIRED_MIGRATION],
  );
  const workspace = rows[0];
  if (!workspace) throw refused("There is no workspace with the roster file's id on this target.");
  if (Number(workspace.current_season) !== TRAINING_SEASON)
    throw refused(`The workspace is in season ${workspace.current_season}. Practice cases need season ${TRAINING_SEASON}.`);
  if (workspace.paused) throw refused("ViTally is paused. Resume it first.");
  if (!workspace.migrated) throw refused(`Migration ${REQUIRED_MIGRATION} is not applied on this target.`);

  const { rows: labels } = await client.query(
    "select id, lower(name) as name from public.case_labels where workspace_id = $1",
    [workspaceId],
  );
  const labelIds = new Map(labels.map(({ id, name }) => [name, id]));
  for (const name of new Set(chosen.flatMap((copy) => copy.labels)))
    if (!labelIds.has(name.toLowerCase())) throw refused(`The workspace has no label named ${name}.`);
  return labelIds;
}

// What earlier runs did, for every copy the seed can have: the CSV lists them
// all, whatever this run asks for.
async function readEarlierRuns(client, { workspaceId, people, copies, labelIds, today }) {
  const states = copies.map((copy) => ({
    copy,
    steps: stepsOf(copy, { labelIds, today }),
    done: new Set(),
    caseId: null,
    clientNumber: null,
    setAside: false,
    closed: false,
  }));
  const { rows: receipts } = await client.query(
    `select actor_user_id, action_id, target_id from public.action_receipts
      where workspace_id = $1 and receipt is not null
        and actor_user_id = any($2::uuid[]) and action_id = any($3::uuid[])`,
    [
      workspaceId,
      [people.office, people.preparer].flatMap((person) => (person ? [person.userId] : [])),
      states.flatMap(({ copy, steps }) => steps.flatMap(({ calls }) => calls).map(({ step }) => stepId(copy, step))),
    ],
  );
  const found = new Map(receipts.map((row) => [`${row.actor_user_id}/${row.action_id}`, row.target_id]));
  for (const state of states)
    for (const { step, who } of state.steps.flatMap(({ calls }) => calls)) {
      const key = `${people[who]?.userId}/${stepId(state.copy, step)}`;
      if (!found.has(key)) continue;
      state.done.add(step);
      if (step === "create") state.caseId = found.get(key);
    }

  const existing = states.filter(({ caseId }) => caseId);
  const { rows: cases } = await client.query(
    `select ${CASE_COLUMNS}, c.answers from public.cases c where c.workspace_id = $1 and c.id = any($2::uuid[])`,
    [workspaceId, existing.map(({ caseId }) => caseId)],
  );
  const byId = new Map(cases.map((row) => [row.id, row]));
  for (const state of existing) {
    const stored = byId.get(state.caseId);
    state.clientNumber = stored?.client_number ?? null;
    state.closed = stored?.stage === "closed";
    if (stored && !isDone(state)) {
      const next = state.steps.find((step) => !isDone(state, step));
      state.setAside = !isAsExpected(next, stored, people);
      if (state.setAside) continue;
    }
    const planned = Object.fromEntries(
      Object.entries(state.copy.answers).filter(([id]) => !CONTACT_ANSWERS.includes(id)),
    );
    if (!stored || (state.done.has("answers") && !isDeepStrictEqual(stored.answers, planned)))
      throw refused(`The case for ${state.copy.key} no longer matches the scenario files. Run the command with a new seed.`);
  }
  return states;
}

async function preflight(client, { workspaceId, options, staff, chosen, copies, today }) {
  try {
    await client.query("begin read only");
    const labelIds = await checkWorkspace(client, workspaceId, chosen);
    const people = await readPracticeStaff(client, { workspaceId, siteCoordinator: options.siteCoordinator, staff });
    const states = await readEarlierRuns(client, { workspaceId, people, copies, labelIds, today });
    return { people, states };
  } catch (error) {
    throw error.code?.startsWith("TRAINING_") ? error : databaseError(error);
  } finally {
    await client.query("rollback").catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Building
// ---------------------------------------------------------------------------

// Takes one step, or sets the copy aside when a person has worked on its case.
async function takeStep(client, people, state, step) {
  const { copy } = state;
  const { calls } = step;
  // The case as the step expects it, or null.
  const readCase = async () => {
    const { rows } = await client.query(`select ${CASE_COLUMNS} from public.cases c where c.id = $1`, [state.caseId]);
    state.clientNumber = rows[0]?.client_number ?? state.clientNumber;
    state.closed = rows[0]?.stage === "closed";
    return isAsExpected(step, rows[0], people) ? rows[0] : null;
  };
  try {
    const row = state.caseId ? await readCase() : {};
    if (!row) {
      state.setAside = true;
      return;
    }
    const results = await callRpcsTogether(
      client,
      calls.map(({ step: name, who, rpc, args }) => (previous) => ({
        userId: people[who].userId,
        name: rpc,
        args: {
          p_action_id: stepId(copy, name),
          ...args({ caseId: state.caseId, revision: previous?.revision ?? row.revision }),
        },
      })),
    );
    state.caseId ??= results[0].caseId;
    for (const { step: name } of calls) state.done.add(name);
  } catch (error) {
    const { code } = databaseError(error);
    // Refused because a person got to the case after the check above? Only after
    // a refusal: a lost answer to a step that worked would look the same.
    if (state.caseId && ["CONFLICT", "INVALID_TRANSITION", "NOT_FOUND", "FORBIDDEN"].includes(code)) {
      const moved = await readCase().then((row) => !row, () => false);
      if (moved) {
        state.setAside = true;
        return;
      }
    }
    // The original error can hold private details: it stays as `cause`, and is
    // never printed.
    const names = calls.map(({ step: name }) => name).join(" and ");
    throw Object.assign(
      failure("TRAINING_STEP_FAILED", `${copy.key} stopped at ${names} (${code}). ${nextStep(error)}`),
      { cause: error },
    );
  }
}

async function writeCsv({ runDir, seed, states, scenarios }) {
  const file = path.resolve(runDir, "training-cases", `seed-${seed}.csv`);
  const rows = states.filter((state) => isDone(state)).map(({ copy, clientNumber }) => ({ copy, clientNumber }));
  try {
    await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
    await writeFile(file, csvFor(rows, scenarios));
  } catch (error) {
    throw Object.assign(
      failure(
        "TRAINING_CSV",
        "The cases were added, but the CSV could not be written. Close it if it is open, then run the same command again.",
      ),
      { cause: error },
    );
  }
  return file;
}

function describe({ scenario, set, start, number, client, employers }) {
  const address = `${client.street}, ${client.city}, ${client.state} ${client.zip}`;
  return [`Scenario ${scenario} set ${set}, ${start}, copy ${number}: ${client.name}, ${address}`, ...employers.map(({ name }) => name)].join("; ");
}

const WORDS = {
  planned: { created: "new", finished: "unfinished", unchanged: "already there" },
  applied: { created: "added", finished: "finished", unchanged: "already there" },
};

function copyLine(state, standing, apply) {
  if (standing !== "setAside") return `${describe(state.copy)}: ${WORDS[apply ? "applied" : "planned"][standing]}`;
  const number = state.clientNumber ? ` (client number ${state.clientNumber})` : "";
  const why = state.closed
    ? "Someone has already closed this case, so it was left as it is."
    : "Someone has already worked on this case, so it was left as it is. Ask an Admin to close it if it isn't needed.";
  return `${describe(state.copy)}: set aside${number}. ${why}`;
}

function summary({ created, finished, unchanged, setAside }, apply) {
  const [add, finish] = apply ? ["added", "finished"] : ["to add", "to finish"];
  return `${created} ${add}, ${finished} ${finish}, ${unchanged} already there${setAside ? `, ${setAside} set aside` : ""}.`;
}

function accountsLine(people, staff) {
  const work = ["office", "preparer"].flatMap((who) =>
    people[who]?.ready ? [] : [`${staff[who].name} will be ${people[who] ? "repaired" : "created"}`],
  );
  return `Practice accounts: ${work.length ? work.join("; ") : "both are ready"}.`;
}

/**
 * Adds the copies `options` asks for, or only says what it would do without
 * `options.apply`. Counts are of copies; `csvPath` is null on a dry run.
 */
export async function runTraining({
  client,
  admin,
  workspaceId,
  files,
  options,
  staff = PRACTICE_STAFF,
  runDir = ".vitally-runs",
  today = nyToday(Date.now()),
  log = console.log,
}) {
  const { seed, copies, start, only, apply, siteCoordinator } = options;
  const chosen = planCopies({ ...files, seed, copies, start, only });
  const all = STARTS.flatMap((from) => planCopies({ ...files, seed, copies: MAX_COPIES, start: from }));
  const { people: found, states } = await preflight(client, { workspaceId, options, staff, chosen, copies: all, today });
  const byKey = new Map(states.map((state) => [state.copy.key, state]));

  const counts = { created: 0, finished: 0, unchanged: 0, setAside: 0 };
  const count = (state, standing) => {
    counts[standing] += 1;
    log(copyLine(state, standing, apply));
  };
  const standingOf = (state) => {
    if (isDone(state)) return "unchanged";
    if (state.setAside) return "setAside";
    return state.done.has("create") ? "finished" : "created";
  };
  const asked = chosen.map(({ key }) => byKey.get(key));
  if (!apply) {
    log(accountsLine(found, staff));
    for (const state of asked) count(state, standingOf(state));
    log(`Dry run, nothing written: ${summary(counts, apply)} Run again with --apply to write it.`);
    return { ...counts, csvPath: null };
  }

  const people = await ensurePracticeStaff(client, { admin, workspaceId, siteCoordinator, staff });
  const saveCsv = async () => {
    const file = await writeCsv({ runDir, seed, states, scenarios: files.scenarios });
    log(`CSV for the papers: ${file}`);
    return file;
  };
  try {
    for (const state of asked) {
      const standing = standingOf(state);
      if (standing !== "unchanged")
        for (const step of state.steps) {
          if (state.setAside) break;
          if (!isDone(state, step)) await takeStep(client, people, state, step);
        }
      count(state, state.setAside ? "setAside" : standing);
    }
  } catch (error) {
    log(`Stopped: ${summary(counts, apply)}`);
    // The finished copies still get their rows; the step's error is the one to report.
    await saveCsv().catch(() => log("The CSV could not be written either."));
    throw error;
  }
  log(summary(counts, apply));
  return { ...counts, csvPath: await saveCsv() };
}

// ---------------------------------------------------------------------------
// The command line
// ---------------------------------------------------------------------------

async function main(argv, env) {
  const options = parseTrainingArgs(argv);
  const files = await loadTrainingFiles();
  // Refuses a scenario that has no such start, before anything is connected.
  planCopies({ ...files, ...options });
  let workspaceId;
  try {
    workspaceId = workspaceFromRoster(JSON.parse(await readFile(options.rosterPath, "utf8")));
  } catch (error) {
    // The parser's own message quotes the file, which holds addresses.
    throw failure(
      "TRAINING_USAGE",
      error.code === "RELABEL_USAGE" ? error.message : "The roster file could not be read as JSON.",
    );
  }
  const approved = await assertTrainingTarget({ env });
  const client = await openDatabase({ kind: "classroom", env });
  // A dropped connection fails the next query, instead of ending the process
  // with the whole error printed.
  client.on("error", () => {});
  try {
    const admin = createClient(approved.apiUrl, approved.adminKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    await runTraining({ client, admin, workspaceId, files, options });
  } finally {
    await client.end().catch(() => {});
  }
}

/** What the command prints for an error. */
export function errorLine(error) {
  const code = error.code ?? "SERVER_ERROR";
  // Any message but the tools' own could hold private details: only its code.
  if (String(code).startsWith("TRAINING_") || code === "TARGET_REJECTED") return `${code}: ${error.message}`;
  // openDatabase gives every failure to connect this one code.
  if (code === "CONNECTION_FAILED")
    return `${code}: Could not connect. Check NODE_EXTRA_CA_CERTS, the database password in .env.admin and your network, then run the same command again.`;
  return `${code}: The command failed. ${nextStep(error)}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  main(process.argv.slice(2), process.env).catch((error) => {
    console.error(errorLine(error));
    process.exitCode = error.code === "TRAINING_USAGE" ? 2 : 1;
  });
