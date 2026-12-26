// The form a view drew, read as the browser reads it into FormData: the ticked
// boxes, each select's chosen option (else its first) and every other named
// input that isn't disabled. For the staff views' own markup only.
const attribute = (tag, name) => tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? null;

export function drawnFormData(html, id) {
  const form = html.match(new RegExp(`<form id="${id}"[\\s\\S]*?</form>`))?.[0];
  if (!form) throw new Error(`no form #${id}`);
  const data = new FormData();
  for (const [whole, tag, kind, options] of form.matchAll(/(<(input|select)\b[^>]*>)(?:((?:<option[^>]*>[^<]*<\/option>)*)<\/select>)?/g)) {
    const name = attribute(tag, "name");
    if (!name || / disabled/.test(tag)) continue;
    if (kind === "select") {
      const chosen = options.match(/<option value="([^"]*)" selected>/) ?? options.match(/<option value="([^"]*)"/);
      data.append(name, chosen[1]);
    } else if (attribute(tag, "type") === "checkbox") {
      if (/ checked/.test(whole)) data.append(name, "on");
    } else data.append(name, attribute(tag, "value") ?? "");
  }
  return data;
}
