import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// The privacy page says what the Android app does; these tie each claim to
// the code, so a change in the app breaks the test until the page follows.
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const page = read("public/privacy.html");
const mobile = ["mobile/App.js", ...readdirSync(new URL("../mobile/src/", import.meta.url)).filter((name) => name.endsWith(".js")).map((name) => `mobile/src/${name}`)].map(read).join("\n");
const dependencies = Object.keys(JSON.parse(read("mobile/package.json")).dependencies);

test("the privacy page describes the Android app in both languages", () => {
  assert.match(page, /<h2 id="android">في تطبيق أندرويد<\/h2>/);
  assert.match(page, /<h2 id="android-en">In the Android app<\/h2>/);
  // Accounts in Appwrite, in Frankfurt: the endpoint the app talks to.
  assert.match(read("mobile/src/backend.js"), /APPWRITE_ENDPOINT = "https:\/\/fra\.cloud\.appwrite\.io\/v1"/);
  assert.match(page, /Appwrite، على خوادمها في فرانكفورت/);
  assert.match(page, /Appwrite, on its servers in Frankfurt/);
  // Google sign-in names both platforms.
  assert.match(page, /لمنصة Base44 في الموقع، ولمنصة Appwrite في تطبيق أندرويد/);
  assert.match(page, /to Base44 on the website, and to Appwrite in the Android app/);
});

test("each claim about the app matches its code", () => {
  // Three months of prayer times are kept (prayerMonth.js pruneMonths).
  assert.match(read("src/lib/prayerMonth.js"), /\[previous, month, nextMonth\(month\)\]/);
  assert.match(page, /الشهر الماضي والحالي والقادم فقط/);
  // No push notifications: the app never asks for a push token.
  assert.doesNotMatch(mobile, /PushToken/);
  assert.match(page, /we send no push notifications/);
  // No GPS: when expo-location arrives (letter V), this page must change.
  assert.ok(!dependencies.includes("expo-location"), "the app uses location now: update the privacy page");
  assert.match(page, /لا يستعمل التطبيق موقع الهاتف \(GPS\)/);
  // No analytics or ads packages.
  for (const name of dependencies) assert.doesNotMatch(name, /analytics|firebase|sentry|ads|amplitude|mixpanel|segment/i, name);
  // Sign-out cancels what was scheduled.
  assert.match(read("mobile/src/reminders.js"), /export async function stopReminders\(\) \{\r?\n  try \{ storage\.remove\(INPUTS_KEY\); storage\.remove\(SIGNATURE_KEY\);/);
  assert.match(page, /ويلغي التنبيهات المجدولة ومنبّه الفجر/);
});
