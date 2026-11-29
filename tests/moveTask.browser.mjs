import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";

// Moving a task with a finger (2026-11-27, after a screen recording where most
// drops were refused): a swipe scrolls, a long press lifts; while dragging, a
// landing slot shows the time and the task in the way slides later; the drop
// pushes it later instead of being refused; «تراجع» restores the path.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const url = `${process.env.TEST_URL || "http://127.0.0.1:5174"}/?demo=1`;
const date = "2026-11-18";
await mkdir("test-results", { recursive: true });

const task = (id, title, minutes) => ({ id, title, duration_minutes: minutes, energy_required: "medium", category: "work", status: "planned", scheduled_date: date });
const blocksOf = (page) => page.locator(".timeline-block").evaluateAll((els) => els.map((el) => ({
  title: el.querySelector("strong").textContent,
  start: Number(el.dataset.start),
  end: Number(el.dataset.end),
  locked: el.classList.contains("locked"),
})));
const center = async (locator) => {
  await locator.evaluate((el) => el.scrollIntoView({ block: "center" }));
  const box = await locator.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
};

try {
  for (const language of ["ar", "en"]) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: "Africa/Cairo", locale: language });
    await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
    await context.addInitScript(({ language, tasks }) => {
      if (localStorage.getItem("move-test")) return;
      localStorage.setItem("move-test", "1");
      localStorage.setItem("bakoor-language", language);
      localStorage.setItem("bakoor-theme", "day");
      localStorage.setItem("bakoor-demo-state-v5", JSON.stringify({ tasks, blocks: [], habits: [], habitLogs: [], reviews: [], goals: [], preferences: [{ id: "move-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", timezone: "Africa/Cairo", calculation_method: 5 }] }));
    }, { language, tasks: [task("t-a", "Alpha task", 40), task("t-b", "Beta task", 40), task("t-c", "Gamma task", 40)] });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.clock.install({ time: new Date(`${date}T09:00:00+02:00`) });
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.locator('[data-view="planner"]').click();
    await page.locator(".prepare-actions .planner-primary").click();
    await page.locator(".timeline-block").first().waitFor();
    await page.locator(".plan-edit").click();
    await page.locator(".day-plan-panel.editing").waitFor();
    const cdp = await context.newCDPSession(page);
    const touch = (type, point) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: point ? [{ x: Math.round(point.x), y: Math.round(point.y) }] : [] });

    // Two tasks back to back, with no prayer between them.
    const before = await blocksOf(page);
    const movable = before.filter((b) => !b.locked).sort((a, b) => a.start - b.start);
    const pair = movable.slice(1).map((b, i) => [movable[i], b]).find(([a, b]) => !before.some((x) => x.locked && x.start >= a.end && x.end <= b.start));
    assert.ok(pair, "fixture has two tasks in one prayer period");
    const [first, second] = pair;
    const firstCard = page.locator(".timeline-block.movable").filter({ hasText: first.title });
    const secondCard = page.locator(".timeline-block.movable").filter({ hasText: second.title });

    // 1. A quick swipe on a card is a scroll, not a drag. The page clock is
    //    paused so the long-press timer cannot fire while the test's touches
    //    travel (a real finger's first move comes within milliseconds).
    let point = await center(secondCard);
    await page.clock.pauseAt(new Date((await page.evaluate(() => Date.now())) + 1000));
    await touch("touchStart", point);
    for (let i = 1; i <= 5; i += 1) await touch("touchMove", { x: point.x, y: point.y - i * 12 });
    assert.equal(await secondCard.evaluate((el) => el.classList.contains("dragging")), false, "a swipe never lifts the card");
    await touch("touchEnd");
    assert.equal(Number(await secondCard.getAttribute("data-start")), second.start);
    await page.clock.resume();
    // Let the swipe's momentum scroll settle (touches during a fling cannot hold the page).
    await page.waitForTimeout(1200);

    // 2. Long press lifts; dragging onto the first half of the earlier task
    //    shows the landing slot and slides that task later.
    point = await center(secondCard);
    const target = await firstCard.boundingBox(); // measured after the scroll above
    await touch("touchStart", point);
    await page.waitForTimeout(320);
    assert.equal(await secondCard.evaluate((el) => el.classList.contains("dragging")), true, "a long press lifts the card");
    const goalY = target.y + Math.min(8, target.height / 4);
    for (let i = 1; i <= 8; i += 1) await touch("touchMove", { x: point.x, y: point.y + ((goalY - point.y) * i) / 8 });
    await page.locator(".drop-ghost").waitFor();
    assert.match(await page.locator(".drop-ghost span").innerText(), /\d\d:\d\d – \d\d:\d\d/);
    assert.equal(await firstCard.evaluate((el) => el.classList.contains("is-shifting")), true, "the task in the way slides aside");
    assert.equal(Number(await secondCard.getAttribute("data-start")), second.start, "nothing is saved while dragging");
    await page.screenshot({ path: `test-results/move-dragging-${language}.png` });
    await touch("touchEnd");

    const after = await blocksOf(page);
    const movedSecond = after.find((b) => b.title === second.title);
    const movedFirst = after.find((b) => b.title === first.title);
    assert.equal(movedSecond.start, first.start, "the dragged task takes the earlier task's place");
    assert.equal(movedFirst.start, movedSecond.end, "the earlier task moves right after it");
    assert.ok(after.filter((b) => b.locked).every((p) => before.some((q) => q.locked && q.start === p.start && q.end === p.end)), "prayers never move");
    const sorted = [...after].sort((a, b) => a.start - b.start);
    sorted.slice(1).forEach((b, i) => assert.ok(b.start >= sorted[i].end, `no overlap: ${sorted[i].title} / ${b.title}`));
    await page.locator(".move-toast").waitFor();
    await page.screenshot({ path: `test-results/move-dropped-${language}.png` });

    // 3. «تراجع» puts the path back.
    await page.locator(".move-toast button").click();
    const undone = await blocksOf(page);
    assert.deepEqual(undone.map((b) => [b.title, b.start]).sort(), before.map((b) => [b.title, b.start]).sort());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no sideways scroll");
    assert.deepEqual(errors, []);
    await context.close();
  }
  console.log("PASS move: swipe scrolls, long press lifts, live landing slot and shifting, drop pushes later (prayers fixed, no overlap), undo restores (ar, en)");
} finally {
  await browser.close();
}
