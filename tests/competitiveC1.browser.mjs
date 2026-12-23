import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";

// Competitive batch C1 (2026-12-02) in the browser, demo mode (nothing reaches
// Appwrite); the fixture's times: Dhuhr 12:00, Maghrib 17:40, Isha 19:00.
// - Friday: the proposal shows «صلاة الجمعة» 11:30–12:45 instead of Dhuhr;
// - «مواقيت مسجدك»: +5 on Isha moves the Isha block to 19:05 and is kept on
//   the device and in the (demo) account;
// - the Jumu'ah switch and «عند الأذان»;
// - a Ramadan day shows Suhoor, Iftar and Taraweeh; Ramadan mode off removes them.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
await mkdir("test-results", { recursive: true });

async function demo(language, time) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo", locale: language });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript((language) => {
    if (localStorage.getItem("c1-seed")) return;
    localStorage.setItem("c1-seed", "1");
    localStorage.setItem("bakoor-language", language);
    localStorage.setItem("bakoor-theme", "day");
  }, language);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date(time) });
  await page.goto(`${baseUrl}/?demo=1`);
  await page.locator("nav.workspace-nav").waitFor();
  return { context, page, errors };
}
const tab = async (page, view) => { await page.locator(`nav.workspace-nav [data-view="${view}"]`).click(); await page.waitForTimeout(500); };
// The proposal's blocks: title, start and end (minutes).
async function proposal(page) {
  await tab(page, "planner");
  const prepare = page.locator(".prepare-actions .planner-primary");
  if (await prepare.count()) await prepare.click();
  await page.locator(".timeline-block").first().waitFor();
  await page.waitForTimeout(300);
  return page.locator(".timeline-block").evaluateAll((els) => els.map((el) => ({ title: el.querySelector("strong").textContent.trim(), start: Number(el.dataset.start), end: Number(el.dataset.end) })));
}
const rules = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-prayer-rules-v1") || "null"));
const accountRules = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5") || "{}").preferences?.[0]?.prayer_rules || null);
const find = (blocks, title) => blocks.find((block) => block.title === title);
const noSideScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

try {
  // Friday, in Arabic.
  {
    const { context, page, errors } = await demo("ar", "2026-12-04T09:00:00+02:00");
    let blocks = await proposal(page);
    const jumuah = find(blocks, "صلاة الجمعة");
    assert.ok(jumuah, blocks.map((block) => block.title).join(" | "));
    assert.deepEqual([jumuah.start, jumuah.end], [11 * 60 + 30, 12 * 60 + 45], "leaving 30 min before the adhan, until 45 after it");
    assert.equal(find(blocks, "صلاة الظهر"), undefined, "Friday's Dhuhr is Jumu'ah");
    assert.equal(find(blocks, "صلاة العشاء").start, 19 * 60);
    await page.screenshot({ path: "test-results/competitive-c1-friday.png" });

    // «مواقيت مسجدك»: Isha +5.
    await tab(page, "settings");
    const section = page.locator("section").filter({ has: page.locator("#settings-prayer") });
    await section.getByText("مواقيت مسجدك", { exact: true }).scrollIntoViewIfNeeded();
    assert.match(await section.innerText(), /كما تحسبها طريقة الحساب/);
    await page.locator(".settings-offsets").click();
    const sheet = page.locator(".prayer-offsets-sheet");
    await sheet.waitFor();
    const later = sheet.getByRole("button", { name: "العشاء أتأخر بدقيقة" });
    for (let i = 0; i < 5; i += 1) await later.click();
    assert.equal((await sheet.locator("li").nth(4).locator("output").innerText()).trim(), "+5 د");
    await page.waitForTimeout(300);
    await page.screenshot({ path: "test-results/competitive-c1-offsets-sheet.png" });
    const box = await later.boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, "44px steppers");
    await sheet.locator(".planner-primary").click();
    await sheet.waitFor({ state: "detached" });
    assert.equal((await rules(page)).offsets.Isha, 5);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5") || "{}").preferences?.[0]?.prayer_rules?.offsets?.Isha === 5);
    assert.match(await section.innerText(), /العشاء \+5/);

    // Jumu'ah off: Friday's Dhuhr like any day; the lead choice goes away.
    const lead = page.locator('select[aria-label="الذهاب إلى الجمعة"]');
    assert.equal(await lead.inputValue(), "30");
    await page.getByRole("switch", { name: "صلاة الجمعة في المسجد" }).click();
    await lead.waitFor({ state: "detached" });
    assert.equal((await rules(page)).jumuah.enabled, false);
    blocks = await proposal(page);
    assert.equal(find(blocks, "صلاة الجمعة"), undefined);
    assert.deepEqual([find(blocks, "صلاة الظهر").start, find(blocks, "صلاة العشاء").start], [12 * 60, 19 * 60 + 5], "Dhuhr at its adhan; Isha with the mosque's 5 minutes");

    // On again, «عند الأذان».
    await tab(page, "settings");
    await page.getByRole("switch", { name: "صلاة الجمعة في المسجد" }).click();
    await page.locator('select[aria-label="الذهاب إلى الجمعة"]').selectOption("0");
    assert.deepEqual((await rules(page)).jumuah, { enabled: true, lead: 0 });
    assert.deepEqual((await accountRules(page)).jumuah, { enabled: true, lead: 0 });
    blocks = await proposal(page);
    assert.deepEqual([find(blocks, "صلاة الجمعة").start, find(blocks, "صلاة الجمعة").end], [12 * 60, 12 * 60 + 45]);
    assert.equal(await noSideScroll(page), true);
    assert.deepEqual(errors, []);
    await context.close();
  }

  // A Ramadan day (Wednesday 10 Feb 2027 = 2 Ramadan 1448), in English.
  {
    const { context, page, errors } = await demo("en", "2027-02-10T09:00:00+02:00");
    let blocks = await proposal(page);
    const suhoor = find(blocks, "Suhoor");
    const iftar = find(blocks, "Iftar");
    const taraweeh = find(blocks, "Taraweeh");
    assert.ok(suhoor && iftar && taraweeh, blocks.map((block) => block.title).join(" | "));
    assert.deepEqual([suhoor.start, suhoor.end], [4 * 60 + 20, 4 * 60 + 50], "ends at the imsak, 10 min before Fajr");
    const maghrib = find(blocks, "Maghrib Prayer");
    const isha = find(blocks, "Isha Prayer");
    assert.deepEqual([maghrib.start, isha.start], [17 * 60 + 40, 19 * 60], "the prayers keep their times");
    assert.deepEqual([iftar.start, taraweeh.start, taraweeh.end], [maghrib.end, isha.end, isha.end + 60]);
    assert.equal(find(blocks, "Jumu'ah Prayer"), undefined, "not a Friday");
    await page.locator(".timeline-block").filter({ hasText: "Iftar" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: "test-results/competitive-c1-ramadan-en.png" });

    await tab(page, "settings");
    const mode = page.locator('select[aria-label="Ramadan mode"]');
    await mode.scrollIntoViewIfNeeded();
    assert.equal(await mode.inputValue(), "auto");
    await page.screenshot({ path: "test-results/competitive-c1-settings-en.png" });
    await mode.selectOption("off");
    assert.equal((await rules(page)).ramadan, "off");
    blocks = await proposal(page);
    assert.equal(blocks.some((block) => ["Suhoor", "Iftar", "Taraweeh"].includes(block.title)), false);
    assert.equal(await noSideScroll(page), true);
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log("PASS competitiveC1: Friday's Dhuhr is «صلاة الجمعة» 11:30–12:45 (off: Dhuhr at 12:00; «عند الأذان»: 12:00–12:45); «مواقيت مسجدك» +5 moves Isha to 19:05 and is kept on the device and the account; a Ramadan day has Suhoor 04:20–04:50, Iftar after Maghrib and Taraweeh after Isha, and Ramadan mode off removes them");
} finally {
  await browser.close();
}
