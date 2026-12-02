import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { prayerFixture } from "./prayerFixture.mjs";

// Launch L3 (2026-12-02) in the browser:
// 8. «أضف بكور إلى شاشتك الرئيسية» on the second day: the browser's own
//    install event (simulated here: a real one needs an installed-app-capable,
//    non-incognito browser) shows «أضِفه الآن», which calls its prompt; on an
//    iPhone, Safari's two steps instead;
// - typing on a phone: when a field is in use and the visible height drops (the
//   keyboard; simulated by resizing), the floating bar and the add button
//   step aside, and come back after.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

async function demo({ userAgent, secondDay = true } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo", locale: "ar", ...(userAgent ? { userAgent } : {}) });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript((secondDay) => {
    if (localStorage.getItem("b3l-seed")) return;
    localStorage.setItem("b3l-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
    if (secondDay) localStorage.setItem("bakoor-install-v1", JSON.stringify({ days: ["2026-12-01"] }));
  }, secondDay);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.clock.install({ time: new Date("2026-12-02T09:00:00+02:00") });
  await page.goto(`${baseUrl}/?demo=1`);
  await page.locator("nav.workspace-nav").waitFor();
  return { context, page };
}
const fireInstallEvent = (page, outcome = "accepted") => page.evaluate((outcome) => {
  const event = new Event("beforeinstallprompt", { cancelable: true });
  window.__prompted = 0;
  event.prompt = async () => { window.__prompted += 1; };
  event.userChoice = Promise.resolve({ outcome });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}, outcome);

try {
  // Android-like: no card until the browser offers; then «أضِفه الآن» → its dialog.
  {
    const { context, page } = await demo();
    assert.equal(await page.locator(".now-install").count(), 0, "the browser has not offered yet");
    assert.equal(await fireInstallEvent(page), true, "the browser's own banner is held back");
    const card = page.locator(".now-install");
    await card.waitFor();
    assert.equal((await card.locator("h2").innerText()).trim(), "أضف بكور إلى شاشتك الرئيسية");
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: "test-results/launch-b3-install.png" });
    await card.locator(".now-install-add").click();
    await page.waitForFunction(() => window.__prompted === 1);
    await card.waitFor({ state: "detached" });
    await context.close();
  }
  // The first day: nothing, even if the browser offers.
  {
    const { context, page } = await demo({ secondDay: false });
    await fireInstallEvent(page);
    await page.waitForTimeout(500);
    assert.equal(await page.locator(".now-install").count(), 0);
    await context.close();
  }
  // iPhone Safari: the two steps; «ليس الآن» rests it.
  {
    const { context, page } = await demo({ userAgent: IPHONE });
    const card = page.locator(".now-install");
    await card.waitFor();
    assert.match(await card.locator(".now-install-steps").innerText(), /اضغط زر المشاركة، ثم «إضافة إلى الشاشة الرئيسية»/);
    await card.locator(".planner-icon-button").click();
    await card.waitFor({ state: "detached" });
    const rest = await page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-install-v1")).restUntil);
    assert.equal(rest, "2027-01-01");
    await context.close();
  }
  // The keyboard.
  {
    const { context, page } = await demo({ secondDay: false });
    await page.locator('nav.workspace-nav [data-view="planner"]').click();
    const nav = page.locator("nav.workspace-nav");
    const field = page.locator(".planner-input-shell input").first();
    await field.focus();
    await page.setViewportSize({ width: 390, height: 500 }); // the keyboard opens
    await page.waitForFunction(() => document.documentElement.dataset.keyboard === "open");
    assert.equal(await nav.evaluate((el) => getComputedStyle(el).visibility), "hidden");
    assert.equal(await field.evaluate((el) => el === document.activeElement), true, "the field keeps focus");
    await field.evaluate((el) => el.blur());
    await page.setViewportSize({ width: 390, height: 844 }); // and closes
    await page.waitForFunction(() => !document.documentElement.dataset.keyboard);
    assert.equal(await nav.evaluate((el) => getComputedStyle(el).visibility), "visible");
    // Scrolling the page (the address bar) is not a keyboard.
    await page.setViewportSize({ width: 390, height: 780 });
    await page.waitForTimeout(200);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.keyboard || ""), "");
    await context.close();
  }
  console.log("PASS launchBatch3: the install card waits for the second day and the browser's offer, «أضِفه الآن» opens its dialog, iPhone Safari gets the two steps and «ليس الآن» rests it 30 days; with the keyboard open the floating bar and add button step aside and come back");
} finally {
  await browser.close();
}
