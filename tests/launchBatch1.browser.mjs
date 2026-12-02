import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { prayerFixture } from "./prayerFixture.mjs";

// Launch batch 1 (2026-12-02), with a mocked account (no real sign-in):
// 1. what a visitor built in the demo on this device is offered once after
//    sign-in, and «انقلها إلى حسابي» creates exactly it (habits, tasks, blocks
//    re-linked to their task), never the demo's samples, never twice — also
//    after a failure halfway and a retry; «لا، ابدأ من جديد» creates nothing;
// 2. «احذف حسابي» (accounts only) sends one request once «أفهم» is ticked.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const TODAY = "2026-12-02";
const preference = { id: "b1-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", calculation_method: 5 };
const demoState = {
  habits: [
    { id: "habit-quran", title: "ورد قرآني", amount: 20, unit: "minutes", minimum_amount: 5, minimum_unit: "minutes", active: true },
    { id: "u-h1", title: "مشي 10 دقائق", category: "health", amount: 10, unit: "minutes", duration_minutes: 10, minimum_amount: 2, minimum_unit: "minutes", minimum_duration_minutes: 2, preferred_anchor: "after_asr", repeat_days: [0, 1, 2, 3, 4, 5, 6], active: true, completed_today: true, completion_count: 4 },
  ],
  tasks: [
    { id: "task-gym", title: "الذهاب إلى النادي", status: "planned", scheduled_date: TODAY, duration_minutes: 120 },
    { id: "u-t1", title: "جلسة عمل عميقة", status: "planned", category: "work", scheduled_date: TODAY, duration_minutes: 90 },
    { id: "u-t2", title: "مهمة أمس", status: "planned", scheduled_date: "2026-12-01", duration_minutes: 20 },
  ],
  blocks: [
    { id: "u-b1", title: "مكالمة الفريق", block_type: "fixed", start_time: "10:00", end_time: "10:30", duration_minutes: 30, scheduled_date: TODAY, generated_by: "user", linked_task_id: "u-t1", linked_task_title: "جلسة عمل عميقة", relative_offset_minutes: 60 },
  ],
  habitLogs: [], goals: [], reviews: [], preferences: [],
};

async function open({ failFirstTask = false } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo", locale: "ar" });
  const posts = [];
  let taskFailures = failFirstTask ? 1 : 0;
  let next = 0;
  await context.route("https://base44.app/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204 });
    const url = new URL(request.url());
    if (url.pathname.endsWith("/User/me")) return route.fulfill({ json: { id: "b1-user", email: "b1@example.invalid", full_name: "B1 Tester", created_date: "2026-10-01T08:00:00Z" } });
    const entity = url.pathname.split("/").filter(Boolean).find((part, index, parts) => parts[index - 1] === "entities");
    if (request.method() === "POST" && entity && entity !== "DayPlan") {
      if (entity === "Task" && taskFailures > 0) { taskFailures -= 1; return route.fulfill({ status: 500, json: { message: "test outage" } }); }
      const body = request.postDataJSON();
      const record = { id: `acc-${++next}`, ...body, created_date: new Date().toISOString() };
      posts.push({ entity, body, id: record.id });
      return route.fulfill({ json: record });
    }
    if (request.method() !== "GET") return route.fulfill({ json: {} });
    return route.fulfill({ json: url.pathname.endsWith("/UserPreference") ? [preference] : [] });
  });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript((state) => {
    if (localStorage.getItem("b1-seed")) return;
    localStorage.setItem("b1-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
    localStorage.setItem("base44_access_token", "fake-local-test-token");
    localStorage.setItem("bakoor-demo-state-v5", JSON.stringify(state));
  }, demoState);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date(`${TODAY}T09:00:00+02:00`) });
  await page.goto(baseUrl);
  return { context, page, posts, errors };
}

try {
  // 1a. Offered, carried exactly, once.
  {
    const { context, page, posts, errors } = await open();
    const sheet = page.locator(".demo-carry-sheet");
    await sheet.waitFor();
    const lead = await sheet.locator("header p").innerText();
    assert.match(lead, /عادات: 1/);
    assert.match(lead, /مهام: 1/, "yesterday's task and the sample stay behind");
    assert.match(lead, /أوقات محجوزة: 1/);
    assert.deepEqual(await sheet.locator(".demo-carry-list li").allInnerTexts(), ["مشي 10 دقائق", "جلسة عمل عميقة", "مكالمة الفريق"]);
    await page.waitForTimeout(600); // the sheet's entrance
    assert.ok(await sheet.isVisible());
    await page.screenshot({ path: "test-results/launch-b1-carry.png" });
    await sheet.locator(".demo-carry-actions .planner-primary").click();
    await sheet.locator("h2").filter({ hasText: "صارت في حسابك" }).waitFor();
    assert.deepEqual(posts.map((post) => post.entity), ["Habit", "Task", "TimeBlock"]);
    for (const post of posts) assert.equal("id" in post.body || "created_date" in post.body, false, `${post.entity}: no demo id or date`);
    const habit = posts[0].body;
    assert.equal(habit.title, "مشي 10 دقائق");
    assert.equal(habit.preferred_anchor, "after_asr");
    assert.equal(habit.completion_count, 0);
    const task = posts.find((post) => post.entity === "Task");
    assert.equal(posts.find((post) => post.entity === "TimeBlock").body.linked_task_id, task.id, "the block follows its task's new id");
    const stored = await page.evaluate(() => ({ flag: localStorage.getItem("bakoor-demo-carry-v1:b1-user"), demo: localStorage.getItem("bakoor-demo-state-v5") }));
    assert.deepEqual(stored, { flag: "done", demo: null }, "carried: the demo starts fresh");
    await sheet.locator(".planner-primary").click();
    assert.equal(await page.locator(".demo-carry-sheet").count(), 0);
    await page.reload();
    await page.locator("nav.workspace-nav").waitFor();
    await page.waitForTimeout(1200);
    assert.equal(await page.locator(".demo-carry-sheet").count(), 0, "asked once");
    assert.equal(posts.length, 3);
    assert.deepEqual(errors, []);
    await context.close();
  }

  // 1b. «لا، ابدأ من جديد»: nothing created, not asked again, the demo keeps its work.
  {
    const { context, page, posts } = await open();
    await page.locator(".demo-carry-sheet").waitFor();
    await page.locator(".demo-carry-actions .planner-secondary").click();
    assert.equal(await page.locator(".demo-carry-sheet").count(), 0);
    const stored = await page.evaluate(() => ({ flag: localStorage.getItem("bakoor-demo-carry-v1:b1-user"), demo: Boolean(localStorage.getItem("bakoor-demo-state-v5")) }));
    assert.deepEqual(stored, { flag: "declined", demo: true });
    await page.reload();
    await page.locator("nav.workspace-nav").waitFor();
    await page.waitForTimeout(1200);
    assert.equal(await page.locator(".demo-carry-sheet").count(), 0);
    assert.equal(posts.length, 0);
    await context.close();
  }

  // 1c. A failure halfway: what arrived stays, a retry finishes without doubling.
  {
    const { context, page, posts } = await open({ failFirstTask: true });
    const sheet = page.locator(".demo-carry-sheet");
    await sheet.waitFor();
    await sheet.locator(".demo-carry-actions .planner-primary").click();
    await sheet.locator(".gap-sheet-error").waitFor();
    assert.match(await sheet.locator(".gap-sheet-error").innerText(), /توقف النقل قبل أن يكتمل/);
    assert.equal(await sheet.locator(".demo-carry-actions .planner-primary").innerText(), "أعد المحاولة");
    assert.deepEqual(posts.map((post) => post.entity), ["Habit"]);
    await sheet.locator(".demo-carry-actions .planner-primary").click();
    await sheet.locator("h2").filter({ hasText: "صارت في حسابك" }).waitFor();
    assert.deepEqual(posts.map((post) => post.entity), ["Habit", "Task", "TimeBlock"], "the habit is not created twice");
    await context.close();
  }

  // 2. «احذف حسابي».
  {
    const { context, page, posts } = await open();
    await page.locator(".demo-carry-sheet").waitFor();
    await page.locator(".demo-carry-actions .planner-secondary").click();
    await page.locator('nav.workspace-nav [data-view="settings"]').click();
    await page.locator(".settings-delete-account").click();
    const sheet = page.locator(".account-delete-sheet");
    await sheet.waitFor();
    const send = sheet.locator(".account-delete-send");
    assert.equal(await send.isDisabled(), true, "not before «أفهم أن الحذف نهائي»");
    await sheet.locator(".account-delete-confirm").click();
    assert.equal(await send.isDisabled(), false);
    await page.waitForTimeout(400);
    await page.screenshot({ path: "test-results/launch-b1-delete.png" });
    await send.click();
    await sheet.locator(".note-sheet-done").waitFor();
    const request = posts.filter((post) => post.entity === "Feedback");
    assert.equal(request.length, 1);
    assert.equal(request[0].body.screen, "account-delete");
    assert.equal(request[0].body.category, "other");
    assert.match(request[0].body.message, /طلب حذف الحساب/);
    assert.equal(posts.filter((post) => post.entity !== "Feedback").length, 0, "nothing else is touched");
    assert.equal(await sheet.locator(".planner-primary").filter({ hasText: "سجّل الخروج" }).count(), 1);
    await context.close();
  }

  // The demo has no account: no «احذف حسابي», and no carry-over sheet.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo", locale: "ar" });
    await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
    const page = await context.newPage();
    await page.goto(`${baseUrl}/?demo=1`);
    await page.locator("nav.workspace-nav").waitFor();
    await page.locator('nav.workspace-nav [data-view="settings"]').click();
    await page.locator("#settings-account").waitFor();
    assert.equal(await page.locator(".settings-delete-account").count(), 0);
    assert.equal(await page.locator(".demo-carry-sheet").count(), 0);
    await context.close();
  }
  console.log("PASS launchBatch1: the demo's own work is offered once and carried exactly (not the samples, not yesterday, the block re-linked), declining creates nothing, a retry after a failure does not double; «احذف حسابي» sends one request only after «أفهم», and not in the demo");
} finally {
  await browser.close();
}
