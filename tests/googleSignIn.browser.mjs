import assert from "node:assert/strict";
import { createRequire } from "node:module";

// «المتابعة عبر Google» (2026-11-30): the button is on sign-in and sign-up
// only, below the submit button after «أو»; a tap (or Enter from the keyboard)
// sends the page once to Appwrite's Google sign-in (OAuth2 token flow,
// appwriteAuth.js) with this page as the way back; offline and an app's own
// browser get their own message instead; a cancelled sign-in comes back with
// its own message and a clean address. The trip itself is stopped at
// /v1/account/tokens/oauth2/google: nothing reaches Appwrite or Google.
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const browser = await chromium.launch({ headless: true, channel: process.env.BROWSER_CHANNEL || "msedge" });
const baseUrl = process.env.TEST_URL || "http://127.0.0.1:5173";
const GOOGLE_TRIP = /fra\.cloud\.appwrite\.io\/v1\/account\/tokens\/oauth2\/google/;
const INSTAGRAM = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 357.0.0.25.101";

async function open({ userAgent, path = "/" } = {}) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, locale: "ar", serviceWorkers: "block", ...(userAgent ? { userAgent } : {}) });
  // The sign-in screen asks for no prayer times; any request is refused.
  await context.route("https://api.aladhan.com/**", (route) => route.abort());
  await context.addInitScript(() => { localStorage.setItem("bakoor-language", "ar"); });
  const trips = [];
  await context.route(GOOGLE_TRIP, (route) => { trips.push(route.request().url()); return route.fulfill({ contentType: "text/html", body: "<p id=google-door>Google</p>" }); });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(`${baseUrl}${path}`);
  await page.locator(".auth-form").waitFor();
  return { context, page, trips, errors };
}

try {
  // Placement, look and the trip.
  {
    const { context, page, trips, errors } = await open();
    const button = page.locator(".google-button");
    assert.equal((await button.innerText()).trim(), "المتابعة عبر Google");
    assert.equal(await button.evaluate((el) => el.tagName), "BUTTON");
    assert.equal(await button.locator("svg.google-mark path").count(), 4, "Google's four-colour G");
    const look = await button.evaluate((el) => { const s = getComputedStyle(el); return { bg: s.backgroundColor, height: el.getBoundingClientRect().height }; });
    const submit = await page.locator(".auth-submit").evaluate((el) => el.getBoundingClientRect().height);
    assert.equal(look.bg, "rgb(255, 255, 255)");
    assert.ok(Math.abs(look.height - submit) <= 2, `as tall as «دخول» (${look.height} / ${submit})`);
    const order = await page.locator(".auth-form").evaluate((form) => [...form.querySelectorAll(".auth-submit, .auth-or, .google-button")].map((el) => el.className.split(" ").pop()));
    assert.deepEqual(order, ["auth-submit", "auth-or", "google-button"], "submit, «أو», Google");
    await page.screenshot({ path: "test-results/google-sign-in.png" });
    // Sign-up shows it too; the reset form does not.
    await page.locator(".auth-switch button").click();
    assert.equal(await page.locator(".google-button").count(), 1, "on sign-up");
    await page.locator(".auth-switch button").click();
    await page.locator(".form-link").first().click();
    assert.equal(await page.locator(".google-button").count(), 0, "not on the reset form");
    await page.locator(".auth-switch button").click();
    // Keyboard: Tab to it, Enter. A second press while leaving does nothing.
    const here = page.url();
    await page.locator(".google-button").focus();
    assert.equal(await page.evaluate(() => document.activeElement?.className), "google-button");
    await Promise.all([page.waitForURL(GOOGLE_TRIP), page.keyboard.press("Enter")]);
    await page.locator("#google-door").waitFor();
    assert.equal(trips.length, 1, "one trip");
    const trip = new URL(trips[0]);
    assert.equal(trip.searchParams.get("project"), "bakoor");
    const back = new URL(trip.searchParams.get("success"));
    assert.equal(trip.searchParams.get("failure"), back.href, "a cancel comes back to the same page");
    assert.equal(back.pathname, "/", "back to this page");
    assert.ok(back.searchParams.get("bakoor_oauth"), "with this tab's state, so no one else's link signs it in");
    back.searchParams.delete("bakoor_oauth");
    assert.equal(back.href, here, "the page's own address, as it was");
    assert.deepEqual(errors, []);
    await context.close();
  }

  // A double tap leaves once and the button says it is leaving.
  {
    const { context, page, trips } = await open();
    await context.route(GOOGLE_TRIP, async (route) => { trips.push(route.request().url()); await new Promise((resolve) => setTimeout(resolve, 800)); return route.fulfill({ contentType: "text/html", body: "<p id=google-door>Google</p>" }); });
    await page.locator(".google-button").dblclick();
    await page.waitForTimeout(150);
    if (await page.locator(".google-button").count()) assert.match(await page.locator(".google-button").innerText(), /ننقلك إلى Google/);
    await page.locator("#google-door").waitFor();
    assert.equal(trips.length, 1, "one trip for two taps");
    await context.close();
  }

  // Offline: a message, no trip.
  {
    const { context, page, trips } = await open();
    await context.setOffline(true);
    await page.locator(".google-button").click();
    assert.equal((await page.locator(".form-message.error").innerText()).trim(), "الدخول عبر Google يحتاج اتصالاً بالإنترنت.");
    assert.equal(trips.length, 0);
    await context.close();
  }

  // Inside Instagram's browser: a message and «انسخ الرابط», no trip.
  {
    const { context, page, trips } = await open({ userAgent: INSTAGRAM });
    await page.locator(".google-button").click();
    assert.match(await page.locator(".form-message.error").innerText(), /لا يسمح بالدخول من متصفح داخل تطبيق/);
    // The copy action is inside the message card, and nowhere else.
    assert.equal(await page.locator(".google-message .form-message-action").filter({ hasText: "انسخ رابط بكور" }).count(), 1);
    assert.equal(await page.locator("button").filter({ hasText: "انسخ رابط بكور" }).count(), 1);
    assert.equal(trips.length, 0);
    await context.close();
  }

  // Back from Google, cancelled: its own message, and the address is clean.
  {
    const { context, page } = await open({ path: "/?error=access_denied" });
    assert.equal((await page.locator(".form-message.error").innerText()).trim(), "ألغيت الدخول عبر Google. جرّب مرة أخرى، أو ادخل بالبريد وكلمة المرور.");
    assert.doesNotMatch(page.url(), /error=/);
    await context.close();
  }
  console.log("PASS googleSignIn: white button with Google's G under «دخول» after «أو» (sign-in and sign-up, not reset); Enter leaves once to Appwrite's Google sign-in with this page (and this tab's state) as the way back; offline and Instagram's browser get their own message; a cancel comes back with its own message and a clean address");
} finally {
  await browser.close();
}
