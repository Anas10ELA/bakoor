import assert from "node:assert/strict";
import { prayerFixture } from "./prayerFixture.mjs";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { buildPlanSnapshot } from "../src/lib/dayMemory.js";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const url = `${process.env.TEST_URL || "http://127.0.0.1:5173"}/?demo=1`;
const date = "2026-11-10";
const timings = { Fajr: "05:00", Sunrise: "06:20", Dhuhr: "12:00", Asr: "15:20", Maghrib: "17:40", Isha: "19:00" };
const tasks = [{ id: "now-study", title: "Study chemistry", status: "planned", category: "study", duration_minutes: 45, energy_required: "high", scheduled_date: date }];
const schedule = [
  { id: "prayer-Fajr", kind: "prayer", start: 300, end: 345, icon: "prayer", color: "prayer", title: "Fajr" },
  { id: "adhkar-morning", kind: "adhkar", start: 345, end: 360, icon: "quran", color: "worship", title: "Morning adhkar" },
  { id: "now-study-block", kind: "task", sourceId: "now-study", start: 360, end: 405, icon: "study", color: "study", title: "Study chemistry" },
  { id: "prayer-Dhuhr", kind: "prayer", start: 720, end: 760, icon: "prayer", color: "prayer", title: "Dhuhr" },
  { id: "prayer-Asr", kind: "prayer", start: 920, end: 960, icon: "prayer", color: "prayer", title: "Asr" },
  { id: "adhkar-evening", kind: "adhkar", start: 960, end: 975, icon: "quran", color: "worship", title: "Evening adhkar" },
  { id: "prayer-Maghrib", kind: "prayer", start: 1060, end: 1095, icon: "prayer", color: "prayer", title: "Maghrib" },
  { id: "prayer-Isha", kind: "prayer", start: 1140, end: 1180, icon: "prayer", color: "prayer", title: "Isha" },
].map((block) => ({ ...block, duration: block.end - block.start }));
const snapshot = buildPlanSnapshot({ schedule, tasks, completedIds: new Set(), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "medium", language: "en", timezone: "Africa/Cairo" });
await mkdir("test-results", { recursive: true });
// Saving no longer locks the workspace (changes queue behind it), so "idle"
// also waits until no save is shown as in progress.
const idle = (page) => page.waitForFunction(() => !document.querySelector(".memory-workspace")?.disabled && !document.querySelector(".memory-status .spin"));
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-day-plans-demo-v1")));
const timerSeconds = (value) => value.replace("+", "").split(":").map(Number).reduce((sum, part) => sum * 60 + part, 0);
async function verifyContrast(page) {
  const ratios = await page.locator(".now-main").evaluate((main) => {
    const luminance = (color) => {
      const channels = color.match(/[\d.]+/g).slice(0, 3).map(Number).map((value) => value / 255).map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
      return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
    };
    const background = getComputedStyle(main.closest(".planner-app")).backgroundColor;
    return [".now-task-copy h2", ".now-countdown > span", ".now-primary"].map((selector) => {
      const element = main.querySelector(selector);
      const style = getComputedStyle(element);
      const a = luminance(style.color);
      const b = luminance(selector === ".now-primary" ? style.backgroundColor : background);
      return { selector, ratio: (Math.max(a, b) + .05) / (Math.min(a, b) + .05) };
    });
  });
  for (const { selector, ratio } of ratios) assert.ok(ratio >= 4.5, `${selector} contrast ${ratio.toFixed(2)}`);
}

async function setup(language, withPlan = true, failPrayers = false) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo", locale: language });
  await context.route("https://api.aladhan.com/**", (route) => failPrayers ? route.abort() : route.fulfill({ json: prayerFixture(route.request().url(), timings) }));
  await context.addInitScript(({ language, tasks, snapshot, withPlan, date }) => {
    if (localStorage.getItem("now-test-seeded")) return;
    localStorage.setItem("now-test-seeded", "true");
    localStorage.setItem("bakoor-language", language);
    localStorage.setItem("bakoor-theme", "day");
    if (language === "ar") {
      tasks[0].title = "مذاكرة الكيمياء";
      snapshot.schedule.find((block) => block.sourceId === "now-study").title = "مذاكرة الكيمياء";
      snapshot.language = "ar";
    }
    localStorage.setItem("bakoor-demo-state-v5", JSON.stringify({ tasks, blocks: [], habits: [], habitLogs: [], reviews: [], goals: [], preferences: [{ id: "now-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", timezone: "Africa/Cairo", calculation_method: 5 }] }));
    if (withPlan) localStorage.setItem("bakoor-day-plans-demo-v1", JSON.stringify([{ id: "now-seed", operation_id: "now-seed", parent_ids: [], revision: 1, plan_date: date, created_date: `${date}T02:00:00Z`, event: { type: "approve" }, snapshot }]));
  }, { language, tasks, snapshot, withPlan, date });
  const page = await context.newPage();
  await page.clock.install({ time: new Date(`${date}T06:05:00+02:00`) });
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await idle(page);
  return { context, page };
}

async function at(page, time, day = date) {
  await page.clock.setSystemTime(new Date(`${day}T${time}:00+02:00`));
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await idle(page);
}

try {
  for (const language of ["ar", "en"]) {
    const taskTitle = language === "ar" ? "مذاكرة الكيمياء" : "Study chemistry";
    const { context, page } = await setup(language);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    assert.equal(await page.locator(".now-action").getAttribute("data-block-id"), "now-study-block");
    assert.equal(await page.locator(".now-action").count(), 1);
    assert.equal(await page.locator(".execution-main").count(), 0);
    assert.equal(await page.locator(".composer-form").count(), 0);
    assert.equal(await page.locator(".planner-app").getAttribute("dir"), language === "ar" ? "rtl" : "ltr");
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 900 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      const overlap = await page.locator(".now-actions button").evaluateAll((buttons) => buttons.some((a, i) => buttons.slice(i + 1).some((b) => { const x = a.getBoundingClientRect(); const y = b.getBoundingClientRect(); return x.left < y.right && x.right > y.left && x.top < y.bottom && x.bottom > y.top; })));
      assert.equal(overlap, false);
      await page.screenshot({ path: `test-results/now-${language}-${width}.png`, fullPage: true });
      await verifyContrast(page);
      assert.equal(await page.locator(".now-actions button").evaluateAll((buttons) => buttons.every((button) => { const rect = button.getBoundingClientRect(); return rect.width >= 44 && rect.height >= 44; })), true);
      await page.evaluate(() => document.documentElement.dataset.theme = "night");
      await page.screenshot({ path: `test-results/now-swiss-${language}-${width}-night.png`, fullPage: true });
      await verifyContrast(page);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      await page.evaluate(() => document.documentElement.dataset.theme = "day");
    }
    await page.locator("#now-task-title").evaluate((element) => { element.textContent = "VeryLongUnbrokenTaskTitleForSmallScreens".repeat(3); });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "long task titles must wrap");
    await page.locator("#now-task-title").evaluate((element, title) => { element.textContent = title; }, taskTitle);
    await page.locator(".now-focus").focus();
    assert.equal(await page.locator(".now-focus").evaluate((element) => getComputedStyle(element).outlineStyle), "solid");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await at(page, "06:10");
    assert.equal(await page.locator('.now-action [role="progressbar"]').getAttribute("aria-valuenow"), "78");
    assert.ok(await page.locator(".now-action .time-reservoir-fill").evaluate((element) => parseFloat(getComputedStyle(element).transitionDuration) < .001));
    await at(page, "06:30");
    const ratio = await page.locator(".now-action .time-reservoir-fill").evaluate((element) => element.getBoundingClientRect().height / element.parentElement.getBoundingClientRect().height);
    assert.ok(ratio > .32 && ratio < .34, `rendered fill must shrink to a third, got ${ratio}`);
    await page.screenshot({ path: `test-results/countdown-${language}-depleted.png`, fullPage: true });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    assert.equal(await page.locator(".now-action .time-reservoir-fill").evaluate((element) => getComputedStyle(element).transitionDuration), "0.9s");
    await at(page, "06:10");
    await page.locator(".now-focus").click();
    await page.locator(".focus-session").waitFor();
    assert.equal(await page.locator('.focus-session [role="progressbar"]').getAttribute("aria-valuenow"), "100");
    await page.clock.fastForward(5 * 60 * 1000);
    await page.waitForFunction(() => document.querySelector('.focus-session [role="progressbar"]')?.getAttribute("aria-valuenow") === "89");
    const runningRemaining = timerSeconds(await page.locator(".execution-focus-timer strong").innerText());
    assert.ok(Math.abs(runningRemaining - 2400) <= 2, "focus catches up when interval callbacks are skipped");
    await page.locator(".execution-focus-pause").click();
    const pausedRemaining = await page.locator(".execution-focus-timer strong").innerText();
    await at(page, "06:30");
    assert.equal(await page.locator(".execution-focus-timer strong").innerText(), pausedRemaining);
    assert.equal(await page.locator('.focus-session [role="progressbar"]').getAttribute("data-paused"), "true");
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      assert.equal(await page.locator(".focus-session").evaluate((element) => element.scrollWidth <= element.clientWidth), true);
      await page.screenshot({ path: `test-results/countdown-focus-${language}-${width}.png`, fullPage: true });
    }
    await page.evaluate(() => document.documentElement.dataset.theme = "night");
    await page.screenshot({ path: `test-results/countdown-focus-${language}-night.png`, fullPage: true });
    await page.evaluate(() => document.documentElement.dataset.theme = "day");
    await page.locator(".execution-focus-pause").click();
    await page.clock.fastForward(41 * 60 * 1000);
    await page.waitForFunction(() => document.querySelector(".execution-focus-timer strong")?.textContent.startsWith("+"));
    assert.equal(await page.locator('.focus-session [role="progressbar"]').getAttribute("aria-valuenow"), "0");
    assert.equal((await saved(page)).length, 1, "an expired timer must not save completion");
    await page.locator(".focus-close").click();
    await at(page, "06:10");
    await page.locator(".now-complete").click();
    await page.locator("#actual-time-minutes").fill("42");
    await page.locator('.actual-time-actions button[type="submit"]').click();
    await idle(page);
    assert.equal((await saved(page)).at(-1).snapshot.actual_by_block["now-study-block"], 42);
    await page.reload({ waitUntil: "domcontentloaded" });
    await idle(page);
    assert.equal(await page.locator(".now-complete").getAttribute("aria-pressed"), "true");
    await page.locator(".now-complete").click();
    await idle(page);
    assert.equal((await saved(page)).at(-1).snapshot.completed_ids.includes("now-study-block"), false);
    const afterUndo = (await saved(page)).length;
    await at(page, "15:20");
    assert.equal(await page.locator(".now-action").getAttribute("data-block-id"), "prayer-Asr");
    assert.equal(await page.locator(".now-focus").count(), 0);
    assert.match(await page.locator(".now-period h1").innerText(), language === "ar" ? /العصر/ : /Asr/);
    await page.screenshot({ path: `test-results/now-${language}-asr.png`, fullPage: true });
    await at(page, "16:00");
    assert.equal(await page.locator(".now-action").getAttribute("data-block-id"), "adhkar-evening");
    await at(page, "22:30");
    assert.equal(await page.locator(".now-main").getAttribute("data-mode"), "closing");
    assert.equal((await saved(page)).length, afterUndo, "the clock never saves or completes tasks");
    await page.evaluate(() => document.documentElement.dataset.theme = "night");
    await page.screenshot({ path: `test-results/now-${language}-night.png`, fullPage: true });
    await page.locator(".now-open-day").click();
    await page.locator(".execution-main").waitFor();
    assert.equal(await page.locator(".live-block").count(), schedule.length);
    await at(page, "06:30");
    const liveStudy = page.locator(".live-block").filter({ hasText: taskTitle });
    assert.equal(await liveStudy.locator('[role="progressbar"]').getAttribute("aria-valuenow"), "33");
    assert.equal(await liveStudy.getAttribute("data-task-tone"), "learning");
    await page.screenshot({ path: `test-results/countdown-timeline-${language}.png`, fullPage: true });
    // Secondary actions live in the «…» menu; «edit path» is its first item.
    await page.locator(".day-actions .action-menu-toggle").click();
    await page.locator('.day-actions [role="menuitem"]').first().click();
    await page.locator(".day-plan-panel .plan-edit").click();
    const draftBlock = page.locator(".timeline-block.movable").filter({ hasText: taskTitle });
    const originalPosition = await draftBlock.getAttribute("style");
    await draftBlock.press("ArrowDown");
    assert.notEqual(await draftBlock.getAttribute("style"), originalPosition);
    await page.locator('[data-view="now"]').click();
    await idle(page);
    await page.locator(".now-open-day").click();
    assert.equal(await page.locator(".live-block").filter({ hasText: taskTitle }).getAttribute("data-start"), "360", "unapproved draft is not executed");
    assert.equal((await saved(page)).length, afterUndo);
    await page.locator('[data-view="now"]').click();
    await idle(page);
    await at(page, "00:01", "2026-11-11");
    await page.waitForFunction(() => document.querySelector(".now-main")?.dataset.mode === "unplanned");
    assert.equal((await saved(page)).length, afterUndo, "midnight preserves yesterday's plan");
    assert.deepEqual(errors, []);
    console.log(`PASS ${language}: decreasing rendered fill, live timeline, reduced motion, focus background catch-up/pause/resume/overtime, no automatic completion, saved progress/undo, draft isolation, midnight, 1440/390/320 layouts`);
    await context.close();
  }
  const { context, page } = await setup("en", false, true);
  assert.equal(await page.locator(".now-main").getAttribute("data-mode"), "unplanned");
  assert.match(await page.locator(".now-period-details").innerText(), /unconfirmed/);
  assert.equal(await page.locator(".now-period-track").count(), 0);
  await page.locator(".now-plan").click();
  await page.locator(".composer-form").waitFor();
  console.log("PASS no saved plan: honest fallback prayer label and explicit planning entry");
  await context.close();
} finally { await browser.close(); }
