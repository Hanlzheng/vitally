import test from "node:test";
import assert from "node:assert/strict";
import { createTogether, READS_AT_ONCE } from "../src/read-together.mjs";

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
  const reads = Object.fromEntries(
    Array.from({ length: 8 }, (_, i) => [`read${i}`, () => { started += 1; return new Promise(() => {}); }]),
  );
  void together(reads);
  await tick();
  assert.equal(started, 6);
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
  void together({ stuck: () => new Promise(() => {}), one: async () => done.push(1), two: async () => done.push(2), three: async () => done.push(3) });
  assert.deepEqual(await together({ other: async () => 4 }), { other: 4 });
  assert.deepEqual(done, [1, 2, 3]);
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
