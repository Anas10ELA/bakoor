import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { prayerFixture } from "./prayerFixture.mjs";

// AUDIT.md batch 4 (2026-11-29), A-07: an error the app hits is kept on the
// device, scrubbed; «أرسل ملاحظة» offers to attach it (unticked), shows what
// will be sent, and sends it only when ticked. With no error, no option.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const preference = { id: "b4-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Cairo", country: "Egypt", calculation_method: 5, display_name: "سارة" };
await mkdir("test-results", { recursive: true });

async function open(notes) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, timezoneId: "Africa/Cairo" });
  await context.route("https://base44.app/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204 });
    const url = new URL(request.url());
    if (url.pathname.endsWith("/User/me")) return route.fulfill({ json: { id: "b4-user", email: "b4-test@example.invalid", full_name: "B4 Tester", created_date: "2026-10-01T08:00:00Z" } });
    const entity = url.pathname.split("/").filter(Boolean).find((part, index, parts) => parts[index - 1] === "entities");
    if (entity === "Feedback" && request.method() === "POST") { const body = request.postDataJSON(); notes.push(body); return route.fulfill({ json: { id: `note-${notes.length}`, ...body } }); }
    if (request.method() !== "GET") return route.fulfill({ json: {} });
    return route.fulfill({ json: url.pathname.endsWith("/UserPreference") ? [preference] : [] });
  });
  await context.route("https://api.aladhan.com/**", (route) => route.fulfill({ json: prayerFixture(route.request().url()) }));
  await context.addInitScript(() => {
    if (localStorage.getItem("b4-seed")) return;
    localStorage.setItem("b4-seed", "1");
    localStorage.setItem("bakoor-language", "ar");
    localStorage.setItem("bakoor-theme", "day");
    localStorage.setItem("base44_access_token", "fake-local-test-token");
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  await page.clock.install({ time: new Date("2026-11-11T08:00:00+02:00") });
  await page.goto(baseUrl);
  await page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
  await page.locator("button.settings-open").click();
  await page.locator("#settings-support").waitFor();
  return { context, page };
}
const sheetOf = async (page) => { await page.locator(".settings-note-open").click(); const sheet = page.locator(".note-sheet"); await sheet.waitFor(); return sheet; };

try {
  // No error yet: no option.
  {
    const notes = [];
    const { context, page } = await open(notes);
    const sheet = await sheetOf(page);
    assert.equal(await sheet.locator(".note-attach").count(), 0);
    await context.close();
  }

  const notes = [];
  const { context, page } = await open(notes);
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  const before = await page.evaluate(() => sessionStorage.getItem("bakoor-error-log-v1"));
  assert.equal(before, null, `no error before the test raises one: ${before}`);
  await page.addScriptTag({ content: 'Promise.reject(new Error("save failed token=abc123secret")); throw new TypeError("timeline failed for someone@example.com");' });
  await page.waitForFunction(() => JSON.parse(sessionStorage.getItem("bakoor-error-log-v1") || "[]").length === 2);
  const kept = await page.evaluate(() => sessionStorage.getItem("bakoor-error-log-v1"));
  assert.ok(!kept.includes("someone@example.com") && !kept.includes("abc123secret"), `scrubbed: ${kept}`);

  // Offered, unticked: sending leaves the errors out.
  let sheet = await sheetOf(page);
  const toggle = sheet.locator(".note-attach-toggle input");
  assert.equal(await toggle.isChecked(), false);
  assert.match(await sheet.locator(".note-attach-toggle").innerText(), /أرفق آخر الأخطاء على هذا الجهاز \(2\)/);
  assert.equal(await sheet.locator(".note-attach-preview").count(), 0);
  await sheet.locator("textarea").fill("الشاشة توقفت");
  await sheet.locator('button[type="submit"]').click();
  await sheet.locator(".note-sheet-done").waitFor();
  assert.equal(notes.length, 1);
  assert.equal(notes[0].message, "الشاشة توقفت");
  await sheet.locator(".planner-primary").click();

  // Ticked: the person sees exactly what goes, and it goes after their words.
  sheet = await sheetOf(page);
  await sheet.locator(".note-attach-toggle").click();
  const preview = await sheet.locator(".note-attach-preview").innerText();
  assert.match(preview, /error: TypeError: timeline failed for \[email\]/);
  assert.match(preview, /rejection: Error: save failed token=\[hidden\]/);
  const touch = await sheet.locator(".note-attach-toggle").boundingBox();
  assert.ok(touch.height >= 44, `attach option ${touch.height} px`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll");
  await sheet.locator("textarea").fill("الشاشة توقفت مرة أخرى");
  await page.screenshot({ path: "test-results/batch4-attach.png" });
  await sheet.locator('button[type="submit"]').click();
  await sheet.locator(".note-sheet-done").waitFor();
  assert.equal(notes.length, 2);
  assert.ok(notes[1].message.startsWith("الشاشة توقفت مرة أخرى\n\n--- recent errors on this device ---\n"), notes[1].message);
  assert.ok(notes[1].message.includes(preview.trim()));
  assert.ok(!notes[1].message.includes("someone@example.com"));
  assert.deepEqual(Object.keys(notes[1]).sort(), Object.keys(notes[0]).sort(), "same fields as a note without errors");
  assert.equal(pageErrors.length, 2, "only the two errors this test raised");
  await context.close();
  console.log("PASS batch4: no option without errors; errors kept scrubbed; unticked by default and left out; ticked shows the exact text and sends it after the note");
} finally {
  await browser.close();
}
