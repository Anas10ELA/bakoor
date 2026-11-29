import assert from "node:assert/strict";
import { prayerFixture } from "./prayerFixture.mjs";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const url = `${process.env.TEST_URL || "http://127.0.0.1:5173"}/?demo=1`;
await mkdir("test-results", { recursive: true });

async function createContext(language = "en", withHabit = false) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, timezoneId: "Africa/Cairo" });
  // A fixed morning: run late in the evening, the 30-minute task no longer
  // fits before the day ends and the suite failed for that reason alone.
  await context.clock.install({ time: new Date("2026-11-18T09:00:00+02:00") });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript(({ lang, includeHabit }) => {
    localStorage.setItem("bakoor-language", lang);
    localStorage.setItem("bakoor-theme", "day");
    if (localStorage.getItem("bakoor-demo-state-v5")) return;
    const now = new Date();
    const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    localStorage.setItem("bakoor-demo-state-v5", JSON.stringify({
      tasks: [{ id: "memory-task", title: "Memory test", status: "planned", category: "work", energy_required: "medium", duration_minutes: 30, scheduled_date: date }],
      blocks: [], habits: includeHabit ? [{ id: "memory-habit", title: "Memory habit", category: "knowledge", amount: 2, unit: "pages", minimum_amount: 1, minimum_unit: "pages", duration_minutes: 10, minimum_duration_minutes: 5, energy_required: "low", preferred_anchor: "after_asr", active: true, repeat_days: [0, 1, 2, 3, 4, 5, 6] }] : [], habitLogs: [], reviews: [], goals: [],
      preferences: [{ id: "memory-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", planning_style: "balanced", city: "Cairo", country: "Egypt", timezone: "Africa/Cairo", calculation_method: 5 }],
    }));
  }, { lang: language, includeHabit: withHabit });
  return context;
}
const waitForIdle = (page) => page.waitForFunction(() => !document.querySelector(".memory-workspace")?.disabled);
async function prepare(page) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await waitForIdle(page);
  await page.locator('[data-view="planner"]').click();
  await page.locator(".prepare-actions .planner-primary").click();
  await page.locator(".plan-options-disclosure > summary").click();
  await page.locator(".plan-variant-switch button").first().click();
}
async function openTimeline(page) {
  await page.locator(".now-main, .execution-main").waitFor();
  await page.locator('[data-view="planner"]').click();
  await page.locator(".execution-main").waitFor();
}
const taskRow = (page) => page.locator(".live-block").filter({ hasText: "Memory test" });
const latest = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-day-plans-demo-v1") || "[]").at(-1));
async function complete(page, minutes = "27") {
  await taskRow(page).locator(".live-check").click();
  await page.locator("#actual-time-minutes").fill(minutes);
  await page.locator('.actual-time-actions button[type="submit"]').click();
  await page.waitForFunction(() => document.querySelector('.live-block.completed .live-check') && !document.querySelector('.memory-workspace')?.disabled);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).tasks[0].status === "completed");
}

try {
  for (const language of ["ar", "en"]) {
    const context = await createContext(language);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await prepare(page);
    await page.locator(".day-plan-panel .plan-edit").click();
    const block = page.locator(".timeline-block.movable").filter({ hasText: "Memory test" });
    const before = await block.getAttribute("style");
    await block.press("ArrowDown");
    assert.notEqual(await block.getAttribute("style"), before);
    await page.locator(".day-plan-panel footer .planner-primary").click();
    await openTimeline(page);
    const approved = await latest(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await openTimeline(page);
    assert.equal(Number(await taskRow(page).getAttribute("data-start")), approved.snapshot.schedule.find((item) => item.sourceId === "memory-task").start);
    await complete(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await openTimeline(page);
    assert.equal(await taskRow(page).locator(".live-check").getAttribute("aria-pressed"), "true");
    assert.equal((await latest(page)).snapshot.actual_by_block[approved.snapshot.schedule.find((item) => item.sourceId === "memory-task").id], 27);
    await taskRow(page).locator(".live-check").click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).tasks[0].status === "planned");
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).tasks[0].actual_minutes), 0);
    const other = await context.newPage();
    await other.goto(url, { waitUntil: "domcontentloaded" });
    await openTimeline(other);
    await complete(page);
    await other.locator(".live-block.block-prayer .live-check").first().click();
    await other.locator(".memory-conflict").waitFor();
    assert.equal(await other.locator(".memory-versions article").count(), 2);
    await other.screenshot({ path: `test-results/memory-conflict-${language}.png`, fullPage: true });
    await other.locator(".memory-versions article button").first().click();
    await waitForIdle(other);
    assert.equal(await taskRow(other).locator(".live-check").getAttribute("aria-pressed"), "true");
    assert.equal(await other.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).tasks[0].actual_minutes), 27);
    await other.setViewportSize({ width: 390, height: 844 });
    assert.equal(await other.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await other.screenshot({ path: `test-results/memory-restored-${language}.png`, fullPage: true });
    assert.deepEqual(errors, []);
    console.log(`PASS ${language}: moved layout survives reload; completion and undo persist; minutes never double; stale tab conflicts require review; mobile fits`);
    await context.close();
  }
  const context = await createContext();
  const page = await context.newPage();
  await prepare(page);
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    let fail = true;
    Storage.prototype.setItem = function(key, value) {
      if (key === "bakoor-day-plans-demo-v1" && fail) { fail = false; throw new DOMException("Full", "QuotaExceededError"); }
      return original.call(this, key, value);
    };
  });
  await page.locator(".day-plan-panel footer .planner-primary").click();
  await page.locator(".memory-error").waitFor();
  assert.equal(await page.locator(".execution-main").count(), 0);
  assert.equal(await latest(page), undefined);
  await page.locator(".memory-error button").first().click();
  await openTimeline(page);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-day-plans-demo-v1")).length), 1);
  console.log("PASS failed save: no false approval; retry preserves one revision");
  await context.close();

  const habitContext = await createContext("en", true);
  const habitPage = await habitContext.newPage();
  await prepare(habitPage);
  await habitPage.locator(".day-plan-panel footer .planner-primary").click();
  await openTimeline(habitPage);
  const habitRow = habitPage.locator(".live-block").filter({ hasText: "Memory habit" });
  await habitRow.locator(".live-check").click();
  // The check-in starts empty; the full target is one tap away.
  assert.equal(await habitPage.locator(".habit-checkin-save").isDisabled(), true);
  await habitPage.locator(".habit-quick-results button").first().click();
  await habitPage.locator(".habit-checkin-save").click();
  await habitPage.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).habitLogs[0]?.actual_amount === 2);
  await habitPage.reload({ waitUntil: "domcontentloaded" });
  await openTimeline(habitPage);
  assert.equal(await habitRow.locator(".live-check").getAttribute("aria-pressed"), "true");
  await habitRow.locator(".live-check").click();
  await habitPage.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).habitLogs[0]?.actual_amount === 0);
  assert.equal(await habitPage.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).habitLogs.length), 1);
  await taskRow(habitPage).locator(".live-recover-button").click();
  await habitPage.locator(".recovery-options button").last().click();
  await habitPage.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).tasks[0].status === "deferred");
  await habitPage.reload({ waitUntil: "domcontentloaded" });
  await openTimeline(habitPage);
  assert.equal(await taskRow(habitPage).count(), 0);
  assert.equal(await habitRow.locator(".live-check").getAttribute("aria-pressed"), "false");
  console.log("PASS habit results and undo stay consistent without duplicate logs; deferred tasks stay removed after reload");
  await habitContext.close();

  const futureContext = await createContext();
  const future = await futureContext.newPage();
  await future.goto(url, { waitUntil: "domcontentloaded" });
  await waitForIdle(future);
  await future.locator('[data-view="planner"]').click();
  await future.locator('.week-strip [data-when="tomorrow"]').click();
  await waitForIdle(future);
  await future.locator(".planner-input-shell input").fill("Tomorrow memory");
  await future.locator('.composer-form button[type="submit"]').click();
  await future.waitForFunction(() => document.querySelector(".planner-input-shell input")?.value === "");
  await future.locator(".prepare-actions .planner-primary").click();
  await future.locator(".day-plan-panel footer .planner-primary").click();
  await future.locator(".day-plan-panel.approved").waitFor();
  const tomorrowPlan = await latest(future);
  await future.reload({ waitUntil: "domcontentloaded" });
  await waitForIdle(future);
  await future.locator('[data-view="planner"]').click();
  assert.equal(await future.locator(".execution-main").count(), 0);
  await future.locator('.week-strip [data-when="tomorrow"]').click();
  await future.locator(".day-plan-panel.approved").waitFor();
  assert.equal((await latest(future)).operation_id, tomorrowPlan.operation_id);
  assert.equal(await future.locator(".timeline-block").filter({ hasText: "Tomorrow memory" }).count(), 1);
  console.log("PASS future plan: separate day restored as approved proposal, not today's execution");
  await futureContext.close();
} finally { await browser.close(); }
