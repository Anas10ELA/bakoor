import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";
import { mockAppwrite } from "./appwriteMock.mjs";

// «زيد» (2026-11-27): a coach that builds one habit by talking and books it
// after a yes. Demo: fixed questions, no AI. Signed in: each answer is one
// AI call; on Appwrite there is none yet, so the signed-in part checks the
// clear refusal. The app — not the model — books.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const date = "2026-11-18";
const preference = { id: "zaid-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", timezone: "Africa/Cairo", calculation_method: 5 };
await mkdir("test-results", { recursive: true });

const noOverflow = (page, name) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth).then((ok) => assert.ok(ok, `${name}: sideways scroll`));
const zaidSays = (page) => page.locator(".zaid-bubble.from-zaid:not(.is-typing)").last().innerText();
async function tapChip(page, index = 0) {
  const before = await page.locator(".zaid-bubble.from-zaid:not(.is-typing)").count();
  await page.locator(".zaid-chips button").nth(index).click();
  await page.waitForFunction((n) => document.querySelectorAll(".zaid-bubble.from-zaid:not(.is-typing)").length > n || document.querySelector(".zaid-habit"), before);
}

try {
  // 0. Off by default in this release: no entry, «+ عادة جديدة» opens the form.
  {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: "ar" });
    await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
    const page = await context.newPage();
    await page.clock.install({ time: new Date(`${date}T09:00:00+02:00`) });
    await page.goto(`${baseUrl}/?demo=1`);
    await page.locator('[data-view="habits"]').click();
    await page.locator(".habits-add").click();
    assert.equal(await page.locator(".zaid-entry, .zaid-sheet").count(), 0, "Zaid is off until the next update");
    await context.close();
  }

  // 1. The demo: fixed questions, booking, undo, booking again.
  for (const language of ["ar", "en"]) {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, timezoneId: "Africa/Cairo", locale: language });
    await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
    let llmCalls = 0;
    await context.route(/integration-endpoints/, (route) => { llmCalls += 1; return route.fulfill({ status: 500, json: {} }); });
    await context.addInitScript(({ language, preference }) => {
      if (localStorage.getItem("zaid-seed")) return;
      localStorage.setItem("zaid-seed", "1");
      localStorage.setItem("bakoor-zaid-preview", "1");
      localStorage.setItem("bakoor-language", language);
      localStorage.setItem("bakoor-theme", "day");
      localStorage.setItem("bakoor-demo-state-v5", JSON.stringify({ tasks: [], blocks: [], habits: [], habitLogs: [], reviews: [], goals: [], preferences: [preference] }));
    }, { language, preference });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.clock.install({ time: new Date(`${date}T09:00:00+02:00`) });
    await page.goto(`${baseUrl}/?demo=1`);
    await page.locator('[data-view="habits"]').click();
    await page.locator(".zaid-entry").click();
    await page.locator(".zaid-sheet").waitFor();
    assert.equal(await page.locator(".zaid-chips button").count(), 3);
    await page.screenshot({ path: `test-results/zaid-open-${language}.png` });
    await tapChip(page, 0); // walk 10 minutes
    assert.match(await zaidSays(page), language === "ar" ? /العصر/ : /Asr/);
    await tapChip(page, 0); // after Asr
    await tapChip(page, 0); // yes, the small version
    await tapChip(page, 0); // a cup of tea
    await page.locator(".zaid-habit").waitFor();
    assert.match(await page.locator(".zaid-anchor").innerText(), language === "ar" ? /بعد العصر/ : /Asr/i);
    await noOverflow(page, `zaid-card-${language}`);
    await page.screenshot({ path: `test-results/zaid-card-${language}.png` });
    await page.locator(".zaid-book").click();
    await page.locator(".zaid-habit.is-booked").waitFor();
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).habits);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).habits.length === 1);
    const habit = (await saved())[0];
    assert.equal(habit.preferred_anchor, "after_asr");
    assert.equal(habit.duration_minutes, 10);
    assert.ok(habit.prep_step && habit.identity && habit.reward_note, "Zaid's answers are kept with the habit");
    await page.screenshot({ path: `test-results/zaid-booked-${language}.png` });
    // Undo, then book again with a typed yes.
    await page.locator(".zaid-undo").click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).habits.length === 0);
    await page.locator(".zaid-input input").fill(language === "ar" ? "نعم" : "yes");
    await page.locator(".zaid-input button").click();
    await page.locator(".zaid-habit.is-booked").waitFor();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).habits.length === 1);
    await page.locator(".zaid-sheet .zaid-head button").last().click();
    await page.locator(".habit-row").first().waitFor();
    assert.equal(llmCalls, 0, "the demo never calls the AI");
    assert.deepEqual(errors, []);
    await context.close();
  }

  // 2. Signed in: the website runs on Appwrite now (Base44, and its InvokeLLM,
  // were dropped on 2026-12-13), and Zaid has no AI there yet
  // (accountClient.js: ZAID_UNAVAILABLE). Even with the preview switched on,
  // a message gets a clear error, nothing is booked, and nothing is sent
  // anywhere but the account's own Appwrite calls.
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: "ar" });
  const cloud = await mockAppwrite(context, {
    user: { id: "zaid-user", email: "zaid-test@example.invalid", full_name: "Zaid Tester", created_date: "2026-10-01T08:00:00Z" },
    records: { UserPreference: [preference] },
  });
  const outside = [];
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (!["127.0.0.1", "localhost", "fra.cloud.appwrite.io", "api.aladhan.com"].includes(url.hostname)) outside.push(url.hostname);
  });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript(() => {
    if (localStorage.getItem("zaid-seed")) return;
    localStorage.setItem("zaid-seed", "1");
    localStorage.setItem("bakoor-zaid-preview", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date(`${date}T09:00:00+02:00`) });
  await page.goto(baseUrl);
  await page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
  await page.locator('[data-view="habits"]').click();
  await page.locator(".zaid-entry").click();
  await page.locator(".zaid-input input").fill("أريد المشي 10 دقائق يومياً");
  await page.locator(".zaid-input button").click();
  await page.locator(".zaid-sheet .gap-sheet-error").waitFor();
  assert.equal(cloud.created("Habit").length, 0, "nothing booked");
  assert.deepEqual(outside, [], "no AI service or other site is called");
  await noOverflow(page, "zaid-signed-in");
  assert.deepEqual(errors, []);
  await context.close();
  console.log("PASS zaid: demo walks and books without AI (ar, en), undo and typed yes; signed in on Appwrite, Zaid has no AI yet: a clear error, nothing booked, nothing sent elsewhere");
} finally {
  await browser.close();
}
