import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";

// «زيد» (2026-11-27): a coach that builds one habit by talking and books it
// after a yes. Demo: fixed questions, no AI. Signed in: each answer is one
// Base44 InvokeLLM call (mocked here); the app — not the model — books.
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

  // 2. Signed in: answers come from InvokeLLM; only the person's yes books.
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: "ar" });
  const prompts = [];
  const created = [];
  const answers = [
    { reply: "جميل! ما رأيك بعد العصر مباشرة؟ عندك أكثر من ساعتين قبل المغرب.", chips: ["بعد العصر", "بعد المغرب"], stage: "cue", draft: { title: "المشي 10 دقائق", category: "health", amount: 10, unit: "دقيقة", duration_minutes: 10 } },
    "garbage",
    { reply: "اتفقنا: المشي 10 دقائق بعد العصر، وأقله لبس الحذاء. أحجزها في يومك؟", chips: ["نعم، احجزها", "عدّل الوقت"], stage: "done", draft: { preferred_anchor: "after_asr", minimum_duration_minutes: 5, prep_step: "الحذاء عند الباب", identity: "أنت شخص يتحرك كل يوم", reward_note: "كوب شاي" } },
  ];
  await context.route("https://base44.app/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204 });
    const url = new URL(request.url());
    if (url.pathname.endsWith("/User/me")) return route.fulfill({ json: { id: "zaid-user", email: "zaid-test@example.invalid", full_name: "Zaid Tester", created_date: "2026-10-01T08:00:00Z" } });
    if (url.pathname.includes("/integration-endpoints/Core/InvokeLLM")) {
      const body = request.postDataJSON();
      prompts.push(body);
      const answer = answers.shift();
      return answer === "garbage" ? route.fulfill({ json: { nonsense: true } }) : route.fulfill({ json: answer });
    }
    if (url.pathname.endsWith("/entities/Habit") && request.method() === "POST") {
      const body = request.postDataJSON();
      created.push(body);
      return route.fulfill({ json: { id: `habit-${created.length}`, ...body } });
    }
    if (request.method() !== "GET") return route.fulfill({ json: {} });
    return route.fulfill({ json: url.pathname.endsWith("/UserPreference") ? [preference] : [] });
  });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript(() => {
    if (localStorage.getItem("zaid-seed")) return;
    localStorage.setItem("zaid-seed", "1");
    localStorage.setItem("bakoor-zaid-preview", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
    localStorage.setItem("base44_access_token", "fake-local-test-token");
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
  await page.waitForFunction(() => document.querySelectorAll(".zaid-bubble.from-zaid:not(.is-typing)").length === 2);
  assert.equal(prompts.length, 1);
  assert.equal(prompts[0].model, "gemini_3_flash");
  assert.ok(prompts[0].response_json_schema?.properties?.reply, "structured answer requested");
  assert.match(prompts[0].prompt, /أريد المشي 10 دقائق يومياً/);
  assert.match(prompts[0].prompt, /after_asr/, "prayer windows are in the context");
  assert.doesNotMatch(prompts[0].prompt, /zaid-test@example\.invalid|Zaid Tester/, "no e-mail or account name goes to the AI");
  // An unreadable answer: an error with «أعد المحاولة», nothing booked.
  await page.locator(".zaid-chips button").first().click();
  await page.locator(".zaid-sheet .gap-sheet-error").waitFor();
  assert.equal(created.length, 0);
  await page.locator(".zaid-sheet .gap-sheet-error button").click();
  await page.locator(".zaid-habit").waitFor();
  assert.equal(created.length, 0, "the model saying «done» books nothing");
  assert.equal(await page.locator(".zaid-bubble.from-me").count(), 2, "retry does not repeat the message");
  await page.locator(".zaid-book").click();
  await page.locator(".zaid-habit.is-booked").waitFor();
  assert.equal(created.length, 1);
  assert.equal(created[0].preferred_anchor, "after_asr");
  assert.equal(created[0].title, "المشي 10 دقائق");
  assert.equal(created[0].identity, "أنت شخص يتحرك كل يوم");
  assert.equal(prompts.length, 3, "booking itself needs no AI call");
  await noOverflow(page, "zaid-signed-in");
  assert.deepEqual(errors, []);
  await context.close();
  console.log("PASS zaid: demo walks and books without AI (ar, en), undo and typed yes; signed-in answers via InvokeLLM with prayer context and no e-mail, bad answer retried, only the person's yes books");
} finally {
  await browser.close();
}
