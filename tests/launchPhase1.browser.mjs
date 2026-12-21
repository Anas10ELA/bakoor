// Launch readiness, phase 1 (2026-11-19): Asr school choice, "Download my
// data", and the resend-code / unverified-login path on the sign-in screen.
// Prayer data and Appwrite sign-in are mocked; demo mode keeps everything in
// local storage (nothing reaches Appwrite).
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile } from "node:fs/promises";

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
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
await mkdir("test-results", { recursive: true });

const standard = { Fajr: "05:12", Sunrise: "06:30", Dhuhr: "12:10", Asr: "15:00", Maghrib: "17:45", Isha: "19:15" };
const hanafi = { ...standard, Asr: "15:40" };
function respond(url) {
  const request = new URL(url);
  const isHanafi = request.searchParams.get("school") === "1";
  return { code: 200, data: { timings: isHanafi ? hanafi : standard, date: { gregorian: { date: request.pathname.split("/").at(-1) } }, meta: { timezone: "Asia/Karachi", school: isHanafi ? "HANAFI" : "STANDARD", method: { id: Number(request.searchParams.get("method")) } } } };
}
const preference = { id: "p1-pref", onboarding_complete: true, day_start_time: "04:00", day_end_time: "23:00", city: "Lahore", country: "Pakistan", timezone: "Asia/Karachi", calculation_method: 1 };

async function openDemo(language) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "Asia/Karachi", locale: language, acceptDownloads: true });
  const requested = [];
  await context.route("https://api.aladhan.com/**", (route) => { requested.push(route.request().url()); return route.fulfill({ json: respond(route.request().url()) }); });
  await context.addInitScript(({ language, preference }) => {
    if (localStorage.getItem("p1-seed")) return;
    localStorage.setItem("p1-seed", "1");
    localStorage.setItem("bakoor-language", language);
    localStorage.setItem("bakoor-theme", "day");
    localStorage.setItem("bakoor-demo-state-v5", JSON.stringify({ preferences: [preference], tasks: [{ id: "t1", title: "Read", scheduled_date: "2026-11-19" }], blocks: [], habits: [{ id: "h1", title: "Quran" }], habitLogs: [], goals: [], reviews: [] }));
  }, { language, preference });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2026-11-19T04:00:00Z") });
  await page.goto(`${baseUrl}/?demo=1`);
  await page.waitForFunction(() => document.querySelector(".memory-workspace") && !document.querySelector(".memory-workspace").disabled);
  return { context, page, requested, errors };
}

try {
  for (const language of ["ar", "en"]) {
    const { context, page, requested, errors } = await openDemo(language);
    await openProfile(page);
    const school = page.locator('select[aria-describedby="asr-school-hint"]');
    await school.waitFor();
    assert.equal(await school.inputValue(), "0", "standard Asr is the default");
    assert.ok(!requested.some((url) => url.includes("school=")), "no school parameter for the standard Asr");
    await school.selectOption("1");
    await page.waitForFunction(() => localStorage.getItem("bakoor-asr-school-v1") === "1");
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-demo-state-v5") || "{}").preferences?.[0]?.asr_school === 1);
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("bakoor-prayer-cache-v1") || "[]").some((row) => row.key.includes("hanafi")));
    assert.ok(requested.some((url) => url.includes("school=1")), requested.join(" "));

    // Download my data (in Settings since phase 2)
    await page.locator(".settings-open").click();
    const panel = page.locator(".account-data-panel");
    await panel.scrollIntoViewIfNeeded();
    await page.screenshot({ path: `test-results/launch-phase1-profile-${language}.png`, fullPage: true });
    const [download] = await Promise.all([page.waitForEvent("download"), panel.locator("button").click()]);
    assert.match(download.suggestedFilename(), /^bakoor-demo-data-2026-11-19\.json$/);
    const file = JSON.parse(await readFile(await download.path(), "utf8"));
    assert.equal(file.format, "bakoor-account-export");
    assert.equal(file.demo, true);
    assert.equal(file.counts.tasks, 1);
    assert.equal(file.counts.habits, 1);
    assert.equal(file.data.preferences[0].asr_school, 1);
    await panel.locator('[role="status"]').waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "no horizontal scroll");
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${language}: Hanafi Asr is requested, verified and saved; data export downloads a complete file`);
  }

  for (const language of ["ar", "en"]) {
    // Sign-in with an unverified account opens the code screen; resend works
    // and then waits 60 seconds.
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: language });
    const calls = [];
    // Appwrite (appwriteAuth.js): the password sign-in is POST
    // /account/sessions/email, a new code is POST /account/tokens/email. A
    // 403 on sign-in is what AuthScreen reads as "email not confirmed yet".
    const cors = (route) => ({ "access-control-allow-origin": route.request().headers().origin || "*", "access-control-allow-credentials": "true", "access-control-allow-headers": "*" });
    await context.route(/fra\.cloud\.appwrite\.io\/v1\/account(\/sessions\/email|\/tokens\/email)?(\?|$)/, (route) => {
      const url = route.request().url();
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors(route) });
      if (!/\/(sessions|tokens)\/email/.test(url)) return route.fulfill({ status: 401, headers: cors(route), json: { message: "guest", code: 401, type: "general_unauthorized_scope" } });
      calls.push(url.includes("/tokens/email") ? "resend" : "login");
      return url.includes("/tokens/email")
        ? route.fulfill({ status: 201, headers: cors(route), json: { $id: "token-1", userId: "u-unverified", secret: "", expire: "2030-01-01T00:00:00.000+00:00" } })
        : route.fulfill({ status: 403, headers: cors(route), json: { message: "not verified", code: 403, type: "user_email_not_verified" } });
    });
    await context.addInitScript((language) => { localStorage.setItem("bakoor-language", language); localStorage.setItem("bakoor-theme", "day"); }, language);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(baseUrl);
    await page.locator('.auth-form input[type="email"]').fill("someone@example.com");
    await page.locator('.auth-form input[autocomplete="current-password"]').fill("secret-pass-1");
    await page.locator(".auth-submit").click();
    await page.locator('input[autocomplete="one-time-code"]').waitFor();
    const resend = page.locator(".auth-resend");
    assert.equal(await resend.isEnabled(), true);
    await resend.click();
    await page.locator('.form-message.success').waitFor();
    assert.equal(await resend.isDisabled(), true, "resend waits after sending");
    assert.match(await resend.innerText(), /60|59/);
    assert.deepEqual(calls, ["login", "resend"]);
    await page.screenshot({ path: `test-results/launch-phase1-verify-${language}.png`, fullPage: true });
    assert.deepEqual(errors, []);
    await context.close();
    console.log(`PASS ${language}: unverified sign-in opens the code screen; a new code can be requested once a minute`);
  }
} finally {
  await browser.close();
}
