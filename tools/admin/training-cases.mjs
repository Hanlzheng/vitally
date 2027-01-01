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
const CONTACT_ANSWERS = ["tp_phone", "best_contact_time", "best_contact_note"];

const failure = (code, message) => Object.assign(new Error(message), { code });
const refused = (message) => failure("TRAINING_REFUSED", message);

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

// In order. Each entry is one transaction, so the history keeps the order.
function stepsOf(copy, { labelIds, today }) {
  const cards = (status, who) =>
    copy.cards.map((slotId) => [action(`${status}:${slotId}`, who, "SET_DOCUMENT_CARD", { slotId, status })]);
  const screened = action("screened", "office", "VERIFY_INTAKE", { checks: screeningChecks(copy.answers.service) });
  const steps = [
    [call("create", "office", "vitally_create_case", () => ({ p_mode: "assisted", p_answers: "{}" }))],
    [action("answers", "office", "SAVE_ANSWERS", { answers: copy.answers })],
    [action("submit", "office", "SUBMIT", { confirmed: true })],
    ...copy.labels.map((name) => [
      call(`label:${name}`, "office", "vitally_set_case_label", ({ caseId }) => ({
        p_case_id: caseId,
        p_label_id: labelIds.get(name.toLowerCase()),
        p_on: true,
      })),
    ]),
    ...cards("received", "office"),
  ];
  if (copy.start === "waiting") return [...steps, [screened]];
  return [
    ...steps,
    // Together, so that no volunteer can claim the copy in between.
    [screened, action("claimed", "preparer", "CLAIM_PREPARATION")],
    ...cards("verified", "preparer"),
    [action("section", "preparer", "SAVE_PREPARER_FIELDS", { basedOnVersion: 0, fields: copy.volunteerFields })],
    [
      action("handed-off", "preparer", "SUBMIT_REVIEW", {
        questionnaire: {
          confirmedBy: "client",
          confirmedMethod: "phone",
          shadedPartsCompleted: true,
          stateForgivenessSet: true,
          readyForReviewOn: handOffDate(today),
        },
      }),
    ],
  ];
}

const isDone = ({ steps, done }, [{ step }] = steps.at(-1)) => done.has(step);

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
  }));
  const { rows: receipts } = await client.query(
    `select actor_user_id, action_id, target_id from public.action_receipts
      where workspace_id = $1 and receipt is not null
        and actor_user_id = any($2::uuid[]) and action_id = any($3::uuid[])`,
    [
      workspaceId,
      [people.office, people.preparer].flatMap((person) => (person ? [person.userId] : [])),
      states.flatMap(({ copy, steps }) => steps.flat().map(({ step }) => stepId(copy, step))),
    ],
  );
  const found = new Map(receipts.map((row) => [`${row.actor_user_id}/${row.action_id}`, row.target_id]));
  for (const state of states)
    for (const { step, who } of state.steps.flat()) {
      const key = `${people[who]?.userId}/${stepId(state.copy, step)}`;
      if (!found.has(key)) continue;
      state.done.add(step);
      if (step === "create") state.caseId = found.get(key);
    }

  const existing = states.filter(({ caseId }) => caseId);
  const { rows: cases } = await client.query(
    "select id, client_number, answers from public.cases where workspace_id = $1 and id = any($2::uuid[])",
    [workspaceId, existing.map(({ caseId }) => caseId)],
  );
  const byId = new Map(cases.map((row) => [row.id, row]));
  for (const state of existing) {
    const stored = byId.get(state.caseId);
    const planned = Object.fromEntries(
      Object.entries(state.copy.answers).filter(([id]) => !CONTACT_ANSWERS.includes(id)),
    );
    if (!stored || (state.done.has("answers") && !isDeepStrictEqual(stored.answers, planned)))
      throw refused(`The case for ${state.copy.key} no longer matches the scenario files. Run the command with a new seed.`);
    state.clientNumber = stored.client_number;
  }
  return states;
}

async function preflight(client, { workspaceId, options, staff, chosen, copies, today }) {
  try {
    await client.query("begin read only");
    const labelIds = await checkWorkspace(client, workspaceId, chosen);
    const people = await readPracticeStaff(client, { workspaceId, siteCoordinator: options.siteCoordinator, staff });
    return await readEarlierRuns(client, { workspaceId, people, copies, labelIds, today });
  } catch (error) {
    throw error.code?.startsWith("TRAINING_") ? error : databaseError(error);
  } finally {
    await client.query("rollback").catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Building
// ---------------------------------------------------------------------------

async function takeStep(client, people, state, calls) {
  const { copy } = state;
  let revision;
  try {
    if (state.caseId) {
      const { rows } = await client.query("select revision, client_number from public.cases where id = $1", [state.caseId]);
      revision = rows[0]?.revision;
      state.clientNumber = rows[0]?.client_number ?? null;
    }
    const results = await callRpcsTogether(
      client,
      calls.map(({ step, who, rpc, args }) => (previous) => ({
        userId: people[who].userId,
        name: rpc,
        args: {
          p_action_id: stepId(copy, step),
          ...args({ caseId: state.caseId, revision: previous?.revision ?? revision }),
        },
      })),
    );
    state.caseId ??= results[0].caseId;
    for (const { step } of calls) state.done.add(step);
  } catch (error) {
    // The original error can hold private details: it stays as `cause`, and is
    // never printed.
    const names = calls.map(({ step }) => step).join(" and ");
    throw Object.assign(
      failure(
        "TRAINING_STEP_FAILED",
        `${copy.key} stopped at ${names} (${databaseError(error).code}). Run the same command again to finish it.`,
      ),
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
  const states = await preflight(client, { workspaceId, options, staff, chosen, copies: all, today });
  const byKey = new Map(states.map((state) => [state.copy.key, state]));

  const counts = { created: 0, finished: 0, unchanged: 0 };
  const count = (state, before) => {
    counts[before] += 1;
    log(`${describe(state.copy)}: ${WORDS[apply ? "applied" : "planned"][before]}`);
  };
  const standing = (state) => (isDone(state) ? "unchanged" : state.done.has("create") ? "finished" : "created");
  const asked = chosen.map(({ key }) => byKey.get(key));
  if (!apply) {
    for (const state of asked) count(state, standing(state));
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
      const before = standing(state);
      if (before !== "unchanged")
        for (const calls of state.steps) if (!isDone(state, calls)) await takeStep(client, people, state, calls);
      count(state, before);
    }
  } catch (error) {
    // The finished copies still get their rows; the step's error is the one to report.
    await saveCsv().catch(() => log("The CSV could not be written either."));
    throw error;
  }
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
  let roster;
  try {
    roster = JSON.parse(await readFile(options.rosterPath, "utf8"));
  } catch {
    // The parser's own message quotes the file, which holds addresses.
    throw failure("TRAINING_USAGE", "The roster file could not be read as JSON.");
  }
  const workspaceId = workspaceFromRoster(roster);
  const approved = await assertTrainingTarget({ env });
  const client = await openDatabase({ kind: "classroom", env });
  // A dropped connection fails the next query, instead of ending the process
  // with the whole error printed.
  client.on("error", () => {});
  try {
    const admin = createClient(approved.apiUrl, approved.adminKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { created, finished, unchanged } = await runTraining({ client, admin, workspaceId, files, options });
    console.log(
      options.apply
        ? `${created} added, ${finished} finished, ${unchanged} already there.`
        : `Dry run, nothing written: ${created} to add, ${finished} to finish, ${unchanged} already there. Run again with --apply to write it.`,
    );
  } finally {
    await client.end().catch(() => {});
  }
}

// Errors whose message is this tool's own words. Any other prints only its code.
const OWN_MESSAGES = ["TARGET_REJECTED", "CONNECTION_FAILED", "RELABEL_USAGE"];

if (process.argv[1] === fileURLToPath(import.meta.url))
  main(process.argv.slice(2), process.env).catch((error) => {
    const code = error.code ?? "SERVER_ERROR";
    const own = code.startsWith?.("TRAINING_") || OWN_MESSAGES.includes(code);
    console.error(`${code}: ${own ? error.message : "The command failed. Run the same command again."}`);
    process.exitCode = code === "TRAINING_USAGE" ? 2 : 1;
  });
