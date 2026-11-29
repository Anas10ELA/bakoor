import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: "msedge" });
const url = `${process.env.TEST_URL || "http://127.0.0.1:5174"}/?demo=1`;
await mkdir("test-results", { recursive: true });
const idle = (page) => page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
const queued = (page) => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("bakoor-plan-outbox-v1:")).map((key) => JSON.parse(localStorage.getItem(key))));
try {
  for (const language of ["ar", "en"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo" });
    await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
    await context.addInitScript((language) => {
      if (localStorage.getItem("durable-seed")) return;
      localStorage.setItem("durable-seed", "1");
      localStorage.setItem("bakoor-language", language);
      localStorage.setItem("bakoor-theme", "day");
      localStorage.setItem("bakoor-demo-state-v5", JSON.stringify({ tasks: [{ id: "durable-task", title: language === "ar" ? "مذاكرة الكيمياء" : "Study chemistry", duration_minutes: 30, energy_required: "high", category: "study", status: "planned", scheduled_date: "2026-11-16" }], blocks: [], habits: [], habitLogs: [], reviews: [], goals: [], preferences: [{ id: "pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", timezone: "Africa/Cairo", calculation_method: 5 }] }));
    }, language);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.clock.install({ time: new Date("2026-11-16T06:05:00+02:00") });
    await page.goto(url);
    await idle(page);
    await page.locator('[data-view="planner"]').click();
    await page.locator(".prepare-actions .planner-primary").click();
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function(key, value) {
        original.call(this, key, value);
        if (key === "bakoor-day-plans-demo-v1") throw new Error("Lost acknowledgement after commit");
      };
    });
    await page.locator(".wizard-plan-actions .planner-primary").click();
    await page.locator(".memory-error").waitFor();
    const operation = (await queued(page))[0].request.operation_id;
    await page.reload();
    await idle(page);
    // The save reached the account; only its acknowledgement was lost. On
    // reopening, the local copy is settled automatically (the account
    // already has it), so nothing stays locked and no Retry is needed.
    assert.equal(await page.locator(".memory-error").count(), 0);
    assert.equal((await queued(page)).length, 0);
    assert.ok(operation);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-day-plans-demo-v1")).length), 1);
    await page.locator('[data-view="planner"]').click();
    await page.locator(".live-focus-button").first().click();
    await page.clock.runFor(65000);
    await page.locator(".execution-focus-pause").click();
    const remaining = await page.locator(".execution-focus-timer strong").innerText();
    await page.reload();
    await idle(page);
    await page.locator(".focus-recovery").waitFor();
    assert.equal(await page.locator(".focus-session").count(), 0);
    await page.clock.runFor(600000);
    assert.match(await page.locator(".focus-recovery time").innerText(), /01:05/);
    await page.locator(".focus-recovery .planner-primary").click();
    assert.equal(await page.locator(".execution-focus-timer strong").innerText(), remaining);
    await page.clock.runFor(5000);
    await page.locator(".focus-close").click();
    await page.locator(".focus-recovery").waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).tasks[0].status), "planned");
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `test-results/recovery-${language}.png`, fullPage: true });
    await page.locator(".focus-recovery .planner-secondary").click();
    assert.equal(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("bakoor-focus-v1:")).length), 0);
    assert.deepEqual(errors, []);
    console.log(`PASS ${language}: durable request after reload, committed/lost response retried once, focus restored explicitly, time away excluded, end does not complete, responsive layouts`);
    await context.close();
  }
} finally { await browser.close(); }
