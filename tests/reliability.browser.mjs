import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";
import { mockAppwrite, SESSION_KEY } from "./appwriteMock.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const date = "2026-11-11";
const preference = { id: "test-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", calculation_method: 5 };
const tasks = Array.from({ length: 201 }, (_, index) => ({ id: `test-task-${index}`, title: `Release task ${index}`, duration_minutes: 5, energy_required: "low", category: "work", status: "planned", scheduled_date: date }));
await mkdir("test-results", { recursive: true });

async function newPage(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.clock.install({ time: new Date(`${date}T08:00:00+02:00`) });
  return page;
}
const idle = (page) => page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
async function noOverflow(page, name) {
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name}: overflow at ${width}`);
    if (width === 390) await page.screenshot({ path: `test-results/release-${name}.png`, fullPage: true });
  }
}

try {
  for (const language of ["ar", "en"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo" });
    let authStatus = 500;
    let failLatePage = true;
    const offsets = [];
    const cloud = await mockAppwrite(context, {
      user: { id: "release-user", email: "release-test@example.invalid", full_name: "Release Tester" },
      records: { UserPreference: [preference], Task: tasks },
      intercept: ({ method, path, entity, offset }) => {
        if (path === "/account" && method === "GET" && authStatus !== 200) return { status: authStatus, message: "test outage", type: authStatus === 401 ? "user_unauthorized" : "general_server_error" };
        if (entity === "Task" && method === "GET") {
          offsets.push(offset);
          if (offset === 200 && failLatePage) return { status: 503, message: "test page outage" };
        }
        return undefined;
      },
    });
    const mutations = () => cloud.writes.map((write) => `${write.method} ${write.entity}`);
    await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
    await context.addInitScript((language) => {
      if (localStorage.getItem("release-seed")) return;
      localStorage.setItem("release-seed", "1");
      localStorage.setItem("bakoor-language", language);
      localStorage.setItem("bakoor-theme", "day");
    }, language);
    const page = await newPage(context);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(baseUrl);
    await page.locator(".session-recovery").waitFor();
    assert.ok(await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY), "the session is kept");
    assert.equal(await page.locator(".auth-form").count(), 0);
    await noOverflow(page, `session-${language}`);
    authStatus = 403;
    await page.locator(".session-recovery .primary-button").click();
    await page.locator(".session-recovery").waitFor();
    assert.ok(await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY), "a 403 keeps the session");
    authStatus = 200;
    await page.locator(".session-recovery .primary-button").click();
    await page.locator(".planner-app > .memory-error").waitFor();
    assert.equal(await page.locator(".memory-workspace").evaluate((element) => element.disabled), true);
    assert.equal(await page.locator(".planner-app").innerText().then((text) => text.includes("Release task 0")), false);
    assert.equal(await page.locator(".planner-app").innerText().then((text) => text.includes("ترتيب غرفتي") || text.includes("Tidy my room")), false);
    await noOverflow(page, `load-failure-${language}`);
    failLatePage = false;
    await page.locator(".planner-app > .memory-error button").click();
    await idle(page);
    await page.locator(".now-main").waitFor();
    await page.locator('[data-view="planner"]').click();
    await page.getByText("Release task 200", { exact: true }).waitFor();
    assert.ok(offsets.includes(200));
    assert.equal(await page.locator(".planner-app > .memory-error").count(), 0);
    assert.deepEqual(mutations(), []);
    authStatus = 401;
    await page.reload();
    await page.locator(".auth-form").waitFor();
    assert.equal(await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY), null, "a 401 ends the session");
    // «المتابعة عبر Google» (2026-11-30, the owner's request): one real button.
    assert.equal(await page.getByRole("button", { name: language === "ar" ? "المتابعة عبر Google" : "Continue with Google", exact: true }).count(), 1);
    await noOverflow(page, `auth-${language}`);
    assert.deepEqual(errors, []);
    console.log(`PASS ${language}: network/403 session preserved; 401 expires; late-page failure blocks edits; all 201 tasks load on retry; no demo leakage, mutations or overflow`);
    await context.close();
  }

  for (const language of ["ar", "en"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo" });
    let mode = "invalid";
    await context.route("https://api.aladhan.com/**", (route) => {
      if (mode === "offline") return route.abort();
      const json = prayerFixture(route.request().url());
      if (mode === "invalid") json.data.meta.method.id = 3;
      if (mode === "wrong-zone") json.data.meta.timezone = "UTC";
      return route.fulfill({ json });
    });
    await context.addInitScript(({ language, preference, tasks }) => {
      if (localStorage.getItem("release-seed")) return;
      localStorage.setItem("release-seed", "1");
      localStorage.setItem("bakoor-language", language);
      localStorage.setItem("bakoor-theme", "day");
      localStorage.setItem("bakoor-demo-state-v5", JSON.stringify({ preferences: [preference], tasks: tasks.slice(0, 1), blocks: [], habits: [], habitLogs: [], goals: [], reviews: [] }));
    }, { language, preference, tasks });
    const page = await newPage(context);
    await page.goto(`${baseUrl}/?demo=1`);
    await idle(page);
    await page.locator('.prayer-data-status[role="alert"]').waitFor();
    assert.equal(await page.locator(".now-period-track").count(), 0);
    await page.locator('[data-view="planner"]').click();
    assert.equal(await page.locator(".prepare-actions .planner-primary").isDisabled(), true);
    await page.locator(".setup-disclosure > summary").click();
    assert.equal(await page.locator(".prayer-preview-row time").first().innerText(), "--:--");
    assert.equal(await page.evaluate(() => localStorage.getItem("bakoor-day-plans-demo-v1")), null);
    await noOverflow(page, `prayer-unverified-${language}`);
    // Since 2026-11-18 a city whose clock differs from the device no longer
    // blocks planning: the plan runs on the city's clock and a notice says so.
    mode = "wrong-zone";
    await page.locator(".prayer-data-status button").click();
    await page.locator('.prayer-clock-notice[data-notice="zone"]').waitFor();
    await page.waitForFunction(() => !document.querySelector(".prepare-actions .planner-primary")?.disabled);
    mode = "valid";
    await page.reload();
    await idle(page);
    await page.locator('[data-view="planner"]').click();
    await page.waitForFunction(() => !document.querySelector(".prepare-actions .planner-primary")?.disabled && !document.querySelector('.prayer-clock-notice[data-notice="zone"]'));
    await page.locator(".prepare-actions .planner-primary").click();
    assert.equal(await page.locator(".day-plan-panel footer .planner-primary").isEnabled(), true);
    mode = "offline";
    await page.reload();
    await idle(page);
    await page.locator('.prayer-data-status[role="status"]').waitFor();
    await page.locator('[data-view="planner"]').click();
    assert.equal(await page.locator(".prepare-actions .planner-primary").isEnabled(), true);
    // Since 2026-11-18 tomorrow's own times are fetched (and cached) while
    // online, so offline they show as cached. Without that row, tomorrow is
    // unverified: today's times are never borrowed.
    await page.locator('.week-strip [data-when="tomorrow"]').click();
    await page.locator('.prayer-data-status[role="status"]').waitFor();
    await page.evaluate(() => {
      const rows = JSON.parse(localStorage.getItem("bakoor-prayer-cache-v1") || "[]");
      localStorage.setItem("bakoor-prayer-cache-v1", JSON.stringify(rows.filter((row) => !row.key.includes('"2026-11-12"'))));
    });
    await page.reload();
    await idle(page);
    await page.locator('[data-view="planner"]').click();
    await page.locator('.week-strip [data-when="tomorrow"]').click();
    await page.locator('.prayer-data-status[role="alert"]').waitFor();
    await page.locator(".setup-disclosure > summary").click();
    assert.equal(await page.locator(".prayer-preview-row time").first().innerText(), "--:--");
    assert.equal(await page.locator(".prepare-actions .planner-primary").isDisabled(), true);
    console.log(`PASS ${language}: incorrect method blocks planning; another city clock plans with a notice; confirmed retry enables approval; exact-day cache survives network loss; tomorrow never borrows today's times`);
    await context.close();
  }
} finally { await browser.close(); }
