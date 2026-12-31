// Shared by the case visibility tests (OpenSpec change limit-case-visibility):
// building cases that wait, and counting what one signed-in account reads.
import { openDatabase } from "../../tools/admin/database.mjs";

// Every table that holds a case's rows: the clearance spec's 24 without
// case_labels, which are the workspace's label names. assistance_items is
// counted on its own, since only its holder reads one.
export const CASE_TABLES = Object.freeze([
  "admin_followups",
  "case_contacts",
  "case_document_cards",
  "case_events",
  "case_label_links",
  "case_materials",
  "cases",
  "client_events",
  "contact_attempts",
  "contact_log",
  "contact_log_versions",
  "document_requests",
  "documents",
  "filing_attempts",
  "filing_notes",
  "filing_returns",
  "preparation_participants",
  "preparer_questionnaires",
  "preparer_shaded_fields",
  "return_to_signing_exit_forms",
  "reviewer_questionnaires",
  "reviews",
]);

// Case data that nobody reads directly: no policy, no grant, no broadcast. One
// function answers from each (OpenSpec change add-client-folder-link, design D1).
export const NO_DIRECT_READ_CASE_TABLES = Object.freeze(["case_client_folders"]);

// One statement as a signed-in account (or as the privileged connection when
// userId is null), in a transaction that is rolled back. `setup`, one
// [text, values] run first with the privileged role, is rolled back with it.
export async function asUser(f, userId, text, setup = null) {
  await f.sql("begin");
  try {
    if (setup) await f.sql(...setup);
    if (!userId) return (await f.sql(text)).rows;
    await f.sql("select set_config('request.jwt.claims',$1,true)", [
      JSON.stringify({ sub: userId, role: "authenticated" }),
    ]);
    await f.sql("set local role authenticated");
    return (await f.sql(text)).rows;
  } finally {
    await f.sql("rollback");
  }
}

// How many of a case's rows each table shows: { table: count }, for a signed-in
// account, or for the privileged connection when userId is null.
export async function rowsOfCase(f, userId, caseId, tables = [...CASE_TABLES, "assistance_items"], setup = null) {
  if (!/^[0-9a-f-]{36}$/.test(caseId)) throw new Error("rowsOfCase needs a case id.");
  const text = tables
    .map(
      (table) =>
        `select '${table}' as name,count(*)::int as n from public.${table} where ${table === "cases" ? "id" : "case_id"}='${caseId}'`,
    )
    .join(" union all ");
  const rows = await asUser(f, userId, text, setup);
  return Object.fromEntries(rows.map((row) => [row.name, row.n]));
}

export const askFor = (f, caseId, titles, client = f.siteCoordinator) =>
  f.act(client, caseId, "REQUEST_DOCUMENTS_AT_INTAKE", {
    requests: titles.map((title) => ({ title, message: `Please bring the ${title}.` })),
  });
// An office-entered case waiting for a preparer, then for the named documents.
export async function officeCase(f, client = f.siteCoordinator) {
  const { caseId } = await f.draftCase(client, { mode: "assisted" });
  await f.act(client, caseId, "SUBMIT", { confirmed: true });
  await f.act(client, caseId, "VERIFY_INTAKE", { checks: await f.checksFor(caseId) });
  return caseId;
}
export const officeWaiting = async (f, titles, client = f.siteCoordinator) => {
  const caseId = await officeCase(f, client);
  await askFor(f, caseId, titles, client);
  return caseId;
};
export const requestId = async (f, caseId, title) =>
  (await f.sql("select id from public.document_requests where case_id=$1 and title=$2", [caseId, title])).rows[0].id;

// A help request or a follow-up task written directly takes its own table
// first and then the case, for the foreign key. vitally_start_next_season locks
// cases, then admin_followups, then assistance_items, so with a start running in
// another test file the two could deadlock (40P01). So the case comes first, as
// in the app's actions: PostgreSQL locks a WITH query's tables before the
// INSERT's own. One statement, because f.sql has one connection and no
// transaction. `param` is the case id's placeholder; `lockedCaseId` is the value
// to insert, still null for no case and still refused for an unknown one.
export const lockCaseFirst = (param) => `with locked_case as (select id from public.cases where id=${param} for key share)`;
export const lockedCaseId = (param) => `coalesce((select id from locked_case),${param})`;

/** A help request, open, or claimed by `assigneeId`. Resolves to its id. */
export const insertHelp = async (f, { caseId = null, title, language, contactPreference, assigneeId = null }) =>
  (
    await f.sql(
      `${lockCaseFirst("$2")}
       insert into public.assistance_items(workspace_id,case_id,title,status,revision,assignee_person_id,language,contact_preference)
        values($1,${lockedCaseId("$2")},$3,$4,1,$5,$6,$7) returning id`,
      [f.workspaceId, caseId, title, assigneeId ? "assigned" : "open", assigneeId, language, contactPreference],
    )
  ).rows[0].id;
export const helpItem = (f, caseId, title = "Help with the forms") =>
  insertHelp(f, { caseId, title, language: "Cantonese", contactPreference: "Call after 5, (215) 555-0123" });
// Someone who reads the case without working on it: they hold a help request
// on it. Shows that a refusal is an action's own, not the hidden case's.
export const holdHelp = async (f, caseId, personId) => {
  const id = await helpItem(f, caseId);
  await f.sql("update public.assistance_items set status='assigned',assignee_person_id=$2 where id=$1", [id, personId]);
  return id;
};
export const assign = (f, caseId, slot, personId, expectedHolderId) =>
  f.act(f.siteCoordinator, caseId, "ASSIGN_CASE", { slot, personId, expectedHolderId });

// Two connections: `first` runs as `userId` in a transaction that stays open
// until `second` is seen waiting behind that same connection (another test
// file's waiter is never taken for ours). Returns what `second` got.
export async function behind(f, userId, first, second) {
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
        await f.sql("select exists(select 1 from pg_stat_activity where $1=any(pg_blocking_pids(pid))) as w", [pid])
      ).rows[0].w;
      if (!waited) await new Promise((resolve) => setTimeout(resolve, 50));
    }
    if (!waited) throw new Error("The second never waited for the first.");
    await db.query("commit");
    return await pending;
  } finally {
    await db.query("rollback").catch(() => {});
    await db.end();
    await pending?.catch(() => {});
  }
}
