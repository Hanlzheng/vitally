import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { trainingFromConfig, trainingStrip } from "../src/training.mjs";
import { t } from "../src/client-text.mjs";
import { page, setupNeeded } from "../src/views.mjs";
import { staffPausedScreen, clientPausedScreen } from "../src/paused-views.mjs";
import { publicConfig } from "../server.mjs";
import LANDING_TEXT from "../landing/text.mjs";
import { setHantMap } from "../src/hant.mjs";
import HANT_MAP from "../src/zh-hant.mjs";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");
const EN = "Training site. Use made-up information only.";
const ZH = "培训网站，请只填虚构资料。";
const HANT = "培訓網站，請只填虛構資料。";
const STRIP = /<p class="training-strip" role="note">([^<]*)<\/p>/g;
const strips = (html) => [...html.matchAll(STRIP)].map(([, text]) => text);

setHantMap(HANT_MAP);

test("only training: true turns the strip on", () => {
  assert.equal(trainingFromConfig({ training: true }), true);
  for (const config of [null, undefined, {}, { training: "true" }, { training: 1 }, { training: false }])
    assert.equal(trainingFromConfig(config), false);
});

test("the text in each language", () => {
  assert.equal(t("frame.training", {}, "en"), EN);
  assert.equal(t("frame.training", {}, "zh-Hans"), ZH);
  assert.equal(t("frame.training", {}, "zh-Hant"), HANT);
});

test("the strip is plain text, and nothing without the switch", () => {
  assert.equal(trainingStrip({ training: true }, "en"), `<p class="training-strip" role="note">${EN}</p>`);
  for (const state of [{}, null, { training: false }, { training: "true" }]) assert.equal(trainingStrip(state, "en"), "");
});

const CLIENT = { userId: "user-1", workspaceId: "w1", access: "applicant" };
const STAFF = { userId: "user-2", workspaceId: "w1", access: "staff", personId: "p-sam", personName: "Sam" };
const paused = (access) => ({ access, pausedAt: "2027-02-06T15:00:00Z", pausedByName: "Sam", canResume: true });
const base = { connection: "online", error: null, cases: [], people: [], dialog: null, lang: "en" };

const PAGES = [
  ["a client in English", { ...base, principal: CLIENT }, EN],
  ["a client in 简体", { ...base, principal: CLIENT, lang: "zh-Hans" }, ZH],
  ["a client in 繁體", { ...base, principal: CLIENT, lang: "zh-Hant" }, HANT],
  ["a signed-out visitor", { ...base, principal: null, lang: "zh-Hans" }, ZH],
  ["a staff window, whatever the client language is", { ...base, principal: STAFF, lang: "zh-Hans" }, EN],
  ["a paused staff window", { ...base, principal: STAFF, lang: "zh-Hans", paused: paused("staff") }, EN],
  ["a paused client window", { ...base, principal: CLIENT, lang: "zh-Hans", paused: paused("applicant") }, ZH],
];

for (const [name, state, text] of PAGES)
  test(`one strip after the skip link: ${name}`, () => {
    const body = !state.paused
      ? '<main id="main"></main>'
      : state.paused.access === "staff" ? staffPausedScreen(state) : clientPausedScreen(state, state.lang);
    const html = page({ ...state, training: true }, body);
    assert.deepEqual(strips(html), [text]);
    assert.match(html, /^<a class="skip" href="#main">[^<]*<\/a><p class="training-strip"/);
    assert.doesNotMatch(page(state, body), /training-strip/);
  });

test("the setup-needed screen shows it when the file it read says training", async () => {
  assert.deepEqual(strips(setupNeeded({ training: true })), [EN]);
  assert.doesNotMatch(setupNeeded(), /training-strip/);
  assert.doesNotMatch(setupNeeded({ training: false }), /training-strip/);
  // app.mjs keeps an unconfigured file's flag, and passes it to that screen.
  const app = await read("src/app.mjs");
  const source = app.match(/async function readConfig\(\) \{[^]*?\n\}\n/)[0];
  const readConfig = (response) =>
    new Function("fetch", "siteUrl", `${source} return readConfig();`)(response, (path) => path);
  const file = (config) => async () => ({ ok: true, json: async () => config });
  assert.equal(trainingFromConfig(await readConfig(file({ configured: false, training: true }))), true);
  assert.equal(await readConfig(async () => ({ ok: false })), null);
  assert.equal(await readConfig(async () => { throw new Error("offline"); }), null);
  assert.match(app, /if \(!config\?\.configured\) \{[^}]*views\.setupNeeded\(\{ training: trainingFromConfig\(config\) \}\)/);
  assert.match(app, /training: trainingFromConfig\(config\),/);
});

test("govitally.org is marked as a training site; the local server never is", async () => {
  assert.equal(JSON.parse(await read("public-config.json")).training, true);
  const env = { SUPABASE_URL: "http://127.0.0.1:54321", SUPABASE_PUBLISHABLE_KEY: "k", VITALLY_DEMO_TOOLS: "1", TRAINING: "1" };
  assert.equal("training" in publicConfig(env), false);
  assert.equal("training" in publicConfig({}), false);
});

test("the landing page holds the strip hidden, in the app's words", async () => {
  const html = await read("index.html");
  assert.match(html, /class="skip">[^<]*<\/a>\s*<p data-copy class="training-strip" role="note" hidden>Training site\. Use made-up information only\.<\/p>/);
  assert.deepEqual(LANDING_TEXT[EN], { "zh-Hans": ZH, "zh-Hant": HANT });
});

test("the strip is one line that can't widen the page, in the app and on the landing page", async () => {
  for (const path of ["src/styles.css", "landing/landing.css"]) {
    const rule = (await read(path)).match(/\n\.training-strip\s*\{([^}]*)\}/)[1];
    for (const line of [/height:\s*var\(--training-strip\)/, /white-space:\s*nowrap/, /overflow:\s*hidden/, /text-overflow:\s*ellipsis/])
      assert.match(rule, line, `${path} ${line}`);
  }
});

test("the landing page shows the strip only for training: true", async () => {
  const script = await read("landing/landing.mjs");
  const source = script.match(/async function showTraining\(\) \{[^]*?\n\}\n/)[0];
  assert.match(script, /\nshowTraining\(\);\n/);
  const hiddenAfter = async (fetch) => {
    const strip = { hidden: true };
    const document = { querySelector: (selector) => (selector === ".training-strip" ? strip : null) };
    await new Function("fetch", "siteUrl", "document", `${source} return showTraining();`)(
      fetch, (path) => `https://example.org/sub/${path}`, document);
    return strip.hidden;
  };
  const file = (config) => async (url) => {
    assert.equal(url, "https://example.org/sub/public-config.json");
    return { ok: true, json: async () => config };
  };
  assert.equal(await hiddenAfter(file({ training: true })), false);
  for (const config of [null, {}, { training: "true" }, { training: 1 }, { training: false }])
    assert.equal(await hiddenAfter(file(config)), true);
  assert.equal(await hiddenAfter(async () => ({ ok: false, json: async () => ({ training: true }) })), true);
  assert.equal(await hiddenAfter(async () => { throw new Error("offline"); }), true);
  assert.equal(await hiddenAfter(async () => ({ ok: true, json: async () => { throw new SyntaxError("bad"); } })), true);
});
