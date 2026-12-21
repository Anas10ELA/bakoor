// Launch readiness, phase 2 (2026-11-19, first run updated 2026-11-23 for the
// three-screen quick start): the first day built with taps only, one-tap awrad/habits, the completion
// celebration, and the Settings screen. Prayer data is mocked; demo mode
// keeps everything in local storage (nothing reaches Appwrite).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
await mkdir("test-results", { recursive: true });

const timings = { Fajr: "05:00", Sunrise: "06:20", Dhuhr: "11:45", Asr: "14:40", Maghrib: "17:00", Isha: "18:20" };
function respond(url) {
  const request = new URL(url);
  return { code: 200, data: { timings, date: { gregorian: { date: request.pathname.split("/").at(-1) } }, meta: { timezone: "Africa/Cairo", method: { id: Number(request.searchParams.get("method")) } } } };
}
const newcomer = { id: "p2-pref", onboarding_complete: false, display_name: "Test", city: "Cairo", country: "Egypt", timezone: "Africa/Cairo", calculation_method: 5, day_start_time: "04:00", day_end_time: "23:00" };

async function open({ language = "ar", width = 390, preference = newcomer, habits = [], theme = "day" }) {
  const context = await browser.newContext({ viewport: { width, height: 844 }, timezoneId: "Africa/Cairo", locale: language });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: respond(route.request().url()) }));
  await context.addInitScript(({ language, preference, habits, theme }) => {
    if (localStorage.getItem("p2-seed")) return;
    localStorage.setItem("p2-seed", "1");
    localStorage.setItem("bakoor-language", language);
    localStorage.setItem("bakoor-theme", theme);
    localStorage.setItem("bakoor-demo-state-v5", JSON.stringify({ preferences: [preference], tasks: [], blocks: [], habits, habitLogs: [], goals: [], reviews: [] }));
  }, { language, preference, habits, theme });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2026-11-19T05:30:00Z") });
  await page.goto(`${baseUrl}/?demo=1`);
  await page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
  return { context, page, errors };
}
const demo = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5") || "{}"));
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

try {
  for (const language of ["ar", "en"]) {
    // 1. First run: the three-screen quick start (place, day, one intention)
    // builds the first day with taps only, then shows today's proposed path.
    const { context, page, errors } = await open({ language });
    const card = page.locator(".quickstart-card");
    await card.waitFor();
    // Screen 1: the place and today's prayer times, confirmed with one tap.
    await page.waitForFunction(() => !document.querySelector(".quickstart-note .spin"));
    assert.equal(await card.locator(".quickstart-place-fields").count(), 0, "a known place needs no typing");
    await card.locator(".welcome-start").click();
    // Screen 2: wake and sleep length; the day's bounds follow the prayers.
    await card.locator(".welcome-options button", { hasText: "7.5" }).click();
    assert.match(await card.locator(".quickstart-result").innerText(), /\d{2}:\d{2}/);
    await card.locator(".welcome-start").click();
    // Screen 3: one intention, preselected; choosing another replaces it.
    assert.equal(await card.locator('[data-key="quran"]').getAttribute("aria-pressed"), "true", "a wird is suggested");
    await card.locator('[data-key="reading"]').click();
    assert.equal(await card.locator('[data-key="reading"]').getAttribute("aria-pressed"), "true");
    assert.equal(await card.locator('[data-key="quran"]').getAttribute("aria-pressed"), "false");
    assert.equal(await card.locator("input, textarea, select").count(), 0, "no typing on the intention screen");
    assert.equal(await noSideScroll(page), true);
    await page.screenshot({ path: `test-results/launch-phase2-welcome-${language}.png`, fullPage: true });
    await card.locator(".welcome-start").click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5") || "{}").habits?.length === 1);
    const saved = await demo(page);
    assert.deepEqual(saved.habits.map((habit) => habit.title), ["قراءة كتاب"]);
    assert.equal(saved.preferences[0].sleep_duration_minutes, 450);
    assert.equal(saved.preferences[0].onboarding_complete, true);
    assert.equal(saved.preferences.length, 1, "the profile is saved once, not duplicated");
    // The proposal is on screen and already holds the chosen intention.
    await page.locator(".timeline-block").first().waitFor();
    const readingTitle = language === "ar" ? "قراءة كتاب" : "Read a book";
    await page.waitForFunction((title) => document.body.innerText.includes(title), readingTitle);
    assert.equal(await page.locator(".quickstart-card").count(), 0);
    await page.screenshot({ path: `test-results/launch-phase2-first-day-${language}.png`, fullPage: true });
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${language}: first run builds the first day with taps only (place, sleep goal, one intention)`);
  }

  for (const language of ["ar", "en"]) {
    // 2. One-tap library and the completion celebration.
    const done = { ...newcomer, onboarding_complete: true };
    const { context, page, errors } = await open({ language, preference: done });
    await page.locator(".workspace-nav button").nth(2).click();
    const library = page.locator(".habits-empty .habit-library");
    await library.waitFor();
    await library.locator('[data-key="witr"]').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5") || "{}").habits?.some((habit) => habit.title === "الوتر" && habit.preferred_anchor === "after_isha" && habit.unit === "rakahs"));
    await page.locator(".habit-row").first().waitFor();
    // The remaining presets sit behind «Discover», and the added one is gone.
    await page.locator(".habits-discover > .planner-secondary").click();
    await page.locator(".habit-library").last().waitFor();
    assert.equal(await page.locator('.habit-library [data-key="witr"]').count(), 0);
    await page.locator('.habit-library [data-key="quran"]').click();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5") || "{}").habits?.length === 2);
    // Record the full result → celebration on that card.
    const quranCard = page.locator(".habit-row", { hasText: language === "ar" ? "ورد قرآني" : "Quran reading" });
    await quranCard.locator(".habit-check").click();
    await page.locator(".habit-checkin-dialog").waitFor();
    await page.locator(".habit-quick-results button").first().click();
    await page.locator(".habit-checkin-save").click();
    await page.locator(".habit-row.just-completed .habit-celebrate").waitFor();
    await page.screenshot({ path: `test-results/launch-phase2-celebrate-${language}.png`, fullPage: false });
    await page.waitForFunction(() => !document.querySelector(".habit-celebrate"), null, { timeout: 6000 });
    assert.equal(await noSideScroll(page), true);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${language}: presets add with one tap in their prayer period; reaching the target shows a short celebration`);
  }

  for (const [language, width, theme] of [["ar", 390, "day"], ["en", 1440, "night"], ["ar", 320, "night"]]) {
    // 3. Settings: every control works.
    const done = { ...newcomer, onboarding_complete: true };
    const { context, page, errors } = await open({ language, width, preference: done, theme });
    await page.locator(".settings-open").click();
    await page.locator(".settings-main").waitFor();
    assert.equal(await noSideScroll(page), true, `no side scroll at ${width}`);
    await page.screenshot({ path: `test-results/launch-phase2-settings-${language}-${width}-${theme}.png`, fullPage: true });
    // Theme
    await page.locator('section[aria-labelledby="settings-appearance"]').locator("select").selectOption("night");
    await page.waitForFunction(() => localStorage.getItem("bakoor-theme") === "night");
    // Evening reminder switch
    const evening = page.locator(".settings-switch").first();
    const before = await evening.getAttribute("aria-checked");
    await evening.click();
    await page.waitForFunction((value) => document.querySelector(".settings-switch")?.getAttribute("aria-checked") !== value, before);
    // Asr school from Settings
    await page.locator('section[aria-labelledby="settings-prayer"]').locator("select").first().selectOption("1");
    await page.waitForFunction(() => localStorage.getItem("bakoor-asr-school-v1") === "1");
    // Edit location goes to the profile
    await page.locator('section[aria-labelledby="settings-prayer"]').locator(".planner-secondary").first().click();
    await page.locator(".fingerprint-builder").waitFor();
    // Language switch last (changes every label)
    await page.locator(".settings-open").click();
    const other = language === "ar" ? "en" : "ar";
    await page.locator(".settings-segment button").nth(other === "ar" ? 0 : 1).click();
    await page.waitForFunction((lang) => document.documentElement.lang === lang, other);
    assert.equal(await noSideScroll(page), true);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${language} ${width}px ${theme}: settings change theme, reminder, Asr school and language; location opens the profile`);
  }
} finally {
  await browser.close();
}
