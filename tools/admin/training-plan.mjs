// Which practice cases to add, and what each one holds. Nothing here connects
// to anything: the same seed and files always give the same copies.
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { toCsv } from "../../src/csv.mjs";
import { cardsFor } from "../../src/document-cards.mjs";
import {
  checkValue,
  findQuestion,
  missingToSubmit,
  visibleAnswers,
  withTaxYear,
} from "../../src/intake-catalogue.mjs";
import { checkShaded } from "../../src/shaded-fields.mjs";
import { TRAINING_SEASON } from "./training-target.mjs";

const TAX_YEAR = TRAINING_SEASON - 1;
const SCENARIO_IDS = ["1", "2", "3", "4", "5", "6"];
export const STARTS = ["waiting", "review"];
const SLOTS = SCENARIO_IDS.length * STARTS.length;
export const MAX_COPIES = 20;
const SEED = /^[a-z0-9-]{1,40}$/;
const FILES_DIR = fileURLToPath(new URL("./training/", import.meta.url));
const USAGE =
  "Usage: training-cases.mjs --roster <file.json> --site-coordinator <person key> --seed <a-z, 0-9, -> " +
  "--copies <1-20> [--start waiting|review] [--scenario <1-6, comma-separated>] [--apply]";

const failure = (code, message) => Object.assign(new Error(message), { code });
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

// ---------------------------------------------------------------------------
// Choosing. Every choice comes from the seed and the copy's own place, never
// from how many copies were asked for.
// ---------------------------------------------------------------------------

const seededNumber = (text, below) => Number.parseInt(sha256(text).slice(0, 12), 16) % below;

function shuffled(list, seed, name) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = seededNumber(`${seed}/${name}/${i}`, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Each scenario and start is a slot, with its own position in every list.
const slotOf = (id, start) => SCENARIO_IDS.indexOf(id) * STARTS.length + STARTS.indexOf(start);

// Dealing client names every SLOTS-th pair keeps them apart across scenarios
// that share a list.
function clientName({ lists, names, seed, slot, number }) {
  const pairs = lists.last[names.last].flatMap((last) => lists.first[names.first].map((first) => ({ first, last })));
  return shuffled(pairs, seed, `names:${names.last}/${names.first}`)[slot + SLOTS * (number - 1)];
}

const PHONES = Array.from({ length: 100 }, (_, n) => String(2155550100 + n));

// ---------------------------------------------------------------------------
// One copy
// ---------------------------------------------------------------------------

function packetNote(scenario, set, employers) {
  const packet = `Practice packet ${scenario.id}-${set}.`;
  if (!employers.length) return packet;
  return `${packet} ${employers.length > 1 ? "Employers" : "Employer"}: ${employers.map((e) => e.name).join("; ")}.`;
}

function makeCopy({ lists, scenario, seed, start, number }) {
  const key = `${seed}/${scenario.id}/${start}/${number}`;
  const slot = slotOf(scenario.id, start);
  // A list's item for this copy; `nth` is for a copy that takes several. The
  // step of 7 shares no factor with a list's length, so slots start apart.
  const deal = (name, list, nth = 0) => shuffled(list, seed, name)[(slot * 7 + number - 1 + nth) % list.length];

  const { first, last } = clientName({ lists, names: scenario.names, seed, slot, number });
  const name = `${first} ${last}`;
  const address = deal("addresses", lists.addresses);
  const phone = deal("phones", PHONES);
  const employers = scenario.employers.map(({ for: worker, list }, nth) => ({
    for: worker,
    ...deal(`employers:${list}`, lists.employers[list], nth),
  }));
  const setNames = Object.keys(scenario.sets);
  const set = setNames[(seededNumber(`${seed}/sets/${scenario.id}/${start}`, setNames.length) + number - 1) % setNames.length];
  const spouseFirst = scenario.spouse ? deal("spouse", lists.spouse) : null;
  const members = scenario.household.map((member, nth) => ({
    member_id: sha256(`${key}/${nth + 1}`).slice(0, 32),
    first_name: deal("child", lists.child, nth),
    last_name: last,
    ...member,
  }));

  const answers = {
    ...structuredClone(scenario.answers),
    tp_first_name: first,
    tp_last_name: last,
    tp_phone: phone,
    addr_street: address.street,
    addr_city: address.city,
    addr_state: address.state,
    addr_zip: address.zip,
    vc_tp_signature: name,
    ...(spouseFirst
      ? { sp_first_name: spouseFirst, sp_last_name: last, vc_sp_signature: `${spouseFirst} ${last}` }
      : {}),
    ...(members.length ? { hh: members } : {}),
    additional_notes: packetNote(scenario, set, employers),
  };
  const cards = withTaxYear(TAX_YEAR, () => cardsFor(answers))
    .filter((card) => card.group !== "optional")
    .map((card) => card.slotId)
    .filter((slotId) => !scenario.notReceived.includes(slotId));

  return {
    key,
    scenario: scenario.id,
    start,
    number,
    set,
    answers,
    client: { name, firstName: first, lastName: last, dateOfBirth: answers.tp_dob, phone, ...address },
    spouse: spouseFirst ? { name: `${spouseFirst} ${last}`, dateOfBirth: answers.sp_dob } : null,
    household: members.map((m) => ({ name: `${m.first_name} ${m.last_name}`, dateOfBirth: m.dob })),
    employers,
    amounts: { ...scenario.sets[set] },
    labels: [...scenario.labels],
    cards,
    volunteerFields: { ...scenario.volunteerFields },
  };
}

export function planCopies({ lists, scenarios, seed, copies, start, only }) {
  const chosen = scenarios.filter(({ id, starts }) => (only ? only.includes(id) : starts.includes(start)));
  for (const { id, starts } of chosen)
    if (!starts.includes(start)) throw failure("TRAINING_USAGE", `Scenario ${id} has no ${start} start.`);
  return chosen.flatMap((scenario) =>
    Array.from({ length: copies }, (_, i) => makeCopy({ lists, scenario, seed, start, number: i + 1 })),
  );
}

/** The action id of one step of a copy: the same on every run, so a finished step is never repeated. */
export function stepId(copy, step) {
  const hex = sha256(`${copy.key}/${step}`);
  const variant = "89ab"[Number.parseInt(hex[16], 16) % 4];
  return [hex.slice(0, 8), hex.slice(8, 12), `5${hex.slice(13, 16)}`, `${variant}${hex.slice(17, 20)}`, hex.slice(20, 32)].join("-");
}

/** The database refuses a hand-off date before the season's January 1. */
export const handOffDate = (today) => {
  const first = `${TRAINING_SEASON}-01-01`;
  return today > first ? today : first;
};

// ---------------------------------------------------------------------------
// The files
// ---------------------------------------------------------------------------

/** Refuses a scenario file with a mistake, naming the file's id and the question or key. */
export function checkScenario(scenario, lists) {
  const refuse = (key, reason) => {
    throw failure("TRAINING_SCENARIO", `Scenario ${scenario.id}: ${key}: ${reason}`);
  };
  if (!SCENARIO_IDS.includes(scenario.id)) refuse("id", "must be 1 to 6.");
  if (scenario.taxYear !== TAX_YEAR) refuse("taxYear", `must be ${TAX_YEAR}.`);
  if (!scenario.starts.length || !scenario.starts.every((start) => STARTS.includes(start)))
    refuse("starts", "must be waiting, review or both.");
  // Every slot needs MAX_COPIES names of its own.
  const pairs = (lists.last[scenario.names.last]?.length ?? 0) * (lists.first[scenario.names.first]?.length ?? 0);
  if (pairs < SLOTS * MAX_COPIES) refuse("names", "the lists are missing or too short.");
  for (const { list } of scenario.employers) if (!lists.employers[list]) refuse("employers", `no list named ${list}.`);

  const sets = Object.values(scenario.sets);
  if (sets.length < 2 || sets.length > 3) refuse("sets", "must be two or three sets.");
  for (const key of new Set(sets.flatMap(Object.keys)))
    if (!sets.every((set) => Object.hasOwn(set, key))) refuse(key, "is not in every set.");

  const { answers, cards } = makeCopy({
    lists,
    scenario: { ...scenario, notReceived: [] },
    seed: "check",
    start: scenario.starts[0],
    number: 1,
  });
  withTaxYear(TAX_YEAR, () => {
    const visible = visibleAnswers(2, answers);
    for (const [id, value] of Object.entries(answers)) {
      const question = findQuestion(2, id);
      if (!question) refuse(id, `is not a question for tax year ${TAX_YEAR}.`);
      const reason = checkValue(question, value);
      if (reason) refuse(id, reason);
      if (!Object.hasOwn(visible, id)) refuse(id, "is not asked with these answers.");
    }
    const [missing] = missingToSubmit(2, answers, answers);
    if (missing) refuse(missing, "is required.");
  });
  for (const slotId of scenario.notReceived)
    if (!cards.includes(slotId)) refuse(slotId, "is not a document these answers need.");
  const [mistake] = checkShaded(scenario.volunteerFields, {
    taxYear: TAX_YEAR,
    householdSize: scenario.household.length,
    season: TRAINING_SEASON,
  });
  if (mistake) refuse("volunteerFields", `${mistake.key}: ${mistake.message}`);
}

/** The lists and the six scenarios, in order, each checked. */
export async function loadTrainingFiles(dir = FILES_DIR) {
  const read = async (name) => {
    try {
      return JSON.parse(await readFile(path.join(dir, name), "utf8"));
    } catch (error) {
      throw failure("TRAINING_SCENARIO", `${name} could not be read: ${error.message}`);
    }
  };
  const lists = await read("lists.json");
  const names = (await readdir(dir)).filter((name) => /^scenario-.*\.json$/.test(name)).sort();
  const scenarios = await Promise.all(names.map(read));
  const files = (id) => scenarios.filter((scenario) => scenario.id === id).length;
  const missing = SCENARIO_IDS.filter((id) => files(id) === 0);
  const repeated = SCENARIO_IDS.filter((id) => files(id) > 1);
  if (missing.length || repeated.length)
    throw failure(
      "TRAINING_SCENARIO",
      ["There must be one file for each scenario.", missing.length && `Missing: ${missing.join(", ")}.`, repeated.length && `Repeated: ${repeated.join(", ")}.`]
        .filter(Boolean)
        .join(" "),
    );
  for (const scenario of scenarios) checkScenario(scenario, lists);
  return { lists, scenarios };
}

// ---------------------------------------------------------------------------
// The command line
// ---------------------------------------------------------------------------

export function parseTrainingArgs(argv) {
  const usage = () => failure("TRAINING_USAGE", USAGE);
  const flags = ["--roster", "--site-coordinator", "--seed", "--copies", "--start", "--scenario"];
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === "--apply") {
      if (options.apply) throw usage();
      options.apply = true;
      continue;
    }
    const value = argv[i + 1];
    // "--seed --apply" is a forgotten value, not a seed named "--apply".
    if (!flags.includes(flag) || !value || value.startsWith("--") || flag in options) throw usage();
    options[flag] = value;
    i += 1;
  }
  const copies = options["--copies"] ?? "";
  const start = options["--start"] ?? "waiting";
  const only = options["--scenario"]?.split(",");
  if (
    !options["--roster"] ||
    !options["--site-coordinator"] ||
    !SEED.test(options["--seed"] ?? "") ||
    !/^[1-9][0-9]?$/.test(copies) ||
    Number(copies) > MAX_COPIES ||
    !STARTS.includes(start) ||
    (only && (!only.every((id) => SCENARIO_IDS.includes(id)) || new Set(only).size !== only.length))
  )
    throw usage();
  return {
    rosterPath: options["--roster"],
    siteCoordinator: options["--site-coordinator"],
    seed: options["--seed"],
    copies: Number(copies),
    start,
    only,
    apply: options.apply === true,
  };
}

// ---------------------------------------------------------------------------
// The CSV for the papers
// ---------------------------------------------------------------------------

/** One row per copy. An amount its scenario doesn't have is blank. */
export function csvFor(rows, scenarios) {
  const titles = new Map(scenarios.map(({ id, title }) => [id, title]));
  const amountNames = [...new Set(scenarios.flatMap(({ sets }) => Object.keys(Object.values(sets)[0])))];
  const joined = (people, field) => people.map((person) => person[field]).join("; ");
  const columns = [
    ["clientNumber", ({ clientNumber }) => clientNumber],
    ["scenario", ({ copy }) => copy.scenario],
    ["title", ({ copy }) => titles.get(copy.scenario)],
    ["set", ({ copy }) => copy.set],
    ["start", ({ copy }) => copy.start],
    ...["firstName", "lastName", "dateOfBirth", "street", "city", "state", "zip", "phone"].map((field) => [
      field,
      ({ copy }) => copy.client[field],
    ]),
    ["spouseName", ({ copy }) => copy.spouse?.name],
    ["spouseDateOfBirth", ({ copy }) => copy.spouse?.dateOfBirth],
    ["householdMembers", ({ copy }) => joined(copy.household, "name")],
    ["householdDatesOfBirth", ({ copy }) => joined(copy.household, "dateOfBirth")],
    ...[0, 1].flatMap((i) => [
      [`employer${i + 1}`, ({ copy }) => copy.employers[i]?.name],
      [`employer${i + 1}Address`, ({ copy }) => copy.employers[i]?.address],
    ]),
    ...amountNames.map((name) => [name, ({ copy }) => copy.amounts[name]]),
  ];
  return toCsv(
    columns.map(([name]) => name),
    rows.map((row) => columns.map(([, value]) => value(row))),
  );
}
