// Shared by the case visibility tests (OpenSpec change limit-case-visibility):
// building cases that wait, and counting what one signed-in account reads.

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

// One statement as a signed-in account, in a transaction that is rolled back.
export async function asUser(f, userId, text) {
  await f.sql("begin");
  try {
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
export async function rowsOfCase(f, userId, caseId, tables = [...CASE_TABLES, "assistance_items"]) {
  if (!/^[0-9a-f-]{36}$/.test(caseId)) throw new Error("rowsOfCase needs a case id.");
  const text = tables
    .map(
      (table) =>
        `select '${table}' as name,count(*)::int as n from public.${table} where ${table === "cases" ? "id" : "case_id"}='${caseId}'`,
    )
    .join(" union all ");
  const rows = userId ? await asUser(f, userId, text) : (await f.sql(text)).rows;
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
export const helpItem = async (f, caseId, title = "Help with the forms") =>
  (
    await f.sql(
      `insert into public.assistance_items(workspace_id,case_id,title,status,revision,language,contact_preference)
        values($1,$2,$3,'open',1,'Cantonese','Call after 5, (215) 555-0123') returning id`,
      [f.workspaceId, caseId, title],
    )
  ).rows[0].id;
export const assign = (f, caseId, slot, personId, expectedHolderId) =>
  f.act(f.siteCoordinator, caseId, "ASSIGN_CASE", { slot, personId, expectedHolderId });
