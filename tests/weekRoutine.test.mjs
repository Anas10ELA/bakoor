import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { fixtureTimings } from "./prayerFixture.mjs";

register("./aliasHooks.mjs", import.meta.url);
const { encodeBlueprint, readBlueprintHash, starterBlueprint } = await import("../src/lib/blueprint.js");
const { STARTER_TEMPLATES } = await import("../src/lib/starterTemplates.js");
const { SITE_ORIGIN, blueprintFromUrl, blueprintRecords, copyDayChanges, forkPreviewFor, habitDaysList, shareUrl, weekDay, weekOrder } = await import("../src/lib/weekRoutine.js");

const date = "2026-11-17"; // a Tuesday
const habits = [
  { id: "h1", title: "أذكار الصباح", duration_minutes: 10, preferred_anchor: "after_fajr", repeat_days: [] , active: true },
  { id: "h2", title: "سورة الكهف", duration_minutes: 20, preferred_anchor: "after_fajr", repeat_days: [5], active: true },
  { id: "h3", title: "مشي", duration_minutes: 30, preferred_anchor: "after_asr", repeat_days: [0, 2, 4], active: true },
  { id: "h4", title: "موقوفة", duration_minutes: 15, preferred_anchor: "after_isha", repeat_days: [], active: false },
];

test("the week view: a weekday's habits by prayer, every-day habits included, paused ones left out", () => {
  assert.deepEqual(weekOrder(6), [6, 0, 1, 2, 3, 4, 5]);
  const tuesday = weekDay(habits, 2);
  assert.deepEqual(tuesday.habits.map((habit) => habit.id), ["h1", "h3"]);
  assert.equal(tuesday.minutes, 40);
  assert.deepEqual(tuesday.groups.map((group) => group.anchor), ["after_fajr", "after_asr"]);
  assert.deepEqual(weekDay(habits, 5).habits.map((habit) => habit.id), ["h1", "h2"]);
  assert.equal(habitDaysList(habits[0]), null);
  assert.deepEqual(habitDaysList(habits[2]), [0, 2, 4]);
});

test("copying a day adds the chosen days to that day's own habits only", () => {
  const changes = copyDayChanges(habits, 2, [6, 1]);
  assert.deepEqual(changes, [{ id: "h3", changes: { repeat_days: [0, 1, 2, 4, 6], frequency_per_week: 5 } }]);
  // Already there: nothing to save.
  assert.deepEqual(copyDayChanges(habits, 2, [0, 4]), []);
  // A day with only every-day habits copies nothing.
  assert.deepEqual(copyDayChanges(habits, 3, [1]), []);
});

test("a template link is read from the website's address or the app's, and the app shares the website's", () => {
  const blueprint = { name: "روتيني", author: "أنس", items: [{ title: "قراءة 📖", minutes: 20, anchor: "after_isha", category: "knowledge", minimum: 5 }] };
  const url = shareUrl(blueprint);
  assert.ok(url.startsWith(`${SITE_ORIGIN}/#bp=`));
  assert.equal(blueprintFromUrl(url).items[0].title, "قراءة 📖");
  assert.equal(blueprintFromUrl(`bakoor://open${url.slice(url.indexOf("#"))}`).name, "روتيني");
  assert.equal(blueprintFromUrl(SITE_ORIGIN), null);
  assert.equal(blueprintFromUrl("https://example.com/#bp=bad"), null);
});

test("links are the same bytes without TextEncoder/TextDecoder (the phone's engine)", () => {
  const blueprint = { name: "روتين يوم الجمعة", items: [{ title: "الصلاة على النبي ﷺ", minutes: 10, anchor: "after_asr", category: "worship", minimum: 5 }, { title: "ورد 🌙", minutes: 15, anchor: "after_fajr", category: "worship", minimum: 5 }] };
  const withEncoder = encodeBlueprint(blueprint);
  const { TextEncoder: Encoder, TextDecoder: Decoder } = globalThis;
  try {
    delete globalThis.TextEncoder;
    delete globalThis.TextDecoder;
    assert.equal(encodeBlueprint(blueprint), withEncoder);
    assert.deepEqual(readBlueprintHash(`#bp=${withEncoder}`).items.map((item) => item.title), ["الصلاة على النبي ﷺ", "ورد 🌙"]);
    // Half an emoji (a title cut at its limit) does not break the link.
    assert.equal(readBlueprintHash(`#bp=${encodeBlueprint({ name: "x", items: [{ title: "ab\uD83C", minutes: 10, anchor: "after_isha", category: "personal" }] })}`).items[0].title, "ab\uD83C");
  } finally {
    globalThis.TextEncoder = Encoder;
    globalThis.TextDecoder = Decoder;
  }
});

test("the template preview places items with the planner, after the day's own work", () => {
  const items = STARTER_TEMPLATES.find((template) => template.id === "reading").items;
  const data = { tasks: [], habits: [habits[0]], habitLogs: [], blocks: [] };
  const preview = forkPreviewFor(items, { date, today: date, data, timings: fixtureTimings, rules: undefined, language: "ar" });
  assert.deepEqual(preview.map((item) => item.status), ["fits", "fits", "fits"]);
  assert.ok(preview.every((item) => Number.isFinite(item.start)));
  // A habit they already have is a duplicate, off by default.
  const twice = forkPreviewFor([{ title: "أذكار الصباح", minutes: 10, anchor: "after_fajr", category: "worship", minimum: 5 }], { date, today: date, data, timings: fixtureTimings, language: "ar" });
  assert.equal(twice[0].status, "duplicate");
  assert.equal(twice[0].on, false);
  // No prayer times yet: everything stays on, without a time.
  const waiting = forkPreviewFor(items, { date, today: date, data, timings: null, language: "ar" });
  assert.ok(waiting.every((item) => item.status === "fits" && item.start === null && item.on));
});

test("adding a template: habits for the week or chosen days, tasks for one date", () => {
  const friday = starterBlueprint(STARTER_TEMPLATES.find((template) => template.id === "friday"));
  assert.equal(friday.author, "بكور");
  const weekly = blueprintRecords(friday.items, { mode: "weekly", days: [5] });
  assert.ok(weekly.every(({ entity, record }) => entity === "Habit" && record.repeat_days.join() === "5" && record.frequency_per_week === 1));
  const week = blueprintRecords([{ title: "مشي", minutes: 30, anchor: "after_asr", category: "health", minimum: 10, days: [0, 3] }], { mode: "week" });
  assert.deepEqual(week[0].record.repeat_days, [0, 3]);
  const day = blueprintRecords(friday.items, { mode: "date", date });
  assert.ok(day.every(({ entity, record }) => entity === "Task" && record.scheduled_date === date && record.status === "planned"));
  assert.equal(day[1].record.period_anchor, "after_fajr"); // «morning» follows Fajr in a task
});
