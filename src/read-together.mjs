// Reads that run together, a few at a time.

// Six, for three reasons. PostgREST's default pool is 10 connections, shared
// by every window. One case change makes every open staff window read the
// case list, so a burst is this many times the windows open. And a browser
// allows six requests to one host over HTTP/1.1, so more would only queue.
export const READS_AT_ONCE = 6;

// How long a read keeps its place. A read on a dead connection (a laptop that
// wakes, say) may never settle, and six of those would stall every later call.
// After this long it gives the place up and goes on running: its own caller
// still gets the answer when it comes.
export const PLACE_MS = 10_000;

// `together({ name: () => read })` starts the reads in the order written and
// resolves to `{ name: value }`. All calls of one `together` share the limit.
// The error is the one that reading one at a time would have met first, and a
// slow or failed read holds only its own place, for `placeMs` at most: the
// others still run.
export function createTogether(limit = READS_AT_ONCE, placeMs = PLACE_MS) {
  let running = 0;
  const waiting = [];
  const enter = () => (running < limit ? void (running += 1) : new Promise((go) => waiting.push(go)));
  // A freed place goes straight to the next read in line.
  const leave = () => {
    const next = waiting.shift();
    if (next) next();
    else running -= 1;
  };
  return async (reads) => {
    const started = Object.entries(reads).map(async ([name, read]) => {
      await enter();
      // The place is given up once: at the time limit or when the read settles.
      let held = true;
      const free = () => {
        if (!held) return;
        held = false;
        leave();
      };
      const timer = setTimeout(free, placeMs);
      try {
        return [name, await read()];
      } finally {
        clearTimeout(timer);
        free();
      }
    });
    for (const one of started) one.catch(() => {});
    const out = [];
    for (const one of started) out.push(await one); // today's order decides the error
    return Object.fromEntries(out);
  };
}
