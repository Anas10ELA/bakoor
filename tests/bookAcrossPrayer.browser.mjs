import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fixtureTimings, prayerFixture } from "./prayerFixture.mjs";

// «حجز وقت بنفسي» (2026-11-30, the owner's screenshot): a block across Maghrib
// is added with a note that says how the day keeps the prayer, the timeline
// shows it cut around the prayer, and a block wholly inside a prayer is refused
// with times written like the fields (12-hour, ص/م).
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";

async function setTime(page, field, value) {
  await field.click();
  await page.locator(".time-type-toggle").click();
  await page.locator(".time-typing input").fill(value);
  await page.locator(".time-done").click();
}

try {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: "ar" });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript(() => {
    if (localStorage.getItem("bp-seed")) return;
    localStorage.setItem("bp-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2026-11-30T09:00:00+02:00") });
  await page.goto(`${baseUrl}/?demo=1`);
  await page.locator("nav.workspace-nav").waitFor();
  await page.locator('nav.workspace-nav [data-view="planner"]').click();
  await page.locator('.composer-tabs [role="tab"]').last().click();

  // The demo's prayer times are the fixture's (Maghrib 17:40).
  const [mh, mm] = fixtureTimings.Maghrib.split(":").map(Number);
  const pad = (n) => String(n).padStart(2, "0");
  const at = (minute) => `${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`;
  const maghribStart = mh * 60 + mm;

  // Across Maghrib: accepted, with the note.
  await page.locator(".planner-input-shell input").fill("العمل على بكور");
  await setTime(page, page.locator(".time-fields .time-field").first(), at(maghribStart + 23));
  await setTime(page, page.locator(".time-fields .time-field").last(), at(maghribStart + 188));
  const note = (await page.locator(".composer-prayer-note").innerText()).trim();
  assert.match(note, /^يتخلله صلاة المغرب \(\d{1,2}:\d{2} م – \d{1,2}:\d{2} م\)/, note);
  assert.match(note, /يبقى وقت الصلاة محفوظًا، ويظهر البلوك في يومك: \d{1,2}:\d{2} م – \d{1,2}:\d{2} م/);
  assert.doesNotMatch(note, /\b(1[3-9]|2[0-3]):\d{2}\b/, "12-hour like the fields");
  await page.screenshot({ path: "test-results/book-across-prayer-note.png" });
  const before = await page.locator(".entered-item").count();
  await page.locator('.composer-form button[type="submit"]').click();
  await page.waitForFunction(() => document.querySelector(".planner-input-shell input")?.value === "");
  assert.equal(await page.locator(".entered-item").count(), before + 1, "added");
  assert.equal(await page.locator(".composer-error").count(), 0);

  // Wholly inside Maghrib: refused, times like the fields.
  await page.locator(".planner-input-shell input").fill("مكالمة");
  await setTime(page, page.locator(".time-fields .time-field").first(), at(maghribStart + 5));
  await setTime(page, page.locator(".time-fields .time-field").last(), at(maghribStart + 25));
  assert.equal(await page.locator(".composer-prayer-note").count(), 0);
  await page.locator('.composer-form button[type="submit"]').click();
  const refusal = (await page.locator(".composer-error").innerText()).trim();
  assert.match(refusal, /^لا يبقى من هذا الوقت شيء خارج صلاة المغرب \(\d{1,2}:\d{2} م – \d{1,2}:\d{2} م\)\. اختر وقتًا آخر\.$/, refusal);
  assert.equal(await page.locator(".entered-item").count(), before + 1, "not added");

  // The proposal: the block is cut around Maghrib, the prayer is in its place.
  await page.locator(".prepare-actions .planner-primary").click();
  await page.locator(".timeline-block").first().waitFor();
  const blocks = await page.locator(".timeline-block").evaluateAll((els) => els.map((el) => el.innerText.replace(/\s+/g, " ").trim()));
  const work = blocks.filter((text) => text.includes("العمل على بكور"));
  assert.ok(work.length >= 1, blocks.join(" | "));
  assert.ok(blocks.some((text) => text.includes("المغرب")), "Maghrib still on the timeline");
  assert.deepEqual(errors, []);
  await context.close();
  console.log(`PASS bookAcrossPrayer: «${note}»; inside a prayer is refused («${refusal}»); the proposal shows the block ${work.length > 1 ? `in ${work.length} parts` : "after the prayer"} and Maghrib in place`);
} finally {
  await browser.close();
}
