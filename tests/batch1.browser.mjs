import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";

// AUDIT.md batch 1 (2026-11-29):
// A-18 — a typed city is never lost: «احفظ الموقع» saves it at once, and
//        leaving «بصمة يومك» (header button or bottom tabs) with it unsaved asks.
// A-02 — sign-out removes the account's unsent changes, focus session and city
//        from the device, asking first when there are unsent changes.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const date = "2026-11-18";
const USER = "b1-user";
const SCOPE = encodeURIComponent(`6a578ee7ef5ff0c842e34f57:user:${USER}`);
await mkdir("test-results", { recursive: true });

try {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: "ar" });
  let preference = { id: "b1-pref", onboarding_complete: true, display_name: "أنس", day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", location_source: "manual", calculation_method: 5, timezone: "Africa/Cairo" };
  const writes = [];
  const prayerCities = [];
  await ctx.route("https://base44.app/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204 });
    const url = new URL(request.url());
    if (url.pathname.includes("/auth/logout")) return route.abort();
    if (url.pathname.endsWith("/User/me")) return route.fulfill({ json: { id: USER, email: "b1@example.invalid", full_name: "B1", created_date: "2026-10-01T08:00:00Z" } });
    if (url.pathname.includes("/entities/UserPreference/") && request.method() !== "GET") {
      const body = request.postDataJSON();
      writes.push(body);
      preference = { ...preference, ...body };
      return route.fulfill({ json: preference });
    }
    if (request.method() !== "GET") return route.fulfill({ json: {} });
    return route.fulfill({ json: url.pathname.endsWith("/UserPreference") ? [preference] : [] });
  });
  await ctx.route("https://api.aladhan.com/**", (route) => {
    const city = new URL(route.request().url()).searchParams.get("city");
    if (city) prayerCities.push(city);
    return route.fulfill({ json: prayerFixture(route.request().url()) });
  });
  await ctx.addInitScript(() => {
    if (localStorage.getItem("b1-seed")) return;
    localStorage.setItem("b1-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
    localStorage.setItem("base44_access_token", "fake-local-test-token");
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date(`${date}T09:00:00+02:00`) });
  await page.goto(baseUrl);
  await page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
  const openLocation = async () => {
    await page.locator("button.settings-open").click();
    await page.locator('section[aria-labelledby="settings-prayer"] button').first().click();
    await page.locator(".fingerprint-main").waitFor();
  };
  await openLocation();
  assert.equal(await page.locator(".fingerprint-save-location").count(), 0, "nothing to save before an edit");
  await page.getByLabel("المدينة").fill("الرياض");
  await page.getByLabel("الدولة").fill("السعودية");
  await page.locator(".fingerprint-save-location").waitFor();

  // A-18: the header button asks; «إلغاء» stays, nothing is written.
  let dialogs = [];
  page.once("dialog", (dialog) => { dialogs.push(dialog.message()); dialog.dismiss(); });
  await page.locator(".fingerprint-intro button").click();
  await page.waitForTimeout(300);
  assert.equal(dialogs.length, 1, "leaving with an unsaved city asks");
  assert.match(dialogs[0], /لم تُحفظ/);
  assert.equal(await page.locator(".fingerprint-main").count(), 1, "«إلغاء» stays on the screen");
  // …and so does a bottom tab.
  page.once("dialog", (dialog) => { dialogs.push(dialog.message()); dialog.dismiss(); });
  await page.locator('nav.workspace-nav [data-view="now"]').click();
  await page.waitForTimeout(300);
  assert.equal(dialogs.length, 2, "a bottom tab asks too");
  assert.equal(await page.locator(".fingerprint-main").count(), 1);
  assert.equal(writes.length, 0, "nothing saved while staying");
  assert.equal(await page.getByLabel("المدينة").inputValue(), "الرياض", "the typed city is still there");

  // «احفظ الموقع» saves only the location, at once.
  await page.locator(".fingerprint-save-location button").click();
  await page.waitForFunction(() => !document.querySelector(".fingerprint-save-location"));
  assert.equal(writes.length, 1);
  assert.deepEqual(Object.keys(writes[0]).sort(), ["calculation_method", "city", "country", "location_source"]);
  assert.equal(writes[0].city, "الرياض");
  await page.waitForFunction(() => document.body.innerText.includes("حُفظ الموقع"));
  // Leaving now asks nothing.
  const unexpected = (dialog) => { dialogs.push("unexpected"); dialog.dismiss(); };
  page.on("dialog", unexpected);
  await page.locator('nav.workspace-nav [data-view="now"]').click();
  await page.locator(".now-main").waitFor();
  page.off("dialog", unexpected);
  assert.equal(dialogs.length, 2, "no question once the city is saved");
  await page.waitForFunction(() => true);
  assert.ok(prayerCities.includes("الرياض"), "prayer times now come for Riyadh");

  // «موافق» on the header button saves, then opens the day.
  await openLocation();
  await page.getByLabel("المدينة").fill("جدة");
  page.once("dialog", (dialog) => { dialogs.push(dialog.message()); dialog.accept(); });
  await page.locator(".fingerprint-intro button").click();
  await page.waitForFunction(() => !document.querySelector(".fingerprint-main"));
  assert.equal(writes.at(-1).city, "جدة", "«موافق» saved before leaving");
  await page.screenshot({ path: "test-results/batch1-after-city.png" });

  // A-02: sign-out with unsent changes asks; «إلغاء» keeps everything.
  await page.evaluate(({ scope }) => {
    localStorage.setItem(`bakoor-plan-outbox-v1:${scope}:op-1`, JSON.stringify({ title: "unsent" }));
    localStorage.setItem(`bakoor-focus-v1:${scope}`, JSON.stringify({ block: { title: "focus" } }));
    localStorage.setItem("bakoor-city-zone-v1", JSON.stringify({ x: 1 }));
  }, { scope: SCOPE });
  await page.locator("button.settings-open").click();
  page.once("dialog", (dialog) => { dialogs.push(dialog.message()); dialog.dismiss(); });
  await page.locator(".settings-exit").click();
  await page.waitForTimeout(300);
  assert.match(dialogs.at(-1), /لم تُرسل/);
  assert.equal(await page.evaluate(() => localStorage.getItem("base44_access_token")), "fake-local-test-token", "still signed in");
  const before = await page.evaluate(() => Object.keys(localStorage).sort());
  assert.ok(before.some((key) => key.startsWith("bakoor-plan-outbox-v1:")));
  // «موافق»: signed out, the account's data gone, display choices kept.
  page.once("dialog", (dialog) => dialog.accept());
  const logout = page.waitForRequest(/\/auth\/logout/);
  await page.locator(".settings-exit").click();
  await logout;
  const after = await page.evaluate(() => Object.keys(localStorage).sort());
  for (const prefix of ["bakoor-plan-outbox-v1:", "bakoor-focus-v1:", "bakoor-prayer-cache-v1", "bakoor-city-zone-v1", "bakoor-offline-snapshot-v1", "base44_access_token"]) {
    assert.equal(after.some((key) => key.startsWith(prefix)), false, `${prefix} removed on sign-out`);
  }
  assert.equal(await page.evaluate(() => localStorage.getItem("bakoor-language")), "ar", "display choices stay");
  assert.deepEqual(errors, []);
  await ctx.close();
  console.log("PASS batch1: city saved at once (location fields only, prayer times follow), header and tabs ask before losing it (cancel stays, OK saves), sign-out asks with unsent changes and then clears the account's device data, keeping display choices");
} finally {
  await browser.close();
}
