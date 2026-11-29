import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";

// «روتيني الأسبوعي» (2026-11-28): design the week day by day (each day by
// prayer, add for a day, copy a day to others), share the whole week as one
// link, and a friend reads it day by day and adds the week as it is — or one
// of its days for tomorrow.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const date = "2026-11-18"; // a Wednesday
const preference = { id: "wk-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", timezone: "Africa/Cairo", calculation_method: 5, display_name: "أنس" };
const habit = (id, title, anchor, minutes, days, category = "worship") => ({ id, title, preferred_anchor: anchor, duration_minutes: minutes, amount: minutes, unit: "دقيقة", minimum_amount: 5, minimum_unit: "دقيقة", minimum_duration_minutes: 5, category, repeat_days: days, active: true });
const ALL = [0, 1, 2, 3, 4, 5, 6];
await mkdir("test-results", { recursive: true });
const noOverflow = (page, name) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth).then((ok) => assert.ok(ok, `${name}: sideways scroll`));
const demoHabits = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).habits);

async function context(state) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: "ar" });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(baseUrl).origin });
  await ctx.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await ctx.addInitScript((state) => {
    if (localStorage.getItem("wk-seed")) return;
    localStorage.setItem("wk-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
    localStorage.setItem("bakoor-demo-state-v5", JSON.stringify(state));
  }, state);
  return ctx;
}

try {
  const errors = [];
  // 1. Designing the week.
  const ownerCtx = await context({ tasks: [], blocks: [], habitLogs: [], reviews: [], goals: [], preferences: [preference], habits: [
    habit("w1", "ورد القرآن", "after_fajr", 15, ALL),
    habit("w2", "النادي", "after_asr", 60, [0, 2], "health"),
    habit("w3", "درس العربية", "after_maghrib", 45, [1], "knowledge"),
  ] });
  const owner = await ownerCtx.newPage();
  owner.setDefaultTimeout(15000);
  owner.on("pageerror", (error) => errors.push(error.message));
  await owner.clock.install({ time: new Date(`${date}T09:00:00+02:00`) });
  await owner.goto(`${baseUrl}/?demo=1`);
  await owner.locator('[data-view="habits"]').click();
  await owner.locator(".habits-views button").nth(1).click();
  const week = owner.locator(".week-routine");
  await week.waitFor();
  // Day names only (no numbers on screen); the count is in each tab's label.
  assert.equal(await week.locator(".week-routine-days button small").count(), 0);
  assert.deepEqual(await week.locator(".week-routine-days button span").allInnerTexts(), ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"]);
  assert.equal(await week.locator(".week-routine-days button").nth(1).getAttribute("aria-label"), "الأحد، عادتان");
  await week.locator(".week-routine-days button").filter({ hasText: "الاثنين" }).click();
  assert.match(await week.locator("#week-routine-title").innerText(), /روتين يوم الاثنين/);
  assert.deepEqual(await week.locator(".week-routine-groups strong").allInnerTexts(), ["ورد القرآن", "درس العربية"], "grouped by prayer, in the day's order");
  assert.match(await week.locator(".week-routine-groups h3").first().innerText(), /الفجر/);
  await noOverflow(owner, "week-view");
  await owner.screenshot({ path: "test-results/week-routine.png" });
  // Copy Monday to Wednesday: the Arabic lesson now repeats on Wednesday too.
  await week.locator(".week-copy-open").click();
  await week.locator(".week-copy .blueprint-days button").filter({ hasText: "الأربعاء" }).click();
  await week.locator(".week-copy-go").click();
  await week.locator(".share-notice").waitFor();
  await owner.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).habits.find((h) => h.id === "w3").repeat_days.includes(3));
  assert.deepEqual((await demoHabits(owner)).find((h) => h.id === "w1").repeat_days, ALL, "every-day habits are left alone");
  // «أضف ليوم الثلاثاء» opens the form with Tuesday only.
  await week.locator(".week-routine-days button").filter({ hasText: "الثلاثاء" }).click();
  await week.locator(".week-add").click();
  await owner.locator(".habit-composer").waitFor();
  const pressed = await owner.locator('.habit-days-field button[aria-pressed="true"]').count();
  assert.equal(pressed, 1, "only Tuesday is chosen");
  await owner.keyboard.press("Escape");
  await owner.locator(".habit-composer button").filter({ hasText: /إلغاء|إغلاق|×/ }).first().click().catch(() => {});

  // 2. Share the whole week as one link.
  await owner.locator(".habits-views button").nth(1).click().catch(() => {});
  await owner.locator(".week-share-week").click();
  const sheet = owner.locator(".blueprint-sheet");
  await sheet.waitFor();
  assert.equal(await sheet.locator(".blueprint-days button[aria-checked=true]").innerText(), "الأسبوع كاملاً");
  assert.match(await sheet.locator(".blueprint-item").filter({ hasText: "النادي" }).innerText(), /الأحد، الثلاثاء/, "each habit keeps its days");
  assert.equal(await sheet.locator('input[name="blueprint-name"]').getAttribute("placeholder"), "روتيني الأسبوعي");
  await sheet.locator(".blueprint-copy").click();
  await sheet.locator(".share-notice").waitFor();
  const link = (await owner.evaluate(() => navigator.clipboard.readText())).split("\n").pop();
  assert.match(link, /\/#bp=/);
  await ownerCtx.close();

  // 3. The friend reads the week day by day.
  const friendCtx = await context({ tasks: [], blocks: [], habitLogs: [], reviews: [], goals: [], preferences: [{ ...preference, display_name: "سارة" }], habits: [] });
  const friend = await friendCtx.newPage();
  friend.setDefaultTimeout(15000);
  friend.on("pageerror", (error) => errors.push(error.message));
  await friend.clock.install({ time: new Date(`${date}T09:00:00+02:00`) });
  await friend.goto(`${baseUrl}/?demo=1${new URL(link).hash}`);
  const fork = friend.locator(".blueprint-fork");
  await fork.waitFor();
  assert.match(await fork.locator(".blueprint-eyebrow").innerText(), /صمّمه أنس/);
  assert.equal(await fork.locator('.blueprint-when-modes [aria-checked="true"]').innerText(), "أسبوعياً");
  assert.equal(await fork.locator(".blueprint-week-days button[aria-selected=true] span").innerText(), "الأربعاء", "opens on today's weekday");
  assert.deepEqual(await fork.locator(".blueprint-item-copy strong").allInnerTexts(), ["ورد القرآن", "درس العربية"], "Wednesday now has the copied lesson");
  await fork.locator(".blueprint-week-days button").filter({ hasText: "الأحد" }).click();
  assert.deepEqual(await fork.locator(".blueprint-item-copy strong").allInnerTexts(), ["ورد القرآن", "النادي"]);
  await noOverflow(friend, "week-fork");
  await friend.screenshot({ path: "test-results/week-fork.png" });
  // The week as it is: each habit on its own days.
  await fork.locator(".blueprint-add").click();
  await friend.locator(".fork-toast").waitFor();
  const added = await demoHabits(friend);
  const by = Object.fromEntries(added.map((h) => [h.title, h.repeat_days]));
  assert.deepEqual(by["ورد القرآن"], ALL);
  assert.deepEqual(by["النادي"], [0, 2]);
  assert.deepEqual(by["درس العربية"], [1, 3]);
  await friendCtx.close();

  // 4. Or one of its days, for tomorrow only (tasks, not habits).
  const otherCtx = await context({ tasks: [], blocks: [], habitLogs: [], reviews: [], goals: [], preferences: [preference], habits: [] });
  const other = await otherCtx.newPage();
  other.setDefaultTimeout(15000);
  other.on("pageerror", (error) => errors.push(error.message));
  await other.clock.install({ time: new Date(`${date}T09:00:00+02:00`) });
  await other.goto(`${baseUrl}/?demo=1${new URL(link).hash}`);
  const fork2 = other.locator(".blueprint-fork");
  await fork2.waitFor();
  await fork2.locator(".blueprint-when-modes button").nth(2).click(); // tomorrow
  await fork2.locator(".blueprint-week-days button").filter({ hasText: "الأحد" }).click();
  assert.match(await fork2.locator(".blueprint-add").innerText(), /الخميس/);
  await fork2.locator(".blueprint-add").click();
  await other.locator(".fork-toast").waitFor();
  const state = await other.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")));
  assert.equal(state.habits.length, 0);
  assert.deepEqual(state.tasks.map((task) => [task.title, task.scheduled_date]).sort(), [["النادي", "2026-11-19"], ["ورد القرآن", "2026-11-19"]], "Sunday's routine, on Thursday");
  await otherCtx.close();

  assert.deepEqual(errors, []);
  console.log("PASS week routine: week by day with counts, grouped by prayer, copy a day, add for a day; share the whole week; friend reads it day by day, adds it as is (own days) or one of its days for tomorrow");
} finally {
  await browser.close();
}
