import { awaitingClearance, siteCoordinator } from "./clearance.mjs";

// Who sees every case, and the records the staff screens make of the read
// functions' answers (OpenSpec change limit-case-visibility, design D3, D5, D6).
// The database decides who reads what; this is how the site asks for it.

const REVIEW_STAGE = "review_ready";
const PREPARATION_STAGE = "preparation_ready";

/** Whether the signed-in person sees every case: an effective admin or a site coordinator. */
export const seesAllCases = (principal) =>
  principal?.clearance?.capabilities?.includes("admin") === true || siteCoordinator(principal);

/**
 * Whether a case this person had open is no longer theirs to open. Going to
 * another case, or back to a list, doesn't make it so: their list still has it.
 */
export const caseTaken = (state, caseId) => {
  if (caseId === null || state.principal?.access !== "staff" || state.savedCase?.id === caseId) return false;
  if (awaitingClearance(state)) return true;
  return state.lists?.cases === "ready" && !state.cases.some((record) => record?.id === caseId && !record.waitingOnly);
};

/**
 * A case that waits for this person, from `store.listWaiting()`. It is not
 * theirs to open: it has no reference, phone or person ids.
 */
export const waitingRecord = (entry) => ({
  id: entry.caseId,
  revision: Number(entry.revision),
  stage: entry.queue === "review" ? REVIEW_STAGE : PREPARATION_STAGE,
  clientNumber: entry.clientNumber ?? null,
  season: null,
  answers: entry.answers ?? {},
  labels: entry.labels ?? [],
  updatedAt: entry.waitingSince,
  waitingSince: entry.waitingSince,
  preparerId: null,
  preparerName: entry.preparerName ?? null,
  reviewerId: null,
  waitingOnly: true,
});

/**
 * A case this person can read (they hold its help request) that also waits for
 * them to claim, with its waiting entry: the server's word that it does, and
 * since when. An entry read before the case moved on says nothing about it.
 */
export const withWait = (record, entry) =>
  entry && waitingRecord(entry).stage === record.stage
    ? { ...record, waitsForMe: true, waitingSince: entry.waitingSince }
    : record;

/**
 * A client who still owes documents, from `store.listDocumentsWaiting()`.
 * `contacts` are the signed-in person's own entries.
 */
export const documentsRecord = (entry) => ({
  id: entry.caseId,
  revision: Number(entry.revision),
  stage: "awaiting_documents",
  clientNumber: entry.clientNumber ?? null,
  answers: entry.answers ?? {},
  phone: entry.contact?.phone ?? null,
  contact: entry.contact ?? null,
  contacts: entry.myContacts ?? [],
  lastContact: entry.lastContact ?? null,
  missing: entry.missing ?? [],
  hasAccount: entry.hasAccount === true,
  updatedAt: entry.waitingSince,
  chasing: true,
});

/**
 * A help request this person can claim, from `store.listOpenHelp()`, as an
 * assistance item. It names no case, only the client's number and name.
 */
export const openHelpRecord = (entry) => ({
  id: entry.id,
  caseId: null,
  title: entry.title,
  status: "open",
  revision: Number(entry.revision),
  assigneeId: null,
  resolutionNote: null,
  language: entry.language,
  contactPreference: null,
  createdAt: entry.waitingSince,
  updatedAt: entry.waitingSince,
  clientNumber: entry.clientNumber ?? null,
  answers: { tp_first_name: entry.firstName ?? null, tp_last_name: entry.lastName ?? null },
});

// What staff are told. Staff screens stay English.
export const CASE_LOST = "You can't open this case any more. It may have been given to someone else.";
export const CLAIM_LOST = "Someone else may have taken this case. The list is up to date now.";
export const CHASE_LOST = "This client may not be waiting for documents any more. The list is up to date now.";
export const FINISHED_READ_ONLY = "This case is finished. You can read it until the season ends.";
