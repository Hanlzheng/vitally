// Tax year 2026 in the browser (change add-13614c-rev-10-2026, #42, design
// D9): a workspace in its 2027 season files tax year 2026. A client fills the
// 2026 intake through the real form, and the Site Coordinator downloads the
// draft 13614-C (Rev. 10-2026) in English, 简体 and 繁體.
//
// Run with `npm run test:browser:ty2026` against the local test stack; CI runs
// it in the `sign-in` job, as the step "Tax year 2026 intake and drafts".
// Chrome only: Firefox may download a blob PDF instead of opening it, which
// leaves nothing to read (the story says the same of its drafts).
//
// The run's own workspace and fictional people only, made by the browser
// fixture; nothing here reads or writes another workspace.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  createBrowserFixture,
  describeSiteFailures,
  loginTestUser,
  siteFailures,
} from "./support/browser-fixture.mjs";
import { readFlattenedDraft } from "./support/flattened-draft.mjs";
import {
  ARRIVAL_MS,
  CLICK_MS,
  HAS_BADGE,
  OFFICE_BOARD_HEADING,
  RENDER_MS,
  chooseAnswer,
  chooseDraft,
  clickAction,
  clickCaseActionUntil,
  continueToSubmit,
  openAnswers,
  openCaseByReference,
  openCaseTab,
  openMenu,
  pressToastDismiss,
  railJump,
  redactAddresses,
  rowFor,
  tickBox,
  waitFor,
  waitForBadge,
  waitForQuiet,
  waitForSubstep,
} from "./support/story-pages.mjs";
import { consent14446, draftBytes, sign14446, startApplication } from "./browser-helpers.mjs";
import { FIELD_MAPS, FORM_FILES, FORM_SHA256, consentFields, draftFieldNames } from "../src/draft-form.mjs";
import { t as clientText } from "../src/client-text.mjs";
import { setHantMap } from "../src/hant.mjs";
import { findQuestion, withTaxYear, wording } from "../src/intake-catalogue.mjs";
import HANT_MAP from "../src/zh-hant.mjs";

const SEASON = 2027;
const TAX_YEAR = 2026;
const CLIENT = Object.freeze({ first: "Avery", last: "Testcase" });
const PAY_OTHER = "Pay at the site";
const TWO_STATES = `Did you live in two or more states in ${TAX_YEAR}?`;
const FORMS = Object.freeze(["en", "zh-s", "zh-t"]);
const FORM_LANG = Object.freeze({ en: "en", "zh-s": "zh-Hans", "zh-t": "zh-Hant" });
const PREFIX = "form1[0].";

// Enough for the fixture, the whole intake, and three drafts.
const TEST_TIMEOUT_MS = 600_000;

// The 繁體 expected below needs the map the app loads for a 繁體 draft.
setHantMap(HANT_MAP);

/** A question's catalogue wording, as the fictional client (never married) reads it. */
const asked = (id, lang) =>
  withTaxYear(TAX_YEAR, () =>
    wording(findQuestion(2, id), { variant: "general", lang, answers: { marital_status: "never_married" } }),
  );

/** Drawn and expected text without the spaces that line wrapping takes and adds. */
const squash = (text) => text.normalize("NFKC").replace(/\s+/g, "");

/** The text of the intake form as drawn. */
const formText = (page) => page.locator("#intake-v2-form").innerText();

/**
 * Moves this run's workspace into its 2027 season, which files tax year 2026,
 * and gives its staff their roles and certificates for that season again (a
 * clearance is per season; the Site Coordinator's includes SC).
 */
async function startSeason2027(db) {
  const moved = await db.sql(
    "update public.workspaces set current_season=$2 where id=$1 returning current_season",
    [db.workspaceId, SEASON],
  );
  assert.equal(moved.rowCount, 1, "the run's workspace was not moved to the 2027 season");
  for (const member of db.setup.staff) {
    const { rows } = await db.sql("select id from public.people where workspace_id=$1 and person_key=$2", [
      db.workspaceId,
      member.personKey,
    ]);
    assert.equal(rows.length, 1, `no ${member.personKey} in the run's workspace`);
    await db.clearStaff(rows[0].id, member.capabilities, db.workspaceId, {
      siteCoordinator: member.siteCoordinator === true,
    });
  }
}

/** The client's whole 2026 intake, up to and including Submit. Returns what it saw. */
async function fillIntake2026(page) {
  const seen = {};
  await clickAction(page, "continue-intake");
  await waitForSubstep(page, "before.ready");
  await clickAction(page, "fill-fictional");
  await waitFor(
    page,
    "the fill to be announced",
    () => document.querySelector("#toast")?.textContent.includes("Fictional details filled in"),
    undefined,
    RENDER_MS,
  );
  await pressToastDismiss(page);
  await waitFor(page, "Dismiss to hide the toast", () => !document.querySelector("#toast.visible"), undefined, RENDER_MS);
  await consent14446(page);

  // The fictional client's own name, then Form 14446 signed with it.
  await railJump(page, "about.you");
  await page.locator("#field-client-tp_first_name").fill(CLIENT.first);
  await page.locator("#field-client-tp_last_name").fill(CLIENT.last);
  const signature = await sign14446(page);
  assert.equal(signature, `${CLIENT.first} ${CLIENT.last}`, "Form 14446 does not print the client's name");

  // 1.6: the 2026 wording of the two-states question.
  await railJump(page, "about.situation");
  const situation = await formText(page);
  assert.ok(situation.includes(TWO_STATES), `the 2026 form does not ask "${TWO_STATES}"`);
  assert.doesNotMatch(situation, /live or work in two or more states/i, "the 2025 wording is still asked");
  seen.twoStates = TWO_STATES;
  await chooseAnswer(page, "multi_state", "yes");

  // Which states they worked in: "Did not work" clears the others, and back.
  const unticked = (value) =>
    waitFor(
      page,
      `work_states ${value} to be unticked`,
      (id) => document.getElementById(id)?.checked === false,
      `field-client-work_states-${value}`,
      RENDER_MS,
    );
  assert.equal(await page.locator("#field-client-work_states-pa").isChecked(), true, "the fill did not tick Pennsylvania");
  await tickBox(page, "field-client-work_states-none");
  await unticked("pa");
  await tickBox(page, "field-client-work_states-pa");
  await unticked("none");
  await tickBox(page, "field-client-work_states-nj");

  // Self-employment, with the 2026 gig follow-up.
  await railJump(page, "income.business");
  assert.equal(await page.locator("#field-client-inc_gig-yes").count(), 0, "inc_gig shown before self-employment is yes");
  await chooseAnswer(page, "inc_self_employed", "yes");
  // "Not sure", so the draft's Additional Comments hold a generated line.
  await chooseAnswer(page, "inc_self_employed_prior_loss", "not_sure");
  await chooseAnswer(page, "inc_gig", "yes");

  // No energy-efficient improvements in 2026.
  await railJump(page, "expenses.events");
  assert.equal(await page.locator('[id^="field-client-evt_energy"]').count(), 0, "the 2026 form asks evt_energy");
  assert.doesNotMatch(await formText(page), /energy/i, "the 2026 form asks about energy improvements");
  seen.energyAsked = false;

  // Refund and balance due: no Check by mail; Other with its specify text.
  await railJump(page, "refund.payment");
  assert.equal(await page.locator('[id^="field-client-refund_method-check"]').count(), 0, "Check by mail is offered");
  assert.doesNotMatch(await formText(page), /Check by mail/, "Check by mail is offered");
  seen.paymentOptions = await page.evaluate(() =>
    [...document.querySelectorAll('input[type="radio"][name="field-client-payment_method"]')].map((radio) => radio.value),
  );
  await chooseAnswer(page, "refund_method", "direct_deposit");
  await chooseAnswer(page, "payment_method", "other");
  await page.locator("#field-client-payment_method_other").waitFor({ state: "visible", timeout: RENDER_MS });

  // The bank question: asked while the refund is Direct deposit, gone once neither choice uses a bank.
  const bank = page.locator('#intake-v2-form fieldset[data-q="same_bank_account"]');
  await bank.waitFor({ state: "visible", timeout: RENDER_MS });
  assert.match(await bank.innerText(), /not permission to take money/);
  await chooseAnswer(page, "same_bank_account", "not_sure");
  await chooseAnswer(page, "refund_method", "other");
  await bank.waitFor({ state: "detached", timeout: RENDER_MS });
  await chooseAnswer(page, "refund_method", "direct_deposit");
  await bank.waitFor({ state: "visible", timeout: RENDER_MS });
  await waitFor(
    page,
    "the bank question to show the earlier answer",
    () => document.querySelector("#field-client-same_bank_account-not_sure")?.checked === true,
    undefined,
    RENDER_MS,
  );

  // Typed last: the choices above redraw the sub-step.
  await page.locator("#field-client-payment_method_other").fill(PAY_OTHER);

  // Form 15080: consent, signed with the client's name.
  await railJump(page, "refund.consent");
  await chooseAnswer(page, "gcf_consent", "yes");
  await page.locator("#field-client-gcf_tp_signature").waitFor({ state: "visible", timeout: RENDER_MS });
  await waitForQuiet(page);
  await page.locator("#field-client-gcf_tp_signature").fill(signature);
  await page.keyboard.press("Tab");

  // No alerts, the gate, the box, Submit.
  await railJump(page, "review.check");
  await waitForQuiet(page);
  assert.equal(
    await page.locator(".alerts-block .alert-item").count(),
    0,
    `the 2026 intake still has alerts: ${await page.locator(".alerts-block").innerText().catch(() => "")}`,
  );
  await continueToSubmit(page);
  await tickBox(page, "field-confirmed");
  await clickCaseActionUntil(page, "SUBMIT", {
    ready: HAS_BADGE,
    arg: "Sent to PCDC",
    what: 'a badge reading "Sent to PCDC"',
    tries: 1,
  });
  return { signature, seen };
}

/**
 * One draft from the case page's Draft 13614-C menu: the form file it fetched, and the
 * PDF read in its own tab.
 */
async function downloadDraft(staff, form) {
  const fetched = [];
  const onResponse = (response) => {
    const { pathname } = new URL(response.url());
    if (pathname.startsWith("/src/forms/")) fetched.push(response);
  };
  staff.on("response", onResponse);
  try {
    await openMenu(staff, "draft-13614c");
    const opened = staff.waitForEvent("popup", { timeout: CLICK_MS });
    await chooseDraft(staff, "13614c", form);
    const popup = await opened;
    const bytes = await draftBytes(popup);
    await popup.close();
    return { bytes, fetched };
  } finally {
    staff.off("response", onResponse);
  }
}

test("tax year 2026: a client's intake and the staff drafts in English, 简体 and 繁體", { timeout: TEST_TIMEOUT_MS }, async (t) => {
  const fixture = await createBrowserFixture();
  const evidence = {};
  try {
    const db = fixture.database;
    await startSeason2027(db);
    const engine = await fixture.launch("chrome");
    evidence.chrome = engine.version;
    try {
      const applicant = fixture.actor("applicantA");
      const client = await engine.newPage();
      let reference = null;
      let caseId = null;

      await t.test("the client fills the 2026 intake and submits it", async () => {
        await loginTestUser({ page: client.page, actor: applicant, fixture });
        reference = await startApplication(client.page);
        const { seen } = await fillIntake2026(client.page);
        evidence.client = seen;
        assert.deepEqual(seen.paymentOptions, ["bank_account", "other"], "the 2026 balance-due options");
        const { rows } = await db.sql(
          `select c.id, c.stage, c.answers, vitally_private.case_tax_year(c) as tax_year
             from public.cases c where c.workspace_id=$1 and c.reference=$2`,
          [db.workspaceId, reference],
        );
        assert.equal(rows.length, 1, "the submitted case is not in the run's workspace");
        const [row] = rows;
        caseId = row.id;
        assert.equal(Number(row.tax_year), TAX_YEAR, "the case does not file tax year 2026");
        assert.equal(row.stage, "received");
        const picked = Object.fromEntries(
          ["tp_first_name", "tp_last_name", "multi_state", "work_states", "inc_self_employed",
            "inc_self_employed_prior_loss", "inc_gig", "payment_method", "payment_method_other", "same_bank_account",
            "gcf_consent", "gcf_tp_signature"].map((key) => [key, row.answers[key]]),
        );
        assert.deepEqual(picked, {
          tp_first_name: CLIENT.first,
          tp_last_name: CLIENT.last,
          multi_state: "yes",
          work_states: ["pa", "nj"],
          inc_self_employed: "yes",
          inc_self_employed_prior_loss: "not_sure",
          inc_gig: "yes",
          payment_method: "other",
          payment_method_other: PAY_OTHER,
          same_bank_account: "not_sure",
          gcf_consent: "yes",
          gcf_tp_signature: `${CLIENT.first} ${CLIENT.last}`,
        });
        assert.equal(row.answers.evt_energy, undefined, "a 2026 case holds evt_energy");
        assert.deepEqual(client.pageErrors, []);
      });

      await t.test("the Site Coordinator downloads the 2026 draft in English, 简体 and 繁體", async () => {
        assert.ok(caseId, "no submitted case to open");
        const office = await engine.newPage();
        try {
          await loginTestUser({
            page: office.page,
            actor: fixture.actor("siteCoordinator"),
            fixture,
            heading: OFFICE_BOARD_HEADING,
          });
          const staff = office.page;
          await rowFor(staff, reference, { kind: "intake" }).waitFor({ state: "visible", timeout: ARRIVAL_MS });
          await openCaseByReference(staff, reference);
          await waitForBadge(staff, "Screening in progress");
          await openCaseTab(staff, "intake");

          // PCDC's own questions show in the intake answers.
          await openAnswers(staff, "about");
          await openAnswers(staff, "refund");
          const answer = async (id) => {
            const row = staff.locator(".staff-answers .detail-row").filter({ hasText: asked(id, "en") });
            await row.waitFor({ state: "visible", timeout: RENDER_MS });
            return row.innerText();
          };
          const states = await answer("work_states");
          for (const state of ["Pennsylvania (PA)", "New Jersey (NJ)"]) assert.ok(states.includes(state), states);
          assert.match(await answer("same_bank_account"), /I'm not sure/);
          await openMenu(staff, "draft-13614c");
          assert.deepEqual(
            await staff
              .locator('#menu-draft-13614c-list [data-action="view-draft"]:not([data-draft])')
              .evaluateAll((items) => items.map((item) => item.dataset.form)),
            FORMS,
            "the draft 13614-C's languages",
          );

          evidence.drafts = {};
          for (const form of FORMS) {
            const { bytes, fetched } = await downloadDraft(staff, form);
            const file = FORM_FILES[TAX_YEAR][form];
            assert.deepEqual(
              fetched.map((response) => new URL(response.url()).pathname),
              [`/${file}`],
              `the ${form} draft was not built from ${file}`,
            );
            const template = await fetched[0].body();
            assert.equal(
              createHash("sha256").update(template).digest("hex"),
              FORM_SHA256[TAX_YEAR][form],
              `the served ${file} is not the pinned Rev. 10-2026 form`,
            );
            assert.equal(bytes.subarray(0, 5).toString("latin1"), "%PDF-");

            const map = FIELD_MAPS[TAX_YEAR].forms[form];
            const names = {
              gigYes: PREFIX + map.yesNo.inc_gig[0],
              gigNo: PREFIX + map.yesNo.inc_gig[1],
              balanceOther: PREFIX + map.choice.payment_method.other,
              balanceBank: PREFIX + map.choice.payment_method.bank_account,
              twoStatesYes: PREFIX + map.yesNo.multi_state[0],
              twoStatesNo: PREFIX + map.yesNo.multi_state[1],
              specify: PREFIX + map.text.payment_method_other[0],
              signature: PREFIX + map.consent.gcf_tp_signature[0],
            };
            const known = new Set(draftFieldNames(form, TAX_YEAR));
            for (const name of Object.values(names)) assert.ok(known.has(name), `${name} is not a ${form} draft field`);
            assert.ok(consentFields(form, TAX_YEAR).includes(names.signature), "the signature is not a Form 15080 box");

            const draft = await readFlattenedDraft(bytes, template);
            assert.equal(draft.hasFields, false, `the ${form} draft is not flattened`);
            const read = {
              gigYes: draft.checked(names.gigYes),
              gigNo: draft.checked(names.gigNo),
              balanceOther: draft.checked(names.balanceOther),
              balanceBank: draft.checked(names.balanceBank),
              twoStatesYes: draft.checked(names.twoStatesYes),
              twoStatesNo: draft.checked(names.twoStatesNo),
              specify: draft.texts(names.specify),
              signature: draft.texts(names.signature),
            };
            assert.deepEqual(
              read,
              {
                gigYes: true,
                gigNo: false,
                balanceOther: true,
                balanceBank: false,
                twoStatesYes: true,
                twoStatesNo: false,
                specify: [PAY_OTHER],
                signature: [`${CLIENT.first} ${CLIENT.last}`],
              },
              `the ${form} draft`,
            );

            // PCDC's own questions print nowhere. Additional Comments holds the
            // one "Not sure" line, so the bank question's wording is absent
            // from text that was really read.
            const lang = FORM_LANG[form];
            const comments = squash(draft.lines(PREFIX + map.comments).join(""));
            assert.equal(
              comments,
              squash(clientText("draft.not_sure", { items: asked("inc_self_employed_prior_loss", lang) }, lang)),
              `the ${form} draft's Additional Comments`,
            );
            assert.ok(!comments.includes(squash(asked("same_bank_account", lang))), `the ${form} draft asks about the bank`);
            evidence.drafts[form] = { file, pages: draft.pages, size: bytes.length };
          }
          assert.deepEqual(office.pageErrors, []);
          assert.deepEqual(office.errors.map(redactAddresses), []);
        } finally {
          await office.context.close();
        }
      });

      await client.context.close();
    } finally {
      await engine.close();
    }
  } finally {
    t.diagnostic(`evidence ${JSON.stringify(evidence)}`);
    await fixture.close();
  }
});

// The site-response guard (design D11): a 404 or 500 the site answered fails here.
test("no response from the site failed", () => {
  assert.deepEqual(siteFailures, [], `the site answered:\n${describeSiteFailures()}`);
});
