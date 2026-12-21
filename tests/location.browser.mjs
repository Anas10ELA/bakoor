// Device location for prayer times (2026-11-18): the person allows location,
// refuses it, or travels with it allowed. Prayer data is mocked; demo mode
// keeps everything in local storage (nothing reaches Appwrite).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

// App shell (2026-11-26): three tabs; sleep and the day profile open from
// Settings, and time fields are wheel pickers («اكتب الوقت» types a value).
const openFromSettings = async (page, index) => {
  await page.locator(".settings-open").click();
  await page.locator(".settings-link").nth(index).click();
};
const openSleep = (page) => openFromSettings(page, 0);
const openProfile = (page) => openFromSettings(page, 1);
const timeValue = (field) => field.getAttribute("data-value");
async function setTime(page, field, value) {
  await field.click();
  await page.locator(".time-type-toggle").click();
  await page.locator(".time-typing input").fill(value);
  await page.locator(".time-done").click();
}

const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
await mkdir("test-results", { recursive: true });

const zones = [[21.42, 39.83, "Asia/Riyadh"], [51.51, -0.13, "Europe/London"], [30.04, 31.24, "Africa/Cairo"]];
const timings = { Fajr: "05:12", Sunrise: "06:30", Dhuhr: "12:10", Asr: "15:20", Maghrib: "17:45", Isha: "19:15" };
function respond(url) {
  const request = new URL(url);
  const lat = Number(request.searchParams.get("latitude"));
  const lng = Number(request.searchParams.get("longitude"));
  const zone = request.pathname.includes("/timingsByCity/") ? "Africa/Cairo" : zones.find(([a, b]) => Math.abs(a - lat) < 0.02 && Math.abs(b - lng) < 0.02)?.[2] || "UTC";
  const meta = { timezone: zone, method: { id: Number(request.searchParams.get("method")) } };
  if (!request.pathname.includes("/timingsByCity/")) Object.assign(meta, { latitude: lat, longitude: lng });
  return { code: 200, data: { timings, date: { gregorian: { date: request.pathname.split("/").at(-1) } }, meta } };
}
const basePreference = { id: "loc-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", timezone: "Africa/Cairo", calculation_method: 4 };

async function open({ language = "ar", permissions = [], geolocation, preference = basePreference }) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo", locale: language, permissions, ...(geolocation ? { geolocation } : {}) });
  const requested = [];
  await context.route("https://api.aladhan.com/**", (route) => { requested.push(route.request().url()); return route.fulfill({ json: respond(route.request().url()) }); });
  await context.addInitScript(({ language, preference }) => {
    if (localStorage.getItem("loc-seed")) return;
    localStorage.setItem("loc-seed", "1");
    localStorage.setItem("bakoor-language", language);
    localStorage.setItem("bakoor-theme", "day");
    localStorage.setItem("bakoor-demo-state-v5", JSON.stringify({ preferences: [preference], tasks: [], blocks: [], habits: [], habitLogs: [], goals: [], reviews: [] }));
  }, { language, preference });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2026-11-18T07:00:00Z") });
  await page.goto(`${baseUrl}/?demo=1`);
  await page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
  return { context, page, requested, errors };
}
const savedPreference = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5") || "{}").preferences?.[0]);
async function saveFingerprint(page) {
  for (let step = 1; step < 4; step += 1) await page.locator(".fingerprint-actions .planner-primary").click();
  await page.locator(".fingerprint-actions .planner-primary").click();
}

try {
  for (const language of ["ar", "en"]) {
    // Allowed: the device is in Makkah; times and zone come from coordinates.
    const { context, page, requested, errors } = await open({ language, permissions: ["geolocation"], geolocation: { latitude: 21.42251, longitude: 39.82621 } });
    await openProfile(page);
    await page.locator(".fingerprint-location").waitFor();
    await page.locator(".fingerprint-location-actions .planner-primary").click();
    await page.locator('.fingerprint-location-status[role="status"]').waitFor();
    assert.equal(await page.locator(".fingerprint-location-status small").innerText(), "21.42, 39.83");
    assert.equal(await page.locator(".fingerprint-field-grid input:not([type])").count(), 0, "city fields are hidden while the location is used");
    await page.screenshot({ path: `test-results/location-allowed-${language}.png`, fullPage: true });
    await saveFingerprint(page);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5") || "{}").preferences?.[0]?.location_source === "gps");
    const saved = await savedPreference(page);
    assert.equal(saved.latitude, 21.42);
    assert.equal(saved.longitude, 39.83);
    await page.waitForFunction(() => document.querySelector('.location-pill[data-source="gps"]'));
    await page.waitForFunction(() => localStorage.getItem("bakoor-city-zone-v1")?.includes("Asia/Riyadh"));
    assert.ok(requested.some((url) => url.includes("/v1/timings/") && url.includes("latitude=21.42") && url.includes("longitude=39.83")), requested.join(" "));
    // The device is on Cairo time and Makkah is an hour ahead: told, not blocked.
    await page.locator('[data-view="planner"]').click();
    await page.locator('.prayer-clock-notice[data-notice="zone"]').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${language}: allowed location gives rounded coordinates, coordinate prayer times and the city's zone`);
  }

  for (const language of ["ar", "en"]) {
    // Refused: a clear message, the typed city stays in use.
    const { context, page, requested, errors } = await open({ language, permissions: [] });
    await openProfile(page);
    await page.locator(".fingerprint-location-actions .planner-primary").click();
    await page.locator('.fingerprint-location [role="alert"]').waitFor();
    assert.equal(await page.locator(".fingerprint-field-grid input:not([type])").count(), 2, "city and country can be typed");
    await page.screenshot({ path: `test-results/location-denied-${language}.png`, fullPage: true });
    assert.equal((await savedPreference(page)).location_source, undefined);
    assert.ok(requested.every((url) => url.includes("/timingsByCity/")));
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${language}: refused location explains itself and keeps manual entry`);
  }

  // Travel: location allowed earlier (Cairo), now the device is in London.
  {
    const { context, page, requested, errors } = await open({ language: "en", permissions: ["geolocation"], geolocation: { latitude: 51.5074, longitude: -0.1278 }, preference: { ...basePreference, location_source: "gps", latitude: 30.04, longitude: 31.24 } });
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5") || "{}").preferences?.[0]?.latitude === 51.51);
    await page.waitForFunction(() => localStorage.getItem("bakoor-city-zone-v1")?.includes("Europe/London"));
    assert.ok(requested.some((url) => url.includes("latitude=51.51")));
    assert.deepEqual(errors, []);
    await context.close();
    console.log("PASS travel with location allowed updates the saved location without a new prompt");
  }
  // Travel across town does not change anything.
  {
    const { context, page, errors } = await open({ language: "en", permissions: ["geolocation"], geolocation: { latitude: 30.06, longitude: 31.33 }, preference: { ...basePreference, location_source: "gps", latitude: 30.04, longitude: 31.24 } });
    await page.waitForTimeout(1500);
    assert.equal((await savedPreference(page)).latitude, 30.04);
    assert.deepEqual(errors, []);
    await context.close();
    console.log("PASS a move within the same city keeps the saved location");
  }
} finally {
  await browser.close();
}
