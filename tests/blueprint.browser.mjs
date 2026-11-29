import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";

// «قوالب» (Hevy-style shared routines, 2026-11-28): share habits as a link
// with a picture; a friend opens the link — before sign-in it waits and can
// be tried in a demo — sees where each item lands in their own day
// (duplicates unticked), adds it in one tap, and can undo.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const date = "2026-11-18";
const preference = { id: "bp-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", timezone: "Africa/Cairo", calculation_method: 5 };
const habit = (id, title, anchor, minutes, category = "worship") => ({ id, title, preferred_anchor: anchor, duration_minutes: minutes, amount: minutes, unit: "دقيقة", minimum_amount: 5, minimum_unit: "دقيقة", minimum_duration_minutes: 5, category, repeat_days: [0, 1, 2, 3, 4, 5, 6], active: true });
await mkdir("test-results", { recursive: true });
const noOverflow = (page, name) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth).then((ok) => assert.ok(ok, `${name}: sideways scroll`));
const demoHabits = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).habits);

async function context(state, { language = "ar" } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo", locale: language });
  await ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(baseUrl).origin });
  await ctx.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await ctx.addInitScript(({ language, state }) => {
    if (localStorage.getItem("bp-seed")) return;
    localStorage.setItem("bp-seed", "1");
    localStorage.setItem("bakoor-language", language);
    localStorage.setItem("bakoor-theme", "day");
    if (state) localStorage.setItem("bakoor-demo-state-v5", JSON.stringify(state));
  }, { language, state });
  return ctx;
}

try {
  // 1. The sharer (demo): habits tab → share → choose → copy the link.
  const sharerCtx = await context({ tasks: [], blocks: [], habitLogs: [], reviews: [], goals: [], preferences: [{ ...preference, display_name: "أنس" }], habits: [
    habit("h1", "أذكار الصباح", "after_fajr", 15),
    { ...habit("h2", "مذاكرة الألماني", "after_fajr", 45, "knowledge"), repeat_days: [0] },
    habit("h3", "المشي", "after_asr", 10, "health"),
  ] });
  const sharer = await sharerCtx.newPage();
  sharer.setDefaultTimeout(15000);
  const errors = [];
  sharer.on("pageerror", (error) => errors.push(error.message));
  await sharer.clock.install({ time: new Date(`${date}T09:00:00+02:00`) });
  await sharer.goto(`${baseUrl}/?demo=1`);
  await sharer.locator('[data-view="habits"]').click();
  await sharer.locator(".habits-share").click();
  const sheet = sharer.locator(".blueprint-sheet");
  await sheet.waitFor();
  assert.equal(await sheet.locator(".blueprint-item").count(), 3);
  assert.equal(await sheet.locator(".blueprint-item.is-on").count(), 3, "habits are on by default");
  // «روتيني يوم الاثنين»: only Monday's habits (German is a Sunday habit).
  await sheet.locator(".blueprint-days button").filter({ hasText: "الاثنين" }).click();
  assert.equal(await sheet.locator(".blueprint-item").count(), 2);
  assert.equal(await sheet.locator('input[name="blueprint-name"]').getAttribute("placeholder"), "روتين يوم الاثنين");
  await sheet.locator(".blueprint-days button").filter({ hasText: "الأحد" }).click();
  assert.equal(await sheet.locator(".blueprint-item").count(), 3, "Sunday has all three");
  // Sunday's routine (all three); the whole week is covered in weekRoutine.browser.mjs.
  await sheet.locator(".blueprint-days button").filter({ hasText: "الأحد" }).click();
  await sheet.locator('input[name="blueprint-name"]').fill("روتين الفجر للتركيز");
  // The creator's name is the account's own (not a field to type in); a switch hides it.
  assert.equal(await sheet.locator('input[name="blueprint-author"]').count(), 0);
  assert.match(await sheet.locator(".blueprint-author strong").innerText(), /صمّمه أنس/);
  const withName = await sheet.locator(".blueprint-link input").inputValue();
  await sheet.locator('.blueprint-author [role="switch"]').click();
  assert.match(await sheet.locator(".blueprint-author strong").innerText(), /بلا اسم/);
  assert.ok((await sheet.locator(".blueprint-link input").inputValue()).length < withName.length, "the name leaves the link");
  await sheet.locator('.blueprint-author [role="switch"]').click();
  assert.equal(await sheet.locator(".blueprint-link input").inputValue(), withName);
  // The link comes first; a picture only if asked for.
  assert.match(await sheet.locator(".blueprint-link input").inputValue(), /\/#bp=[A-Za-z0-9_-]+$/);
  assert.equal(await sheet.locator(".blueprint-preview").count(), 0, "no picture unless asked");
  await sheet.locator(".blueprint-picture-toggle input").check();
  await sheet.locator(".blueprint-preview img").waitFor();
  await noOverflow(sharer, "share-sheet");
  await sharer.screenshot({ path: "test-results/blueprint-share.png" });
  await sheet.locator(".blueprint-copy").click();
  await sheet.locator(".share-notice").waitFor();
  const copied = await sharer.evaluate(() => navigator.clipboard.readText());
  const link = copied.split("\n").pop();
  assert.match(link, /\/#bp=[A-Za-z0-9_-]+$/);
  assert.match(copied, /روتين الفجر للتركيز/);
  assert.doesNotMatch(link, /%|@/, "nothing but the routine in the link");
  await sharerCtx.close();
  const hash = new URL(link).hash;

  // 2. The friend, signed out: the routine waits on the sign-up screen; the
  //    hash leaves the address bar; «جرّبه في يوم تجريبي» opens the fork sheet.
  const friendCtx = await context({ tasks: [], blocks: [], habitLogs: [], reviews: [], goals: [], preferences: [preference], habits: [habit("f1", "أذكار الصباح", "after_fajr", 10)] });
  const friend = await friendCtx.newPage();
  friend.setDefaultTimeout(15000);
  friend.on("pageerror", (error) => errors.push(error.message));
  await friend.clock.install({ time: new Date(`${date}T09:00:00+02:00`) });
  await friend.goto(`${baseUrl}/${hash}`);
  await friend.locator(".auth-blueprint").waitFor();
  assert.match(await friend.locator(".auth-blueprint strong").innerText(), /روتين الفجر للتركيز/);
  assert.match(await friend.locator(".auth-blueprint small").innerText(), /أنس/, "«قالب من أنس»");
  assert.equal(await friend.locator('.auth-form input[autocomplete="name"]').count(), 1, "a new person meets sign-up first");
  assert.equal(await friend.evaluate(() => location.hash), "", "the link's data leaves the address bar");
  await friend.screenshot({ path: "test-results/blueprint-waiting.png" });
  await friend.locator(".auth-blueprint .demo-button").click();
  const fork = friend.locator(".blueprint-fork");
  await fork.waitFor();
  assert.equal(await fork.locator(".blueprint-item").count(), 3);
  assert.match(await fork.locator(".blueprint-eyebrow").innerText(), /صمّمه أنس/);
  assert.equal(await fork.locator(".blueprint-item.is-duplicate").count(), 1, "their own «أذكار الصباح» is recognised");
  assert.equal(await fork.locator(".blueprint-item.is-duplicate.is-on").count(), 0, "a duplicate starts unticked");
  assert.match(await fork.locator(".blueprint-item").filter({ hasText: "المشي" }).innerText(), /\d\d:\d\d/, "the time it gets in their own day");
  assert.match(await fork.locator(".blueprint-add").innerText(), /2/);
  await noOverflow(friend, "fork-sheet");
  await friend.screenshot({ path: "test-results/blueprint-fork.png" });
  // The friend makes it fit their day: «المشي» after Maghrib, 20 minutes.
  const walkRow = fork.locator(".blueprint-item").filter({ hasText: "المشي" });
  const timeBefore = (await walkRow.locator(".blueprint-item-copy small").innerText()).match(/\d\d:\d\d/)[0];
  await walkRow.locator(".blueprint-edit-toggle").click();
  await walkRow.locator('.blueprint-anchors [role="radio"]').nth(4).click();
  await walkRow.locator(".blueprint-stepper button").last().click();
  await walkRow.locator(".blueprint-stepper button").last().click();
  assert.match(await walkRow.locator(".blueprint-stepper output").innerText(), /20/);
  const timeAfter = (await walkRow.locator(".blueprint-item-copy small").innerText()).match(/\d\d:\d\d/)[0];
  assert.ok(timeAfter > timeBefore, `the preview follows the edit (${timeBefore} → ${timeAfter})`);
  assert.match(await walkRow.locator(".blueprint-item-copy small").innerText(), /المغرب/);
  // And takes the duplicate after all, renamed so it is its own habit.
  const dupRow = fork.locator(".blueprint-item.is-duplicate");
  await dupRow.locator(".blueprint-edit-toggle").click();
  await dupRow.locator(".blueprint-editor input").fill("أذكار الصباح الطويلة");
  assert.equal(await fork.locator(".blueprint-item.is-on").count(), 3, "editing an item includes it");
  await noOverflow(friend, "fork-editing");
  await friend.screenshot({ path: "test-results/blueprint-fork-edit.png" });
  // Applied as a weekly routine (habits); «اليوم» would add it to today only.
  assert.equal(await fork.locator('.blueprint-when-modes [aria-checked="true"]').innerText(), "اليوم");
  await fork.locator(".blueprint-when-modes button").nth(3).click();
  assert.deepEqual(await fork.locator(".blueprint-days button[aria-pressed=true]").allInnerTexts(), ["الأحد"], "Sunday, as sent (the friend can add days)");
  await fork.locator(".blueprint-add").click();
  await friend.locator(".fork-toast").waitFor();
  assert.equal(await friend.locator(".blueprint-fork").count(), 0);
  let habits = await demoHabits(friend);
  assert.equal(habits.length, 4);
  const walk = habits.find((h) => h.title === "المشي");
  assert.equal(walk.preferred_anchor, "after_maghrib", "the friend's prayer, not the sender's");
  assert.equal(walk.duration_minutes, 20, "the friend's minutes");
  assert.ok(habits.some((h) => h.title === "أذكار الصباح الطويلة"));
  await friend.locator(".fork-toast button").click();
  await friend.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5")).habits.length === 1);
  habits = await demoHabits(friend);
  assert.deepEqual(habits.map((h) => h.id), ["f1"], "undo removes only what the template added");
  await friend.reload();
  await friend.waitForTimeout(800);
  assert.equal(await friend.locator(".blueprint-fork").count(), 0, "done once: not offered again on reload");
  await friendCtx.close();

  // 3. Signed in: straight to the sheet; the habits are created on the account.
  const created = [];
  const createdTasks = [];
  const accountCtx = await context(null);
  await accountCtx.route("https://base44.app/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204 });
    const url = new URL(request.url());
    if (url.pathname.endsWith("/User/me")) return route.fulfill({ json: { id: "bp-user", email: "bp-test@example.invalid", full_name: "Blueprint Tester", created_date: "2026-10-01T08:00:00Z" } });
    if (url.pathname.endsWith("/entities/Task") && request.method() === "POST") {
      const body = request.postDataJSON();
      createdTasks.push(body);
      return route.fulfill({ json: { id: `task-${createdTasks.length}`, ...body } });
    }
    if (url.pathname.endsWith("/entities/Habit") && request.method() === "POST") {
      const body = request.postDataJSON();
      created.push(body);
      return route.fulfill({ json: { id: `acc-${created.length}`, ...body } });
    }
    if (request.method() !== "GET") return route.fulfill({ json: {} });
    return route.fulfill({ json: url.pathname.endsWith("/UserPreference") ? [preference] : [] });
  });
  await accountCtx.addInitScript(() => localStorage.setItem("base44_access_token", "fake-local-test-token"));
  const account = await accountCtx.newPage();
  account.setDefaultTimeout(15000);
  account.on("pageerror", (error) => errors.push(error.message));
  await account.clock.install({ time: new Date(`${date}T09:00:00+02:00`) });
  await account.goto(`${baseUrl}/${hash}`);
  await account.locator(".blueprint-fork").waitFor();
  assert.equal(await account.locator(".blueprint-fork .blueprint-item.is-on").count(), 3);
  // «غداً»: for tomorrow only — tasks on that date, each after its prayer.
  await account.locator(".blueprint-when-modes button").nth(1).click();
  assert.match(await account.locator(".blueprint-add").innerText(), /الخميس/);
  await account.locator(".blueprint-add").click();
  await account.locator(".fork-toast").waitFor();
  assert.equal(created.length, 0, "no habits for a one-day use");
  assert.equal(createdTasks.length, 3);
  assert.ok(createdTasks.every((task) => task.scheduled_date === "2026-11-19" && task.status === "planned"));
  assert.deepEqual(createdTasks.map((task) => task.period_anchor).sort(), ["after_asr", "after_fajr", "after_fajr"]);
  // The planner switches to tomorrow, where they sit after their prayers.
  // «يومي» opens on tomorrow by itself.
  await account.locator(".wizard-main").waitFor();
  await account.locator(".entered-item").filter({ hasText: "المشي" }).waitFor();
  assert.equal(await account.locator('.week-strip [data-when="tomorrow"]').getAttribute("aria-pressed"), "true", "tomorrow is the day being planned");
  await account.locator(".prepare-actions .planner-primary").click();
  await account.locator(".timeline-block").filter({ hasText: "المشي" }).first().waitFor();
  const blocks = await account.locator(".timeline-block").evaluateAll((els) => els.map((el) => ({ id: el.getAttribute("aria-label"), start: Number(el.dataset.start), title: el.querySelector("strong").textContent })));
  const asr = blocks.find((b) => /العصر|Asr/.test(b.title));
  const walkBlock = blocks.find((b) => b.title.includes("المشي"));
  assert.ok(asr && walkBlock.start > asr.start, "the walk lands after Asr in the friend's own day");
  await accountCtx.close();

  assert.deepEqual(errors, []);
  console.log("PASS blueprint: share a weekday's routine as a link (creator name, optional picture), link waits before sign-in, demo try, edit prayer/minutes/name with live preview, apply weekly (habits) or for one day (tasks after their prayers), undo");
} finally {
  await browser.close();
}
