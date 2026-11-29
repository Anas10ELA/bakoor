import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { prayerFixture } from "./prayerFixture.mjs";
import { blueprintUrl } from "../src/lib/blueprint.js";
import { STARTER_AUTHOR, STARTER_TEMPLATES } from "../src/lib/starterTemplates.js";

// AUDIT.md batch 6 (2026-11-29): A-24 the day shows Latin digits only;
// A-26 a template link opened after ?demo=1 opens the template in the demo;
// A-15 a part that fails (here: its code does not load) shows a short message
// in that part only — the navigation and the rest keep working.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const INDIC = /[٠-٩]/;

async function newContext(options = {}) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: "ar", ...options });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript(() => {
    if (localStorage.getItem("b6-seed")) return;
    localStorage.setItem("b6-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
  });
  return context;
}
const tab = async (page, view) => { await page.locator(`nav.workspace-nav [data-view="${view}"]`).click(); await page.waitForTimeout(600); };

try {
  // A-24 and A-26.
  {
    const context = await newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${baseUrl}/?demo=1`);
    await page.locator("nav.workspace-nav").waitFor();
    await tab(page, "now");
    const moment = (await page.locator(".now-period-meta time").innerText()).trim();
    assert.match(moment, /^\d{2}:\d{2}$/, `«الآن»: ${moment}`);
    for (const view of ["now", "planner", "habits"]) {
      await tab(page, view);
      const text = await page.locator("main").first().innerText();
      assert.doesNotMatch(text, INDIC, `${view}: ${text.match(new RegExp(`.{0,20}${INDIC.source}.{0,20}`))?.[0]}`);
    }
    const friday = STARTER_TEMPLATES.find((template) => template.id === "friday");
    await page.goto(blueprintUrl(baseUrl, { name: friday.name, author: STARTER_AUTHOR, day: friday.day, items: friday.items }));
    await page.locator(".blueprint-fork").waitFor();
    assert.equal(await page.locator(".auth-form").count(), 0, "not sent to sign-in");
    assert.deepEqual(errors, []);
    await context.close();
  }

  // A-15: the week view's code fails to load; then the share sheet's. (No
  // service worker here: it would serve the saved, working copy instead.)
  {
    const context = await newContext({ serviceWorkers: "block" });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    await page.route(/\/assets\/(WeeklyRoutine|BlueprintShareSheet)-[\w-]+\.js$/, (route) => route.fulfill({ status: 200, contentType: "text/javascript", body: "throw new Error('test: this part failed');" }));
    await page.goto(`${baseUrl}/?demo=1`);
    await page.locator("nav.workspace-nav").waitFor();
    await tab(page, "habits");
    await page.locator(".habits-views button").nth(1).click();
    const message = page.locator(".section-error");
    await message.waitFor();
    assert.match(await message.innerText(), /تعذّر عرض هذا الجزء/);
    assert.equal(await page.locator(".app-boot.session-recovery").count(), 0, "the app is not replaced by the whole-app error screen");
    assert.ok(await page.locator(".habits-share").isVisible(), "the rest of the tab is still there");
    await message.locator("button").click();
    await page.locator(".habit-list-section, .habits-summary").first().waitFor();
    assert.equal(await page.locator(".section-error").count(), 0, "back to the list");

    await page.locator(".habits-share").click();
    const sheetMessage = page.locator(".section-error-sheet .section-error");
    await sheetMessage.waitFor();
    await page.screenshot({ path: "test-results/batch6-sheet-error.png" });
    await sheetMessage.locator("button").click();
    assert.equal(await page.locator(".section-error").count(), 0, "closed");
    await tab(page, "now");
    await page.locator(".now-period-meta").waitFor();
    const kept = await page.evaluate(() => JSON.parse(sessionStorage.getItem("bakoor-error-log-v1") || "[]").map((item) => item.kind));
    assert.ok(kept.includes("section") && kept.includes("sheet"), `kept for «أرسل ملاحظة»: ${kept}`);
    await context.close();
  }
  console.log("PASS batch6: Latin digits on now, planner and habits; a template link after ?demo=1 opens in the demo; a failing part and a failing sheet show a message in place, close, and the app goes on");
} finally {
  await browser.close();
}
