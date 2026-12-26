// Web addresses in plain text as links (change streamline-office-pages-and-lists).
// Only https:// becomes a link.
import { esc } from "./ui.mjs";

const START = /https:\/\/(?=[a-z0-9])/gi;
// Every character a web address may hold (RFC 3986). Chinese text, a space, a
// quote mark or an angle bracket ends the address.
const LEGAL = /[a-z0-9\-._~:/?#[\]@!$&'()*+,;=%]/i;
// Legal in an address, but at its end it belongs to the sentence.
const SENTENCE = ".,;:!?'([";
const OPENS = { ")": "(", "]": "[" };

// Where the address ends. `host` is where its host starts, always with a letter
// or digit, so the address is never trimmed away.
function addressEnd(text, host) {
  const open = { "(": 0, "[": 0 };
  let end = host;
  for (; end < text.length && LEGAL.test(text[end]); end += 1) {
    const char = text[end];
    if (char in open) open[char] += 1;
    // A closing bracket the address didn't open ends it.
    else if (char in OPENS && (open[OPENS[char]] -= 1) < 0) break;
  }
  while (SENTENCE.includes(text[end - 1])) end -= 1;
  return end;
}

/**
 * Text as safe HTML, with each https address a link that opens a new tab. The
 * raw text is split first and every piece escaped, so nothing typed becomes
 * markup. `id` gives the links ids (`<id>-0`, `<id>-1`), for a page that is
 * drawn again while one has the keyboard.
 */
export function linkify(value, { id = "" } = {}) {
  const text = String(value ?? "");
  let html = "";
  let at = 0;
  let count = 0;
  START.lastIndex = 0;
  for (let match = START.exec(text); match; match = START.exec(text)) {
    const end = addressEnd(text, START.lastIndex);
    const url = esc(text.slice(match.index, end));
    const named = id ? ` id="${esc(id)}-${count}"` : "";
    html += `${esc(text.slice(at, match.index))}<a href="${url}" target="_blank" rel="noopener noreferrer"${named}>${url}</a>`;
    count += 1;
    at = end;
    START.lastIndex = end;
  }
  return html + esc(text.slice(at));
}
