import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { appCopy } = await import("../src/lib/appCopy.js");
const { t } = await import("../src/lib/i18n.js");
const { clockIn } = await import("../src/lib/timeWheel.js");
const { phoneReminders } = await import("../src/lib/reminderPlan.js");

const root = new URL("../mobile/", import.meta.url);
const files = ["App.js", ...readdirSync(new URL("src/", root)).filter((name) => name.endsWith(".js")).map((name) => `src/${name}`), ...readdirSync(new URL("src/day/", root)).filter((name) => name.endsWith(".js")).map((name) => `src/day/${name}`)];
const sources = Object.fromEntries(files.map((file) => [file, readFileSync(new URL(file, root), "utf8")]));

test("the app's own words exist in both languages", () => {
  assert.deepEqual(Object.keys(appCopy.en).sort(), Object.keys(appCopy.ar).sort());
  for (const [key, value] of Object.entries(appCopy.en)) assert.ok(value && appCopy.ar[key], key);
  assert.equal(t("en", "appName"), "Bakoor");
  assert.equal(t("ar", "appName"), "بكور");
});

test("every word the app asks for exists in English and in Arabic", () => {
  const missing = [];
  for (const [file, source] of Object.entries(sources)) {
    for (const [, key] of source.matchAll(/\bt\(lang\(\), "([A-Za-z0-9_]+)"/g)) {
      // Missing Arabic returns the key; missing English falls back to the Arabic.
      const same = t("en", key) === t("ar", key) && !["languageArabic", "languageEnglish"].includes(key);
      if (t("ar", key) === key || same) missing.push(`${file}: ${key}`);
    }
  }
  assert.deepEqual(missing, []);
});

test("no screen is Arabic-only any more", () => {
  for (const [file, source] of Object.entries(sources)) {
    if (file === "src/lang.js") continue;
    assert.doesNotMatch(source, /\bt\("ar"/, `${file} still asks for Arabic only`);
    assert.doesNotMatch(source, /StyleSheet\.create\(/, `${file} has a style sheet that English cannot mirror`);
    assert.doesNotMatch(source, /\bclock12\(/, `${file} shows ص/م in English`);
  }
  // The tree is redrawn in the new language.
  assert.match(sources["App.js"], /<Root key=\{`\$\{language\}-\$\{theme\}`\} \/>/);
});

test("times read AM/PM in English, also in the reminders", () => {
  assert.equal(clockIn(5 * 60 + 5, "ar"), "5:05 ص");
  assert.equal(clockIn(17 * 60 + 30, "en"), "5:30 PM");
  const day = { date: "2026-12-07", timings: { Fajr: "05:05", Sunrise: "06:30", Dhuhr: "11:46", Asr: "14:36", Maghrib: "16:55", Isha: "18:17" } };
  const [first] = phoneReminders({ days: [day], now: new Date("2026-12-07T00:00:00"), language: "en" });
  assert.ok(first, "a reminder");
  assert.doesNotMatch(`${first.title} ${first.body}`, /[؀-ۿ]/, "English reminder in English");
});

test("a habit unit the person typed is shown as written, not as a key", async () => {
  const { buildHabitTasks } = await import("../src/lib/dayPath.js");
  const habit = { id: "h1", title: "ورد القرآن", amount: 10, unit: "صفحات", frequency: "daily", status: "active" };
  for (const language of ["ar", "en"]) {
    const [task] = buildHabitTasks([habit], [], "2026-12-07", language);
    assert.ok(task, "the habit is placed");
    assert.doesNotMatch(task.title, /habitUnit_/);
    assert.match(task.title, /10 صفحات$/);
  }
  const [known] = buildHabitTasks([{ ...habit, unit: "pages" }], [], "2026-12-07", "en");
  assert.match(known.title, /10 pages$/);
});
