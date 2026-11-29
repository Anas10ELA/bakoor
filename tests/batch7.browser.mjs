import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { prayerFixture } from "./prayerFixture.mjs";

// AUDIT.md batch 7 (2026-11-30): A-20 «الآن» answers «كم عندي حتى الصلاة
// التالية؟» once the day is approved; A-16 the built page carries the CSP:
// the app works under it, and sending to another site is refused.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";

try {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: "ar" });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript(() => {
    window.__violations = [];
    document.addEventListener("securitypolicyviolation", (event) => window.__violations.push(`${event.violatedDirective} ${event.blockedURI}`));
    if (localStorage.getItem("b7-seed")) return;
    localStorage.setItem("b7-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2026-11-30T09:00:00+02:00") });
  await page.goto(`${baseUrl}/?demo=1`);
  await page.locator("nav.workspace-nav").waitFor();
  const tab = async (view) => { await page.locator(`nav.workspace-nav [data-view="${view}"]`).click(); await page.waitForTimeout(600); };

  // A-16: the page has the policy, and nothing the app does breaks it.
  const policy = await page.evaluate(() => document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || "");
  assert.match(policy, /connect-src 'self' https:\/\/api\.aladhan\.com/);
  await tab("now");
  // A-20: before the day is approved there is no free-time line.
  assert.equal(await page.locator(".now-free").count(), 0, "no plan, no free-time line");
  await tab("planner");
  await page.locator(".prepare-actions .planner-primary").click();
  await page.locator(".timeline-block").first().waitFor();
  await page.locator(".wizard-plan-actions .planner-primary").click();
  await page.waitForTimeout(1500);
  await tab("now");
  const free = (await page.locator(".now-free").innerText()).trim();
  assert.match(free, /^(وقتك الحر حتى (الظهر|العصر|المغرب|العشاء): .+|لا وقت حر حتى (الظهر|العصر|المغرب|العشاء))$/, free);
  assert.doesNotMatch(free, /[٠-٩]/);
  await page.screenshot({ path: "test-results/batch7-now-free.png" });
  for (const view of ["planner", "habits", "settings", "now"]) await tab(view);
  assert.deepEqual(await page.evaluate(() => window.__violations), [], "the app itself trips nothing");
  {
    const outcome = await page.evaluate(() => fetch("https://example.invalid/collect", { method: "POST", body: "token" }).then(() => "sent", () => "refused"));
    assert.equal(outcome, "refused");
    await page.waitForTimeout(200);
    assert.ok((await page.evaluate(() => window.__violations)).some((line) => line.startsWith("connect-src https://example.invalid")), "refused by the policy");
  }
  assert.deepEqual(errors, []);
  await context.close();
  console.log(`PASS batch7: «الآن» shows «${free}» once the day is approved and nothing before; the CSP is on the page, the app trips nothing, and a send to another site is refused`);
} finally {
  await browser.close();
}
