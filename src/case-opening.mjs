// The case page while its case is being read, and when it couldn't be (change
// open-cases-at-once, design D8). The name comes from the case list, the only
// thing known yet. Pure: state in, HTML or words out.
import { clientNumberLabel, icon, unloadedLine } from "./ui.mjs";
import { caseName, caseTitle } from "./case-names.mjs";

const COULD_NOT_OPEN = "This case couldn't open.";

const listed = (state) => (state.cases ?? []).find((record) => record.id === state.openingCase.id);

/** `{ titleHtml }` from the case list, or `{ title }` when no list has the case. */
export function openingHeader(state) {
  const record = listed(state);
  if (record) return { titleHtml: caseTitle(record) };
  return { title: state.openingCase.status === "failed" ? COULD_NOT_OPEN : "Opening…" };
}

// The line on a failed page is always there, in the body or as the title: the
// banner above may hold another case's error. `.case-opening` is what the
// stylesheet's progress pointer looks for. No role: see openingStatus.
export function openingBody(state) {
  const record = listed(state);
  if (state.openingCase.status === "failed") return record ? unloadedLine(COULD_NOT_OPEN) : "";
  const line = record ? `<p class="loading-line">${icon("spinner", "spin")}<span>Opening…</span></p>` : "";
  return `<div class="case-opening">${line}</div>`;
}

/** The sentence a screen reader is told, as text; "" when nothing is opening. */
export function openingStatus(state) {
  if (state.paused || state.openingCase?.status !== "loading") return "";
  const record = listed(state);
  return record ? `Opening ${clientNumberLabel(record)} ${caseName(record)}…` : "Opening the case…";
}
