// International time in the real UI (2026-11-18): a device on London time
// planning for Makkah, and a high-latitude summer day in Oslo. Prayer data is
// mocked; nothing is written to Appwrite (demo mode, local storage only).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
await mkdir("test-results", { recursive: true });

const makkahTimings = { Fajr: "05:12", Sunrise: "06:30", Dhuhr: "12:10", Asr: "15:20", Maghrib: "17:45", Isha: "19:15" };
// Oslo, 21 June 2026, no high-latitude adjustment (provider response shape).
const osloNoRule = { Fajr: "01:19", Sunrise: "03:54", Dhuhr: "13:19", Asr: "18:00", Sunset: "22:44", Maghrib: "22:44", Isha: "01:19" };
const osloMiddle = { Fajr: "01:05", Sunrise: "03:54", Dhuhr: "13:19", Asr: "18:00", Sunset: "22:44", Maghrib: "22:44", Isha: "23:55" };
const rules = { 0: "NONE", 1: "MIDDLE_OF_THE_NIGHT", 2: "ONE_SEVENTH", 3: "ANGLE_BASED" };

function respond(url, timezone, timings) {
  const request = new URL(url);
  const rule = request.searchParams.get("latitudeAdjustmentMethod") ?? "3";
  return { code: 200, data: { timings, date: { gregorian: { date: request.pathname.split("/").at(-1) } }, meta: { timezone, method: { id: Number(request.searchParams.get("method")) }, latitudeAdjustmentMethod: rules[rule] } } };
}

async function openDemo({ language, timezoneId, now, preference, prayers }) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId, locale: language });
  const requested = [];
  await context.route("https://api.aladhan.com/**", (route) => {
    requested.push(route.request().url());
    return route.fulfill({ json: prayers(route.request().url()) });
  });
  await context.addInitScript(({ language, preference }) => {
    if (localStorage.getItem("tz-seed")) return;
    localStorage.setItem("tz-seed", "1");
    localStorage.setItem("bakoor-language", language);
    localStorage.setItem("bakoor-theme", "day");
    localStorage.setItem("bakoor-demo-state-v5", JSON.stringify({ preferences: [preference], tasks: [], blocks: [], habits: [], habitLogs: [], goals: [], reviews: [] }));
  }, { language, preference });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: now });
  await page.goto(`${baseUrl}/?demo=1`);
  await page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
  return { context, page, requested, errors };
}

const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

try {
  for (const language of ["ar", "en"]) {
    // 21:30 in London is 00:30 on the 19th in Makkah.
    const { context, page, requested, errors } = await openDemo({
      language,
      timezoneId: "Europe/London",
      now: new Date("2026-11-18T21:30:00Z"),
      preference: { id: "tz-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Makkah", country: "Saudi Arabia", timezone: "Europe/London", calculation_method: 4 },
      prayers: (url) => respond(url, "Asia/Riyadh", makkahTimings),
    });
    await page.locator('.prayer-clock-notice[data-notice="zone"]').waitFor();
    // The plan follows Makkah's date and clock, not London's.
    await page.waitForFunction(() => document.querySelector(".now-period-meta time")?.textContent);
    const shown = await page.locator(".now-period-meta time").innerText();
    assert.ok(/00:30|٠٠:٣٠/.test(shown), `Now shows Makkah time, got ${shown}`);
    assert.ok(requested.some((url) => url.includes("/19-11-2026?")), "today's prayer times are Makkah's 19 November");
    assert.equal(await page.evaluate(() => localStorage.getItem("bakoor-city-zone-v1")?.includes("Asia/Riyadh")), true);
    await page.locator('[data-view="planner"]').click();
    // A different device clock no longer blocks planning.
    assert.equal(await page.locator('.prayer-data-status[role="alert"]').count(), 0);
    assert.equal(await noOverflow(page), true);
    await page.screenshot({ path: `test-results/timezones-makkah-${language}.png`, fullPage: true });
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${language}: device on London time plans Makkah's day on Makkah's clock with a notice, no block`);
  }

  for (const language of ["ar", "en"]) {
    // Oslo in midsummer with no adjustment: Fajr and Isha cannot be calculated.
    const { context, page, requested, errors } = await openDemo({
      language,
      timezoneId: "Europe/Oslo",
      now: new Date("2026-06-21T08:00:00Z"),
      preference: { id: "oslo-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Oslo", country: "Norway", timezone: "Europe/Oslo", calculation_method: 3 },
      prayers: (url) => respond(url, "Europe/Oslo", new URL(url).searchParams.get("latitudeAdjustmentMethod") === "1" ? osloMiddle : osloNoRule),
    });
    await page.evaluate(() => localStorage.setItem("bakoor-latitude-rule-v1", "0"));
    await page.reload();
    await page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
    await page.locator('.prayer-clock-notice[data-notice="latitude"]').waitFor();
    assert.ok(requested.some((url) => url.includes("latitudeAdjustmentMethod=0")));
    await page.locator('[data-view="planner"]').click();
    await page.locator(".setup-disclosure > summary").click();
    const preview = await page.locator(".prayer-preview-row time").allInnerTexts();
    assert.ok(!preview.includes("01:19"), `no invented Fajr/Isha in ${preview.join(",")}`);
    assert.ok(!preview.includes("00:00"), "no prayer drawn at midnight");
    // Choosing "middle of the night" in the profile asks the provider for it.
    await page.locator('.prayer-clock-notice[data-notice="latitude"] button').click();
    const rule = page.locator(".fingerprint-form select").nth(1);
    await rule.selectOption("1");
    assert.equal(await page.evaluate(() => localStorage.getItem("bakoor-latitude-rule-v1")), "1");
    // The choice is saved to the account (demo account state here).
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5") || "{}").preferences?.[0]?.latitude_adjustment_method === 1);
    await page.locator('[data-view="planner"]').click();
    await page.waitForFunction(() => !document.querySelector('.prayer-clock-notice[data-notice="latitude"]'));
    assert.ok(requested.some((url) => url.includes("latitudeAdjustmentMethod=1")));
    assert.equal(await noOverflow(page), true);
    await page.screenshot({ path: `test-results/timezones-oslo-${language}.png`, fullPage: true });
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${language}: Oslo midsummer without a rule leaves Fajr/Isha out and says so; choosing a rule re-requests the times and saves it to the account`);
  }

  // Another device: the account's rule wins over this device's older copy.
  {
    const { context, page, requested, errors } = await openDemo({
      language: "en",
      timezoneId: "Europe/Oslo",
      now: new Date("2026-06-21T08:00:00Z"),
      preference: { id: "oslo-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Oslo", country: "Norway", timezone: "Europe/Oslo", calculation_method: 3, latitude_adjustment_method: 1 },
      prayers: (url) => respond(url, "Europe/Oslo", new URL(url).searchParams.get("latitudeAdjustmentMethod") === "1" ? osloMiddle : osloNoRule),
    });
    await page.evaluate(() => localStorage.setItem("bakoor-latitude-rule-v1", "0"));
    await page.reload();
    await page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
    await page.waitForFunction(() => localStorage.getItem("bakoor-latitude-rule-v1") === "1");
    assert.ok(requested.length > 0 && requested.every((url) => url.includes("latitudeAdjustmentMethod=1")), requested.join(" "));
    assert.equal(await page.locator('.prayer-clock-notice[data-notice="latitude"]').count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
    console.log("PASS account rule wins over an older device copy, and the device copy follows it");
  }
} finally {
  await browser.close();
}
