// Post-beta batch 5 (2026-12-11): habits to build, after «العادات الذرية»
// and «قوة العادات»: identity, setup, never miss twice, the Goldilocks rule.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const growth = await import("../src/lib/habitGrowth.js");
const { phoneReminders } = await import("../src/lib/reminderPlan.js");
const { APPWRITE_TABLES } = await import("../src/lib/appwriteRows.js");
const { t } = await import("../src/lib/i18n.js");

const today = "2026-12-11";
const read = { id: "read", title: "قراءة", category: "knowledge", amount: 10, unit: "pages", minimum_amount: 2, preferred_anchor: "after_asr", repeat_days: [0, 1, 2, 3, 4, 5, 6], active: true, created_date: "2026-11-01" };
const back = (days) => new Date(Date.UTC(2026, 11, 11 - days, 12)).toISOString().slice(0, 10);
const log = (date, amount, habit = read) => ({ habit_id: habit.id, log_date: date, actual_amount: amount, actual_unit: habit.unit });

test("identity and setup fit their two columns; Zayd's wait is kept on edit", () => {
  const extras = growth.buildExtras({ identity: "  أنا شخص  يقرأ كل يوم ", prep: "الكتاب على المكتب", pair: "" });
  assert.deepEqual(extras, { habit_identity: "أنا شخص يقرأ كل يوم", habit_setup: JSON.stringify({ prep: "الكتاب على المكتب" }) });
  assert.deepEqual(Object.keys(extras).filter((key) => !APPWRITE_TABLES.Habit.columns.includes(key)), []);
  const snoozed = { ...read, habit_setup: JSON.stringify({ prep: "x", snooze: "2026-12-20" }) };
  assert.equal(growth.readSetup({ habit_setup: growth.buildExtras({ prep: "y" }, snoozed).habit_setup }).snooze, "2026-12-20");
  // Long text is cut; the whole JSON stays within 300 characters.
  const long = growth.buildExtras({ identity: "ع".repeat(400), prep: "\"".repeat(200), pair: "ب".repeat(200) }, snoozed);
  assert.equal(long.habit_identity.length, 150);
  assert.ok(long.habit_setup.length <= 300, String(long.habit_setup.length));
  assert.deepEqual(growth.readSetup({ habit_setup: "not json" }), { prep: "", pair: "", snooze: null });
  assert.equal(growth.buildExtras({}).habit_setup, "");
});

test("every day done is a vote, counted in Arabic words", () => {
  assert.equal(growth.identityVotes(read, [log(back(1), 10), log(back(2), 2), log(back(3), 1), log(back(1), 10)]), 2);
  assert.deepEqual([1, 2, 3, 11].map((n) => growth.votesLabel(n)), ["صوت واحد", "صوتان", "3 أصوات", "11 صوتاً"]);
});

test("never miss twice: after a missed due day, the minimum is enough today", () => {
  assert.equal(growth.comeback(read, [log(back(2), 10)], today), "yesterday");
  assert.equal(growth.comeback(read, [], today), "twice");
  assert.equal(growth.comeback(read, [log(back(1), 10)], today), null);
  // Done today, paused, or not due today: nothing to say.
  assert.equal(growth.comeback(read, [log(today, 2)], today), null);
  assert.equal(growth.comeback({ ...read, active: false }, [], today), null);
  // A Sunday-and-Wednesday habit: the last due day was Wednesday (Dec 9).
  const twice = { ...read, repeat_days: [0, 3, 5] }; // Sun, Wed, Fri; today is a Friday
  assert.equal(growth.comeback(twice, [log("2026-12-06", 10, twice)], today), "last");
  // A habit begun yesterday and missed once is not «twice».
  assert.equal(growth.comeback({ ...read, created_date: back(1) }, [], today), "yesterday");
});

test("Goldilocks: a little more after two weeks in full, a little less after three misses", () => {
  const full = Array.from({ length: 14 }, (_, index) => log(back(index + 1), 10));
  assert.deepEqual(growth.difficultyAdvice(read, full, today), { kind: "raise", amount: 11, days: 14 });
  // A minimum day in the fortnight: no raise.
  assert.equal(growth.difficultyAdvice(read, [...full.slice(1), log(back(1), 2)], today), null);
  const sparse = [log(back(1), 10), log(back(3), 10), log(back(5), 10), log(back(7), 10)];
  assert.deepEqual(growth.difficultyAdvice(read, sparse, today), { kind: "ease", amount: 7, missed: 3 });
  // Never under the minimum; nothing to ease at the minimum already.
  assert.equal(growth.difficultyAdvice({ ...read, amount: 2 }, [], today), null);
  // Too new, paused, a habit to break, or within Zayd's wait: nothing.
  assert.equal(growth.difficultyAdvice({ ...read, created_date: back(3) }, [], today), null);
  assert.equal(growth.difficultyAdvice({ ...read, active: false }, [], today), null);
  assert.equal(growth.difficultyAdvice({ ...read, habit_type: "break" }, [], today), null);
  assert.equal(growth.difficultyAdvice({ ...read, habit_setup: JSON.stringify({ snooze: "2026-12-20" }) }, [], today), null);
  // Minutes: the booked time follows the target, within 240.
  const walk = { ...read, id: "walk", unit: "minutes", amount: 230, minimum_amount: 10, duration_minutes: 230, minimum_duration_minutes: 10 };
  const walked = Array.from({ length: 14 }, (_, index) => log(back(index + 1), 230, walk));
  const advice = growth.difficultyAdvice(walk, walked, today);
  assert.deepEqual(advice, { kind: "raise", amount: 240, days: 14 });
  const changes = growth.adviceChanges(walk, advice, today);
  assert.equal(changes.duration_minutes, 240);
  assert.equal(growth.readSetup(changes).snooze, "2026-12-25");
  assert.equal(growth.readSetup(growth.snoozeChanges(read, today)).snooze, "2026-12-25");
});

test("the setup step rides on its prayer's reminder", () => {
  const habits = [
    { ...read, habit_setup: JSON.stringify({ prep: "الكتاب مفتوح على المكتب" }) },
    { ...read, id: "b", preferred_anchor: "morning", habit_setup: JSON.stringify({ prep: "لا صلاة لها" }) },
    { ...read, id: "c", habit_type: "break", habit_setup: JSON.stringify({ prep: "x" }) },
  ];
  const preps = growth.prepsByPrayer(habits);
  assert.deepEqual(preps, { Asr: ["الكتاب مفتوح على المكتب"] });
  const day = { date: "2026-12-12", timings: { Fajr: "05:08", Sunrise: "06:35", Dhuhr: "11:48", Asr: "14:37", Maghrib: "16:56", Isha: "18:19" } };
  const items = phoneReminders({ days: [day], now: new Date("2026-12-12T00:00:00"), preps });
  const asr = items.find((item) => item.prayer === "Asr" && item.kind === "prayer");
  assert.match(asr.body, /\nجهّز: الكتاب مفتوح على المكتب$/);
  assert.doesNotMatch(items.find((item) => item.prayer === "Dhuhr" && item.kind === "prayer").body, /جهّز/);
  // Without preps, the reminder is as before.
  assert.doesNotMatch(phoneReminders({ days: [day], now: new Date("2026-12-12T00:00:00") }).find((item) => item.prayer === "Asr").body, /\n/);
});

test("every new line exists in both languages", () => {
  const keys = [
    ...Object.values(growth.PREP_IDEAS).flat(), "habitCloserTitle", "habitIdentityLabel", "habitPrepLabel", "habitPairLabel",
    "habitIdentityLine", "habitPrepLine", "habitPairLine", "habitPrepReminder", "comeback_yesterday", "comeback_last", "comeback_twice",
    "habitMinimumNow", "zaidRaise", "zaidEase", "zaidAdjust", "zaidLater", "zaidAdjusted",
  ];
  for (const language of ["ar", "en"]) for (const key of keys) assert.notEqual(t(language, key), key, `${language}:${key}`);
});
