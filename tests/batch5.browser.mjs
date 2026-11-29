import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { prayerFixture } from "./prayerFixture.mjs";

// AUDIT.md batch 5 (2026-11-29), A-09/A-25: the app opens without the sheets
// it does not show; each loads when first opened; after the first visit they
// open offline too (the service worker saved them); the logo is the small image.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const LAZY = /\/assets\/(WeeklyRoutine|BlueprintShareSheet|BlueprintForkSheet|ShareDaySheet|RoutinePlayer|ZaidSheet)-[\w-]+\.js$/;

try {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: "ar" });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript(() => {
    if (localStorage.getItem("b5-seed")) return;
    localStorage.setItem("b5-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const loaded = [];
  page.on("request", (request) => { const match = new URL(request.url()).pathname.match(LAZY); if (match) loaded.push(match[1]); });
  const tab = async (view) => { await page.locator(`nav.workspace-nav [data-view="${view}"]`).click(); await page.waitForTimeout(500); };

  await page.goto(`${baseUrl}/?demo=1`);
  await page.locator("nav.workspace-nav").waitFor();
  await page.waitForTimeout(1000);
  assert.deepEqual(loaded, [], "no secondary sheet is fetched when the app opens");
  const logo = await page.locator(".brand-mark img").first().evaluate((img) => ({ src: img.currentSrc, width: img.naturalWidth, complete: img.complete }));
  assert.ok(logo.src.endsWith("/brand/bakoor-mark-192.webp") && logo.width === 192 && logo.complete, JSON.stringify(logo));

  // First use, online: the week view and the share sheet arrive when opened.
  await tab("habits");
  await page.locator(".habits-views button").nth(1).click();
  await page.locator(".week-routine").waitFor();
  assert.deepEqual(loaded, ["WeeklyRoutine"]);
  await page.locator(".habits-share").click();
  await page.locator(".blueprint-sheet").waitFor();
  assert.deepEqual(loaded, ["WeeklyRoutine", "BlueprintShareSheet"]);
  await page.keyboard.press("Escape");

  // After the first visit the service worker has every sheet: offline, they still open.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => {
    const keys = await caches.keys();
    const shell = keys.find((key) => key === "bakoor-shell-v6");
    if (!shell) return false;
    const names = (await (await caches.open(shell)).keys()).map((request) => new URL(request.url).pathname);
    return ["WeeklyRoutine", "BlueprintShareSheet", "BlueprintForkSheet", "ShareDaySheet", "RoutinePlayer"].every((name) => names.some((path) => path.includes(`/assets/${name}-`)))
      && names.includes("/brand/bakoor-mark-192.webp");
  }, null, { timeout: 30000 });
  await context.setOffline(true);
  loaded.length = 0;
  await page.reload();
  await page.locator("nav.workspace-nav").waitFor();
  await tab("habits");
  await page.locator(".habits-views button").nth(1).click();
  await page.locator(".week-routine").waitFor();
  await page.locator(".habits-share").click();
  await page.locator(".blueprint-sheet").waitFor();
  assert.deepEqual(loaded, ["WeeklyRoutine", "BlueprintShareSheet"], "served by the service worker");
  await page.screenshot({ path: "test-results/batch5-offline-share.png" });
  await context.setOffline(false);
  assert.deepEqual(errors, []);
  await context.close();
  console.log("PASS batch5: nothing secondary fetched at open; small logo; week and share sheets load on first use; after the first visit they open offline");
} finally {
  await browser.close();
}
