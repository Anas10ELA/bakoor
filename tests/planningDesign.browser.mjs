import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";
import { createTimelineScale } from "../src/lib/timelineScale.js";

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
const url = `${process.env.TEST_URL || "http://127.0.0.1:5174"}/?demo=1`;
await mkdir("test-results", { recursive: true });

async function checkLayout(page, label) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${label}: horizontal overflow`);
  const clippedReviewTitles = await page.locator(".review-row strong").evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
  assert.deepEqual(clippedReviewTitles, [], `${label}: clipped review titles`);
  const clipped = await page.locator(".timeline-block-copy").evaluateAll((elements) => elements.filter((el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1).map((el) => el.textContent));
  assert.deepEqual(clipped, [], `${label}: clipped block labels`);
  const overflowing = await page.locator(".timeline-block").evaluateAll((els) => els.filter((el) => {
    const block = el.getBoundingClientRect();
    const copy = el.querySelector(".timeline-block-copy").getBoundingClientRect();
    return copy.top < block.top || copy.bottom > block.bottom || copy.left < block.left || copy.right > block.right;
  }).map((el) => el.textContent));
  assert.deepEqual(overflowing, [], `${label}: labels exceed reservation height`);
  const overlap = await page.locator(".timeline-block").evaluateAll((elements) => {
    const boxes = elements.map((el) => el.getBoundingClientRect()).sort((a, b) => a.top - b.top);
    return boxes.some((box, i) => i > 0 && box.top < boxes[i - 1].bottom - 1);
  });
  assert.equal(overlap, false, `${label}: overlapping blocks`);
}

async function captureLayouts(page, language, step) {
  for (const width of [320, 390, 1440]) {
    await page.setViewportSize({ width, height: width === 1440 ? 1000 : 844 });
    for (const theme of ["day", "night"]) {
      await page.evaluate((theme) => { document.documentElement.dataset.theme = theme; window.scrollTo(0, 0); }, theme);
      await checkLayout(page, `${language}/${step}/${width}/${theme}`);
      await page.screenshot({ path: `test-results/swiss-${step}-${language}-${width}-${theme}.png`, fullPage: true });
    }
  }
  await page.evaluate(() => document.documentElement.dataset.theme = "day");
}

try {
  for (const language of ["ar", "en"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo", locale: language });
    await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
    await context.addInitScript((language) => {
      if (localStorage.getItem("planning-test")) return;
      localStorage.setItem("planning-test", "1");
      localStorage.setItem("bakoor-language", language);
      localStorage.setItem("bakoor-theme", "day");
      localStorage.setItem("bakoor-demo-state-v5", JSON.stringify({ tasks: [], blocks: [], habits: [], habitLogs: [], reviews: [], goals: [], preferences: [{ id: "planning-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", timezone: "Africa/Cairo", calculation_method: 5 }] }));
    }, language);
    const page = await context.newPage();
    const errors = [];
    // A fixed morning, so the result does not depend on when the suite runs
    // (in the evening "sleep before Fajr" no longer fits and the day is short).
    await page.clock.install({ time: new Date("2026-11-18T09:00:00+02:00") });
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.locator('[data-view="planner"]').click();
    await page.locator(".composer-form").waitFor();
    assert.equal(await page.locator(".setup-disclosure").getAttribute("open"), null);
    await page.locator(".setup-disclosure > summary").click();
    assert.equal(await timeValue(page.locator(".setup-boundaries .time-field").first()), "04:00");
    await page.locator(".setup-disclosure > summary").click();
    await page.locator(".task-details > summary").click();
    const input = page.locator("#task-duration");
    await input.fill("5");
    assert.equal(await page.locator(".duration-stepper button").first().isDisabled(), true);
    await page.locator(".duration-stepper button").last().click();
    assert.equal(await input.inputValue(), "10");
    await input.fill("480");
    assert.equal(await page.locator(".duration-stepper button").last().isDisabled(), true);
    await page.locator(".duration-stepper button").first().click();
    assert.equal(await input.inputValue(), "475");
    await input.fill("10");
    const title = language === "ar" ? "ترتيب غرفتي" : "Clean my room";
    await page.locator(".planner-input-shell input").fill(title);
    await page.locator(".energy-options button").first().click();
    await captureLayouts(page, language, "prepare");
    await page.locator('.composer-form button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector(".planner-input-shell input")?.value === "");
    assert.equal(await page.locator(".entered-item").count(), 1);
    await page.locator('.composer-tabs [role="tab"]').last().click();
    assert.equal(await page.locator(".energy-options").count(), 0, "fixed reservations do not request energy");
    await page.locator(".planner-input-shell input").fill(language === "ar" ? "إعداد الفطور وتناوله مع الأسرة قبل الذهاب إلى العمل ومراجعة ترتيبات اليوم" : "Prepare and enjoy breakfast with the family before leaving for work and reviewing the day");
    await setTime(page, page.locator(".time-fields .time-field").first(), "08:00");
    await setTime(page, page.locator(".time-fields .time-field").last(), "08:05");
    await page.locator('.composer-form button[type="submit"]').click();
    await page.waitForFunction(() => document.querySelector(".planner-input-shell input")?.value === "");
    assert.equal(await page.locator(".entered-item").count(), 2);
    await page.locator(".prepare-actions .planner-primary").click();
    await page.locator(".timeline-block").first().waitFor();
    assert.equal(await page.locator(".plan-options-disclosure").getAttribute("open"), null);
    assert.equal(await page.locator(".wizard-plan-actions > button").count(), 2);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-day-plans-demo-v1") || "[]").length), 0);
    await captureLayouts(page, language, "proposal");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.scrollTo(0, 0));
    const actions = await page.locator(".wizard-plan-actions > button").evaluateAll((els) => els.map((el) => ({ top: el.getBoundingClientRect().top, bottom: el.getBoundingClientRect().bottom })));
    assert.ok(Math.abs(actions[0].top - actions[1].top) < 2, "approval and edit share one row");
    const timelineTop = await page.locator(".timeline-scroll").evaluate((el) => el.getBoundingClientRect().top);
    assert.ok(timelineTop < actions[0].top - 160, `at least two short blocks visible above the actions (timeline ${Math.round(timelineTop)}, actions ${Math.round(actions[0].top)})`);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator(".plan-edit").click();
    const task = page.locator(".timeline-block.movable").filter({ hasText: title });
    const before = Number(await task.getAttribute("data-start"));
    await task.press("ArrowDown");
    assert.equal(Number(await task.getAttribute("data-start")), before + 5);

    const blocks = await page.locator(".timeline-block").evaluateAll((els) => els.map((el) => ({ start: Number(el.dataset.start), end: Number(el.dataset.end), title: el.querySelector("strong").textContent })));
    const scale = createTimelineScale(blocks, 240, 1380);
    const start = Number(await task.getAttribute("data-start"));
    const delta = scale.yForMinute(start + 5) - scale.yForMinute(start);
    await task.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" }));
    const box = await task.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    assert.equal(await task.evaluate((el) => el.classList.contains("dragging")), true, "drag handle is reachable above sticky actions");
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + delta, { steps: 5 });
    assert.equal(Number(await task.getAttribute("data-start")), start, "drag preview must not save intermediate moves");
    await page.mouse.up();
    assert.equal(Number(await task.getAttribute("data-start")), start + 5, "drop uses inverse time scale");

    const afterDrag = Number(await task.getAttribute("data-start"));
    const nextBox = await task.boundingBox();
    await page.mouse.move(nextBox.x + nextBox.width / 2, nextBox.y + nextBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(nextBox.x + nextBox.width / 2, nextBox.y + nextBox.height / 2 + 15);
    await task.dispatchEvent("pointercancel", { pointerId: 1 });
    await page.mouse.up();
    assert.equal(Number(await task.getAttribute("data-start")), afterDrag, "canceled drag must not move the task");
    assert.equal(await task.evaluate((el) => el.style.transform), "");

    const currentBlocks = await page.locator(".timeline-block").evaluateAll((els) => els.map((el) => ({ start: Number(el.dataset.start), end: Number(el.dataset.end), title: el.querySelector("strong").textContent, locked: el.classList.contains("locked") })));
    const previous = currentBlocks.filter((block) => block.locked && block.end <= afterDrag).sort((a, b) => b.end - a.end)[0];
    assert.ok(previous, "fixture includes an earlier protected reservation");
    const currentScale = createTimelineScale(currentBlocks, 240, 1380);
    const invalidDelta = currentScale.yForMinute(previous.end - 5) - currentScale.yForMinute(afterDrag);
    await task.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" }));
    const collisionBox = await task.boundingBox();
    await page.mouse.move(collisionBox.x + collisionBox.width / 2, collisionBox.y + collisionBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(collisionBox.x + collisionBox.width / 2, collisionBox.y + collisionBox.height / 2 + invalidDelta, { steps: 5 });
    await page.mouse.up();
    // A drop onto a prayer is no longer refused: the task sits right after it
    // (it was dropped in the prayer's second half) and nothing overlaps a prayer.
    const landed = Number(await task.getAttribute("data-start"));
    assert.equal(landed, previous.end, "dropping onto a protected reservation lands right after it");
    const settled = await page.locator(".timeline-block").evaluateAll((els) => els.map((el) => ({ start: Number(el.dataset.start), end: Number(el.dataset.end), locked: el.classList.contains("locked") })));
    assert.ok(settled.every((a) => !a.locked || settled.every((b) => b === a || b.end <= a.start || b.start >= a.end)), "nothing overlaps a prayer");
    await page.locator(".move-toast button").click();
    assert.equal(Number(await task.getAttribute("data-start")), afterDrag, "«تراجع» restores the path");

    const locked = page.locator(".timeline-block.locked").first();
    const lockedStart = await locked.getAttribute("data-start");
    await locked.press("ArrowDown");
    assert.equal(await locked.getAttribute("data-start"), lockedStart, "prayer reservations stay locked");
    await page.locator(".wizard-plan-actions .planner-primary").click();
    await page.locator(".now-main").waitFor();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-day-plans-demo-v1")));
    assert.equal(saved.length, 1);
    assert.equal(saved[0].snapshot.schedule.find((block) => block.title === title).start, afterDrag);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(".now-main").waitFor();
    await page.locator('[data-view="planner"]').click();
    await page.locator(".execution-main").waitFor();
    assert.deepEqual(errors, []);
    console.log(`PASS ${language}: duration controls, progressive disclosure, review, 320/390/1440 day/night layouts, readable blocks, keyboard and pointer editing, cancel, prayer lock, explicit approval and reload`);
    await context.close();
  }
} finally {
  await browser.close();
}
