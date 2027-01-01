// Reads back a file toCsv (src/csv.mjs) wrote: one array of cells per line.
export function parseCsv(text) {
  return text.replace(/^\uFEFF/, "").trimEnd().split("\r\n").map((line) =>
    [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map((m) => m[1]?.replaceAll('""', '"') ?? m[2]));
}
