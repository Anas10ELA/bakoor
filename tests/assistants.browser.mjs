import assert from "node:assert/strict";
import { prayerFixture } from "./prayerFixture.mjs";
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
try {
  for (const language of ["ar", "en"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: language, timezoneId: "Africa/Cairo" });
    await context.addInitScript((lang) => {
      localStorage.setItem("bakoor-language", lang);
      localStorage.setItem("bakoor-theme", "day");
    }, language);
    const page = await context.newPage();
    const errors = [];
    // A fixed morning, so the result does not depend on when the suite runs
    // (in the evening "sleep before Fajr" no longer fits and the day is short).
    await page.clock.install({ time: new Date("2026-11-18T09:00:00+02:00") });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
    await page.goto(`${baseUrl}/?demo=1`, { waitUntil: "domcontentloaded" });
    await page.locator('[data-view="planner"]').click();
    await page.locator(".composer-form").waitFor();
    const title = page.locator(".planner-input-shell input");
    await title.fill(language === "ar" ? "مذاكرة الكيمياء" : "Study chemistry");
    await page.locator(".task-helper button").click();
    await page.locator(".task-details > summary").click();
    assert.equal(await page.locator('.composer-form input[type="number"]').inputValue(), "60");
    assert.equal(await page.locator('.energy-options button[aria-pressed="true"]').innerText(), language === "ar" ? "عالية" : "High");
    await page.locator('.composer-form input[type="number"]').fill("55");
    await page.locator('.composer-form button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector(".planner-input-shell input")?.value === "");
    assert.equal(await page.locator(".task-advanced").getAttribute("open"), null);
    await page.screenshot({ path: `test-results/planner-${language}-desktop.png`, fullPage: true });
    await page.getByRole("button", { name: language === "ar" ? "ابنِ مسار اليوم" : "Build my day path", exact: true }).click();
    assert.equal(await page.locator(".decision-disclosure").getAttribute("open"), null);
    await page.locator(".plan-options-disclosure > summary").click();
    await page.locator(".decision-disclosure > summary").click();
    assert.notEqual(await page.locator(".decision-disclosure").getAttribute("open"), null);
    await openSleep(page);
    await setTime(page, page.locator(".sleep-field .time-field"), "22:30");
    assert.equal(await page.locator(".sleep-result-time time").innerText(), "06:45");
    await page.locator(".sleep-mode button").nth(1).click();
    assert.equal(await timeValue(page.locator(".sleep-field .time-field")), "06:45");
    assert.equal(await page.locator(".sleep-result-time time").innerText(), "22:30");
    await page.locator(".sleep-mode button").first().click();
    assert.equal(await timeValue(page.locator(".sleep-field .time-field")), "22:30");
    await page.locator(".sleep-fajr.has-conflict").waitFor();
    await page.locator(".sleep-fajr button").click();
    assert.equal(await page.locator(".sleep-result-time time").innerText(), "20:30");
    await page.locator(".sleep-save").click();
    await page.waitForFunction(() => document.querySelector(".sleep-save")?.textContent?.includes("saved") || document.querySelector(".sleep-save")?.textContent?.includes("حُفظت"));
    await page.screenshot({ path: `test-results/sleep-${language}-desktop.png`, fullPage: true });
    await page.reload({ waitUntil: "domcontentloaded" });
    await openSleep(page);
    assert.equal(await timeValue(page.locator(".sleep-field .time-field")), "20:30");
    assert.equal(await page.locator(".sleep-result-time time").innerText(), "04:45");
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate(() => window.scrollTo(0, 0));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `sleep overflow ${language} ${width}`);
      await page.screenshot({ path: `test-results/sleep-${language}-${width}.png`, fullPage: true });
    }
    await page.locator(".sleep-back").click();
    await page.evaluate(() => window.scrollTo(0, 0));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `planner overflow ${language}`);
    await page.screenshot({ path: `test-results/planner-${language}-mobile.png`, fullPage: true });
    await page.evaluate(() => document.documentElement.dataset.theme = "night");
    await openSleep(page);
    await page.screenshot({ path: `test-results/sleep-${language}-night.png`, fullPage: true });
    assert.deepEqual(errors, []);
    console.log(`PASS ${language}: task suggestions, exact duration, planning steps, sleep both directions, prayer shortcut, local persistence, 1440/390/320 layouts, night mode; no page errors`);
    await context.close();
  }
  const context = await browser.newContext();
  await context.route("https://api.aladhan.com/**", (route) => route.abort());
  const page = await context.newPage();
  await page.goto(`${baseUrl}/?demo=1`, { waitUntil: "domcontentloaded" });
  await openSleep(page);
  assert.equal(await page.locator(".sleep-fajr button").count(), 0);
  assert.match(await page.locator(".sleep-fajr").innerText(), /لم تتأكد/);
  console.log("PASS prayer API failure: no unconfirmed Fajr shortcut");
  await context.close();
} finally {
  await browser.close();
}
