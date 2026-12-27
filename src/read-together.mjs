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

// One read of a thing at a time, for a burst of changes to it. While a read is
// out, every call shares the one further read that starts after it, so no
// caller is answered by a read that started before it asked. `of()` says what
// is read now (which opening of a case, say): once that has changed, a new
// call reads at once, and the old thing's waiting read never starts: its
// callers get undefined. `of` must never return a value it had before: going
// back to an old one would look like no change, and start its waiting read. A
// read that doesn't answer holds the next one up for `waitMs` at most, as it
// does a place above.
export function readInTurn(read, of, waitMs = PLACE_MS) {
  let out = null; // the last read started: { subject, run, next }
  const start = (subject) => {
    const turn = { subject, run: read(), next: null };
    const free = () => {
      if (out === turn && !turn.next) out = null;
    };
    out = turn;
    turn.run.then(free, free);
    return turn.run;
  };
  const ended = (run) =>
    new Promise((go) => {
      const timer = setTimeout(go, waitMs);
      const done = () => {
        clearTimeout(timer);
        go();
      };
      run.then(done, done);
    });
  return () => {
    const subject = of();
    if (out?.subject !== subject) return start(subject);
    out.next ??= ended(out.run).then(() => (of() === subject ? start(subject) : undefined));
    return out.next;
  };
}
