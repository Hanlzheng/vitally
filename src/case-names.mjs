import { clientNumberLabel, clientNumberTag, esc } from "./ui.mjs";

// How the staff screens name a case: its client number, then the primary
// taxpayer's name. The Application ID is in the case page's card.

/** First and last name from a case's answers, trimmed; "" when there is neither. */
export const joinedName = (answers) =>
  [answers?.tp_first_name, answers?.tp_last_name]
    .map((part) => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean)
    .join(" ");

// What a name is compared as: compatibility forms folded, accents and
// apostrophes gone, lower case, and only its letters and digits, word by word.
// Đ, Ł and Ø are letters of their own to Unicode, not a letter and an accent.
const PLAIN = Object.freeze({ đ: "d", ł: "l", ø: "o" });
const nameWords = (text) =>
  String(text ?? "")
    .normalize("NFKD")
    .replace(/[\p{M}'’‘]/gu, "")
    .toLowerCase()
    .replace(/[đłø]/g, (letter) => PLAIN[letter])
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/**
 * Whether `query` is part of the primary taxpayer's name. Each of its words is
 * part of the first or the last name, in any order. One with Chinese characters
 * is compared without spaces, with the family name first or last, and with the
 * name's Chinese characters alone, for one stored in both scripts ("Hua 华").
 */
export function nameMatches(answers, query) {
  const words = nameWords(query);
  if (!words.length) return false;
  const text = (part) => (typeof part === "string" ? nameWords(part).join(" ") : "");
  const first = text(answers?.tp_first_name);
  const last = text(answers?.tp_last_name);
  if (/\p{Script=Han}/u.test(words.join(""))) {
    const asked = words.join("");
    const chinese = (part) => part.replace(/\P{Script=Han}/gu, "");
    return [last + first, first + last, chinese(last) + chinese(first), chinese(first) + chinese(last)].some((name) =>
      name.replaceAll(" ", "").includes(asked),
    );
  }
  return words.every((word) => first.includes(word) || last.includes(word));
}

export const caseName = (record) => joinedName(record?.answers) || "No name yet";

/** The case page's title, as HTML. */
export const caseTitle = (record) =>
  `<span class="case-number">${esc(clientNumberLabel(record))}</span> ${esc(caseName(record))}`;

/** The same number and name for a case the person can't open: nothing to press. */
export const caseText = (record) =>
  `${clientNumberTag(record)}<span class="board-client-name">${esc(caseName(record))}</span>`;

// A list row's client cell. `data-reference` lets a test or the story find a
// case's row by its Application ID, which the row no longer shows.
export const caseLink = (record) =>
  `${clientNumberTag(record)}<button class="board-reference" data-action="open-case" data-case-id="${esc(record?.id)}" data-reference="${esc(record?.reference)}">${esc(caseName(record))}</button>`;
