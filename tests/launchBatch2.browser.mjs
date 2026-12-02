import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { prayerFixture } from "./prayerFixture.mjs";

// Launch L2 (2026-12-02) in the browser:
// 2. «احصد يومك» after Isha in «الآن»: the score, and the open tasks to
//    tomorrow in one tap (they leave today);
// 3. «ابدأ بقالب جاهز» for an account with no habits: three, then all seven;
//    a tap opens the usual sheet with «من بكور»;
// 4. the prayer reminder's «قبل الأذان بـ 10 د»;
// 6. «كيف كان أسبوعك الأول؟» on day 10: one note, then not again.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const TODAY = "2026-12-02";
const preference = { id: "b2-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", calculation_method: 5 };

async function account({ permissions = [] } = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo", locale: "ar", permissions });
  const posts = [];
  await context.route("https://base44.app/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204 });
    const url = new URL(request.url());
    if (url.pathname.endsWith("/User/me")) return route.fulfill({ json: { id: "b2-user", email: "b2@example.invalid", full_name: "B2 Tester", created_date: "2026-11-22T08:00:00Z" } });
    const entity = url.pathname.split("/").filter(Boolean).find((part, index, parts) => parts[index - 1] === "entities");
    if (request.method() === "POST" && entity && entity !== "DayPlan") { const body = request.postDataJSON(); posts.push({ entity, body }); return route.fulfill({ json: { id: `acc-${posts.length}`, ...body } }); }
    if (request.method() !== "GET") return route.fulfill({ json: {} });
    return route.fulfill({ json: url.pathname.endsWith("/UserPreference") ? [preference] : [] });
  });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript(() => {
    if (localStorage.getItem("b2-seed")) return;
    localStorage.setItem("b2-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
    localStorage.setItem("base44_access_token", "fake-local-test-token");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.clock.install({ time: new Date(`${TODAY}T09:00:00+02:00`) });
  await page.goto(baseUrl);
  await page.locator("nav.workspace-nav").waitFor();
  return { context, page, posts };
}

try {
  // 2. «احصد يومك» (demo).
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Africa/Cairo", locale: "ar" });
    await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.clock.install({ time: new Date(`${TODAY}T06:30:00+02:00`) });
    await page.goto(`${baseUrl}/?demo=1`);
    await page.locator("nav.workspace-nav").waitFor();
    await page.locator('nav.workspace-nav [data-view="planner"]').click();
    await page.locator(".prepare-actions .planner-primary").click();
    await page.locator(".timeline-block").first().waitFor();
    await page.locator(".wizard-plan-actions .planner-primary").click();
    await page.waitForTimeout(1500);
    await page.locator('nav.workspace-nav [data-view="now"]').click();
    assert.equal(await page.locator(".now-harvest").count(), 0, "not before Isha");
    await page.clock.fastForward("13:30:00"); // 20:00, after Isha (19:00)
    await page.waitForTimeout(1200);
    const card = page.locator(".now-harvest");
    await card.waitFor();
    const score = await card.locator(".now-harvest-score").innerText();
    assert.match(score, /^أنجزت 0 من \d+ من مهام اليوم\. ما بقي:$/, score);
    const open = await card.locator("ul li").count();
    assert.ok(open >= 1);
    await card.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.screenshot({ path: "test-results/launch-b2-harvest.png" });
    await card.locator(".now-harvest-move").click();
    await page.waitForFunction(() => !document.querySelector(".now-harvest .now-harvest-move"));
    const moved = await page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).tasks.filter((task) => task.scheduled_date === "2026-12-03").length);
    assert.ok(moved >= 1, "the open tasks are tomorrow's now");
    assert.deepEqual(errors, []);
    await context.close();
  }

  // 3 and 6, an account on day 10 with no habits.
  {
    const { context, page, posts } = await account();
    // 6. The first-week question in «الآن».
    const weekOne = page.locator(".now-week-one");
    await weekOne.waitFor();
    assert.match(await weekOne.locator("h2").innerText(), /كيف كان أسبوعك الأول مع بكور؟/);
    await weekOne.locator('[role="radio"]').first().click();
    await weekOne.locator("textarea").fill("أحب شريط الفراغ");
    await weekOne.locator(".now-primary").click();
    await weekOne.locator("h2").filter({ hasText: "شكراً، وصلنا رأيك" }).waitFor();
    const note = posts.filter((post) => post.entity === "Feedback");
    assert.equal(note.length, 1);
    assert.deepEqual([note[0].body.screen, note[0].body.message], ["week-one", "ساعدني\nأحب شريط الفراغ"]);
    await weekOne.locator(".planner-icon-button").click();
    assert.equal(await page.locator(".now-week-one").count(), 0);
    // 3. Starter templates.
    await page.locator('nav.workspace-nav [data-view="habits"]').click();
    const starters = page.locator(".starter-templates");
    await starters.waitFor();
    assert.deepEqual(await starters.locator(".starter-template strong").allInnerTexts(), ["روتين البكور", "ورد يومي خفيف", "روتين الموظف بعد العمل"]);
    await page.screenshot({ path: "test-results/launch-b2-starters.png" });
    await starters.locator(".starter-templates-more").click();
    assert.equal(await starters.locator(".starter-template").count(), 7);
    await starters.locator(".starter-template").first().click();
    const fork = page.locator(".blueprint-fork");
    await fork.waitFor();
    assert.match(await fork.innerText(), /روتين البكور/);
    assert.match(await fork.innerText(), /بكور/);
    await page.keyboard.press("Escape");
    await fork.waitFor({ state: "detached" }).catch(() => {});
    await page.reload();
    await page.locator("nav.workspace-nav").waitFor();
    await page.waitForTimeout(1000);
    assert.equal(await page.locator(".now-week-one").count(), 0, "asked once");
    await context.close();
  }

  // 4. The reminder before the adhan.
  {
    const { context, page } = await account({ permissions: ["notifications"] });
    await page.locator('nav.workspace-nav [data-view="settings"]').click();
    await page.locator("#settings-reminders").waitFor();
    assert.equal(await page.locator('select[aria-label="متى يصلك التذكير"]').count(), 0, "only once reminders are on");
    await page.locator('[role="switch"][aria-label="تنبيه الأذان"]').click();
    const lead = page.locator('select[aria-label="متى يصلك التذكير"]');
    await lead.waitFor();
    assert.deepEqual(await lead.locator("option").allInnerTexts(), ["عند الأذان", "قبل الأذان بـ 5 د", "قبل الأذان بـ 10 د", "قبل الأذان بـ 15 د"]);
    await lead.selectOption("10");
    assert.equal(await page.evaluate(() => localStorage.getItem("bakoor-prayer-reminder-lead")), "10");
    await context.close();
  }
  console.log("PASS launchBatch2: «احصد يومك» after Isha moves the open tasks to tomorrow; three starter templates (seven on request) open as Bakoor's own; «قبل الأذان بـ 10 د» is kept; the first-week question sends one note and is not asked again");
} finally {
  await browser.close();
}
