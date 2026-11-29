import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";

// «أرسل ملاحظة» and the privacy page: a signed-in person sends a note (one
// Feedback record, nothing about them but what the account already is), a
// demo visitor is invited to sign up instead, and the privacy page is one tap
// from the sign-in form and from «حسابي».
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const date = "2026-11-11";
const preference = { id: "note-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", calculation_method: 5, display_name: "سارة" };
await mkdir("test-results", { recursive: true });

async function newPage(context) {
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.clock.install({ time: new Date(`${date}T08:00:00+02:00`) });
  return page;
}
const idle = (page) => page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
const noOverflow = (page, name) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth).then((ok) => assert.ok(ok, `${name}: sideways scroll`));

try {
  for (const language of ["ar", "en"]) {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo" });
    const notes = [];
    let noteStatus = 200;
    await context.route("https://base44.app/**", async (route) => {
      const request = route.request();
      if (request.method() === "OPTIONS") return route.fulfill({ status: 204 });
      const url = new URL(request.url());
      if (url.pathname.endsWith("/User/me")) return route.fulfill({ json: { id: "note-user", email: "note-test@example.invalid", full_name: "Note Tester", created_date: "2026-10-01T08:00:00Z" } });
      const entity = url.pathname.split("/").filter(Boolean).find((part, index, parts) => parts[index - 1] === "entities");
      if (entity === "Feedback" && request.method() === "POST") {
        if (noteStatus !== 200) return route.fulfill({ status: noteStatus, json: { message: "test outage" } });
        const body = request.postDataJSON();
        notes.push(body);
        return route.fulfill({ json: { id: `note-${notes.length}`, ...body } });
      }
      if (request.method() !== "GET") return route.fulfill({ json: {} });
      return route.fulfill({ json: url.pathname.endsWith("/UserPreference") ? [preference] : [] });
    });
    await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
    await context.addInitScript((language) => {
      if (localStorage.getItem("note-seed")) return;
      localStorage.setItem("note-seed", "1");
      localStorage.setItem("bakoor-language", language);
      localStorage.setItem("bakoor-theme", "day");
      localStorage.setItem("base44_access_token", "fake-local-test-token");
    }, language);
    const page = await newPage(context);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(baseUrl);
    await idle(page);
    await page.locator("button.settings-open").click();
    await page.locator("#settings-support").waitFor();
    assert.equal(await page.locator("a.settings-privacy").getAttribute("href"), "/privacy.html");

    await page.locator(".settings-note-open").click();
    const sheet = page.locator(".note-sheet");
    await sheet.waitFor();
    // Nothing written: a clear message, no request.
    await sheet.locator('button[type="submit"]').click();
    await sheet.locator(".gap-sheet-error").waitFor();
    assert.equal(notes.length, 0);
    await sheet.locator(".note-kinds button").nth(1).click();
    assert.equal(await sheet.locator(".note-kinds button").nth(1).getAttribute("aria-pressed"), "true");
    await sheet.locator("textarea").fill(language === "ar" ? "  الشريط الزمني\n\n\n\nيتأخر عند الفتح  " : "  The timeline\n\n\n\nis slow to open  ");
    assert.equal((await sheet.locator(".note-count").innerText()).trim(), language === "ar" ? "30/1000" : "29/1000");
    await noOverflow(page, `note-sheet-${language}`);
    await page.screenshot({ path: `test-results/feedback-sheet-${language}.png` });

    // A failed send keeps the text and says so.
    noteStatus = 500;
    await sheet.locator('button[type="submit"]').click();
    await sheet.locator(".gap-sheet-error").waitFor();
    assert.match(await sheet.locator("textarea").inputValue(), /\n/);
    noteStatus = 200;
    await sheet.locator('button[type="submit"]').click();
    await sheet.locator(".note-sheet-done").waitFor();
    assert.equal(notes.length, 1);
    assert.equal(notes[0].message, language === "ar" ? "الشريط الزمني\n\nيتأخر عند الفتح" : "The timeline\n\nis slow to open");
    assert.equal(notes[0].category, "idea");
    assert.equal(notes[0].language, language);
    assert.equal(notes[0].screen, "settings");
    assert.match(notes[0].app_version, /^20\d\d-\d\d-\d\dT\d\d:\d\d$/);
    assert.deepEqual(Object.keys(notes[0]).sort(), ["app_version", "category", "language", "message", "screen"]);
    await sheet.locator(".planner-primary").click();
    assert.equal(await page.locator(".note-sheet").count(), 0);
    assert.deepEqual(errors, []);
    await context.close();
  }

  // A demo visitor: no form that cannot be sent, an invitation to sign up that
  // opens the sign-up form; the privacy page is linked from the sign-in form.
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo" });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript(() => {
    if (localStorage.getItem("note-seed")) return;
    localStorage.setItem("note-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
  });
  const page = await newPage(context);
  await page.goto(`${baseUrl}/?demo=1`);
  await idle(page);
  await page.locator("button.settings-open").click();
  await page.locator(".settings-note-open").click();
  await page.locator(".note-sheet").waitFor();
  assert.equal(await page.locator(".note-sheet textarea").count(), 0);
  await page.locator(".note-sheet .planner-primary").click();
  await page.locator(".auth-form").waitFor();
  assert.equal(await page.locator('.auth-form input[autocomplete="name"]').count(), 1, "the sign-up form, not sign-in");
  assert.equal(await page.locator("a.auth-privacy-link").getAttribute("href"), "/privacy.html");
  await page.locator("a.auth-privacy-link").click();
  await page.waitForURL(/\/privacy\.html/);
  assert.equal(await page.locator("#ar h1").count(), 1);
  assert.equal(await page.locator("#en h1").count(), 1);
  await noOverflow(page, "privacy");
  await page.screenshot({ path: "test-results/privacy-page.png", fullPage: false });
  await page.locator("#ar a.back").click();
  await page.locator(".auth-form").waitFor();
  await context.close();
  console.log("PASS feedback: notes sent once with only their own fields (ar, en), failure keeps the text, demo invites to sign up, privacy linked both ways");
} finally {
  await browser.close();
}
