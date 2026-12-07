// Letter Y (2026-12-07): the phone calendar's busy times as fixed blocks.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { CALENDAR_MAX_BLOCKS, PHONE_CALENDAR_KEY, calendarBlocks, calendarDayRange, readPhoneCalendar, writePhoneCalendar } = await import("../src/lib/phoneCalendar.js");
const { buildDayPathVariants } = await import("../src/lib/dayPath.js");
const { t } = await import("../src/lib/i18n.js");

const date = "2026-12-08";
const zone = "Africa/Cairo"; // UTC+2 in December
const at = (hour, minute = 0) => Date.UTC(2026, 11, 8, hour - 2, minute);
const event = (from, to, extra = {}) => ({ begin: at(...from), end: at(...to), allDay: false, busy: true, cancelled: false, ...extra });
const times = (blocks) => blocks.map((block) => `${block.start_time}-${block.end_time}`);

test("the setting is off until turned on", () => {
  const box = new Map();
  const store = { getItem: (key) => box.get(key) ?? null, setItem: (key, value) => box.set(key, value) };
  assert.equal(readPhoneCalendar(store), false);
  writePhoneCalendar(store, true);
  assert.equal(box.get(PHONE_CALENDAR_KEY), "on");
  assert.equal(readPhoneCalendar(store), true);
  writePhoneCalendar(store, false);
  assert.equal(readPhoneCalendar(store), false);
  assert.equal(readPhoneCalendar(null), false);
});

test("the day's span is on the plan zone's clock", () => {
  const { from, to } = calendarDayRange(date, zone);
  assert.equal(from, at(0));
  assert.equal(to - from, 24 * 60 * 60 * 1000);
});

test("busy, timed events become fixed blocks with a generic title", () => {
  const blocks = calendarBlocks({ events: [event([10], [11, 30])], date, zone });
  assert.deepEqual(blocks, [{
    id: `calendar-1-${date}`,
    title: t("ar", "calendarBlockTitle"),
    subtitle: t("ar", "calendarBlockSubtitle"),
    block_type: "fixed",
    scheduled_date: date,
    start_time: "10:00",
    end_time: "11:30",
    duration_minutes: 90,
    is_locked: true,
    generated_by: "calendar",
    color_key: "profile",
  }]);
  assert.equal(calendarBlocks({ events: [event([10], [11])], date, zone, language: "en" })[0].title, "Event in your calendar");
});

test("all-day, free, cancelled, broken and tiny events are left out", () => {
  const blocks = calendarBlocks({
    date,
    zone,
    events: [
      event([0], [0], { allDay: true, end: at(0) + 24 * 3600000 }),
      event([9], [10], { busy: false }),
      event([12], [13], { cancelled: true }),
      event([14], [13]),
      { begin: "x", end: at(16) },
      event([15], [15, 3]),
      null,
      event([18], [19]),
    ],
  });
  assert.deepEqual(times(blocks), ["18:00-19:00"]);
});

test("events are cut to the day and overlapping ones joined", () => {
  const blocks = calendarBlocks({
    date,
    zone,
    events: [
      event([22], [23]),
      { ...event([0], [0]), begin: at(0) - 3600000, end: at(1) }, // from yesterday 23:00
      event([9], [10]),
      event([9, 30], [11]),
      event([11], [11, 45]), // touching: joined too
      event([23, 30], [0], { end: at(0) + 25 * 3600000 }), // into tomorrow
    ],
  });
  assert.deepEqual(times(blocks), ["00:00-01:00", "09:00-11:45", "22:00-23:00", "23:30-23:59"]);
  assert.deepEqual(blocks.map((block) => block.id), [1, 2, 3, 4].map((n) => `calendar-${n}-${date}`));
});

test("at most twelve blocks", () => {
  const events = Array.from({ length: 20 }, (_, index) => event([4, index * 30], [4, index * 30 + 15]));
  assert.equal(calendarBlocks({ events, date, zone }).length, CALENDAR_MAX_BLOCKS);
  assert.deepEqual(calendarBlocks({ events: "nope", date, zone }), []);
  assert.deepEqual(calendarBlocks({ events: [event([9], [10])], zone }), []);
});

test("a meeting across Dhuhr leaves the prayer where it is", () => {
  const timings = { Fajr: "05:00", Sunrise: "06:30", Dhuhr: "12:00", Asr: "15:00", Maghrib: "17:00", Isha: "18:30" };
  const blocks = calendarBlocks({ events: [event([11], [13])], date, zone });
  const plan = buildDayPathVariants({ tasks: [], learningTasks: [], blocks, timings, dayStart: "04:00", dayEnd: "23:00", date, language: "ar", profile: {}, notBefore: null, today: date }).balanced;
  const items = plan.schedule || plan.items || plan;
  const list = Array.isArray(items) ? items : Object.values(items).flat();
  const dhuhr = list.find((item) => item.kind === "prayer" && /Dhuhr/i.test(item.prayer || item.id || ""));
  assert.ok(dhuhr, "Dhuhr is on the timeline");
  const fixed = list.filter((item) => item.kind === "fixed" && String(item.sourceId || "").startsWith("calendar-"));
  assert.ok(fixed.length >= 1);
  fixed.forEach((item) => assert.ok(item.end <= dhuhr.start || item.start >= dhuhr.end, "no calendar block over the prayer"));
});
