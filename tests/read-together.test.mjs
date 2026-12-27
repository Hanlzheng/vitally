import test from "node:test";
import assert from "node:assert/strict";
import { createTogether, PLACE_MS, READS_AT_ONCE, readInTurn } from "../src/read-together.mjs";

const tick = () => new Promise((resolve) => setImmediate(resolve));

const gate = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

test("six reads run at once by default", async () => {
  assert.equal(READS_AT_ONCE, 6);
  let started = 0;
  const together = createTogether();
  const held = gate();
  const reads = Object.fromEntries(
    Array.from({ length: 8 }, (_, i) => [`read${i}`, () => { started += 1; return held.promise; }]),
  );
  const run = together(reads);
  await tick();
  assert.equal(started, 6);
  held.resolve();
  await run;
});

test("reads overlap, never more than the limit, across calls", async () => {
  const together = createTogether(2);
  let live = 0, peak = 0;
  const read = (value) => async () => { peak = Math.max(peak, ++live); await tick(); live -= 1; return value; };
  const [a, b] = await Promise.all([
    together({ one: read(1), two: read(2), three: read(3) }),
    together({ four: read(4) }),
  ]);
  assert.deepEqual([a, b, peak], [{ one: 1, two: 2, three: 3 }, { four: 4 }, 2]);
});

test("the error is the one a read at a time would have met first", async () => {
  const first = gate(), second = gate();
  const run = createTogether()({ first: () => first.promise, second: () => second.promise });
  second.reject(new Error("second"));
  await tick();
  first.reject(new Error("first"));
  await assert.rejects(run, /first/);
});

test("a failed read frees its place and the others finish", async () => {
  const together = createTogether(1);
  let finished = false;
  await assert.rejects(together({ a: async () => { throw new Error("a"); }, b: async () => { finished = true; } }), /a/);
  await tick();
  assert.equal(finished, true);
  assert.deepEqual(await together({ c: async () => 3 }), { c: 3 });
});

test("a read that never answers holds one place only", async () => {
  const together = createTogether(2);
  const done = [];
  const stuck = gate();
  const run = together({ stuck: () => stuck.promise, one: async () => done.push(1), two: async () => done.push(2), three: async () => done.push(3) });
  assert.deepEqual(await together({ other: async () => 4 }), { other: 4 });
  assert.deepEqual(done, [1, 2, 3]);
  stuck.resolve();
  await run;
});

test("a read that throws without returning a promise is a rejection", async () => {
  const together = createTogether(1);
  await assert.rejects(together({ a: () => { throw new Error("thrown"); } }), /thrown/);
  assert.deepEqual(await together({ b: async () => 2 }), { b: 2 });
});

test("two failed reads leave no rejection unhandled", async () => {
  const unhandled = [];
  const listen = (reason) => unhandled.push(reason);
  process.on("unhandledRejection", listen);
  try {
    const first = gate(), second = gate();
    const run = createTogether()({ first: () => first.promise, second: () => second.promise });
    first.reject(new Error("first"));
    second.reject(new Error("second"));
    await assert.rejects(run, /first/);
    await tick();
    assert.deepEqual(unhandled, []);
  } finally {
    process.off("unhandledRejection", listen);
  }
});

test("a read gives its place up after ten seconds", () => {
  assert.equal(PLACE_MS, 10_000);
});

test("a read that never answers gives its place up", async () => {
  const together = createTogether(1, 20);
  void together({ stuck: () => new Promise(() => {}) });
  assert.deepEqual(await together({ later: async () => 2 }), { later: 2 });
});

test("a late answer still reaches its caller, and the limit holds after it", async () => {
  const together = createTogether(1, 20);
  const slow = gate();
  const run = together({ slow: () => slow.promise });
  assert.deepEqual(await together({ next: async () => 2 }), { next: 2 });
  slow.resolve(1);
  assert.deepEqual(await run, { slow: 1 });
  let live = 0, peak = 0;
  const read = async () => { peak = Math.max(peak, ++live); await tick(); live -= 1; };
  await Promise.all([together({ a: read, b: read }), together({ c: read })]);
  assert.equal(peak, 1);
});

test("an answered or failed read leaves no timer behind", async () => {
  const timers = () => process.getActiveResourcesInfo().filter((name) => name === "Timeout").length;
  const before = timers();
  const together = createTogether(1);
  await together({ a: async () => 1 });
  await assert.rejects(together({ b: async () => { throw new Error("b"); } }), /b/);
  assert.equal(timers(), before);
});

// ---- one re-read at a time (readInTurn) ------------------------------------

// Every read from here on waits for its test: reads[n] = a gate.
const heldReads = (of = () => 1, waitMs) => {
  const reads = [];
  const ask = readInTurn(() => {
    const one = gate();
    reads.push(one);
    return one.promise;
  }, of, waitMs);
  return { ask, reads };
};

test("in turn: calls while a read is out share the one read that starts after it", async () => {
  const { ask, reads } = heldReads();
  const first = ask();
  const later = [ask(), ask(), ask()];
  await tick();
  assert.equal(reads.length, 1);
  reads[0].resolve("old");
  assert.equal(await first, "old");
  await tick();
  assert.equal(reads.length, 2);
  // Asked while the shared one is out: it started too early for this caller.
  const last = ask();
  reads[1].resolve("new");
  assert.deepEqual(await Promise.all(later), ["new", "new", "new"]);
  await tick();
  assert.equal(reads.length, 3);
  reads[2].resolve("newest");
  assert.equal(await last, "newest");
  // Nothing is out: the next call reads at once.
  void ask();
  assert.equal(reads.length, 4);
});

test("in turn: a failure reaches everyone who shared the read, and nobody else", async () => {
  const { ask, reads } = heldReads();
  const first = ask();
  const later = [ask(), ask()];
  reads[0].reject(new Error("first"));
  await assert.rejects(first, /first/);
  await tick();
  const last = ask();
  reads[1].reject(new Error("second"));
  for (const one of later) await assert.rejects(one, /second/);
  await tick();
  reads[2].resolve("fine");
  assert.equal(await last, "fine");
});

test("in turn: a new subject reads at once, and the old one's waiting read never starts", async () => {
  let subject = 1;
  const { ask, reads } = heldReads(() => subject);
  void ask();
  const waiting = ask();
  subject = 2;
  const next = ask();
  assert.equal(reads.length, 2, "it does not wait for the old one's read");
  const nextWaiting = ask();
  reads[0].resolve("old");
  assert.equal(await waiting, undefined);
  assert.equal(reads.length, 2);
  reads[1].resolve("new");
  assert.equal(await next, "new");
  await tick();
  assert.equal(reads.length, 3);
  reads[2].resolve("newer");
  assert.equal(await nextWaiting, "newer");
});

test("in turn: a read that never answers holds the next one for a limited time", async () => {
  const { ask, reads } = heldReads(() => 1, 20);
  void ask();
  const waiting = ask();
  await tick();
  assert.equal(reads.length, 1);
  await new Promise((go) => setTimeout(go, 60));
  assert.equal(reads.length, 2);
  // The late answer ends nothing: the second read is still the one out.
  reads[0].resolve("late");
  await tick();
  const last = ask();
  assert.equal(reads.length, 2);
  reads[1].resolve("new");
  assert.equal(await waiting, "new");
  await tick();
  assert.equal(reads.length, 3);
  reads[2].resolve("newest");
  assert.equal(await last, "newest");
});
