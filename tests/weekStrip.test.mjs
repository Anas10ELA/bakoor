import test from "node:test";
import assert from "node:assert/strict";
import { dayCell, donePrayers, monthTitle, prayerDay, readCalendar, recordPrayerDay, weekDates, weekStartsOn, writeCalendar } from "../src/lib/weekStrip.js";

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)) };
}

test("the week holding today: Saturday first in Arabic, Sunday first in English", () => {
  // 2026-11-26 is a Thursday
  assert.deepEqual(weekDates("2026-11-26", weekStartsOn("ar")), ["2026-11-21", "2026-11-22", "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27"]);
  assert.deepEqual(weekDates("2026-11-26", weekStartsOn("en")), ["2026-11-22", "2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"]);
  assert.equal(weekDates("2026-11-21", 6)[0], "2026-11-21", "a Saturday starts its own week");
});

test("Gregorian and Hijri day numbers, in Latin digits like the rest of the app", () => {
  assert.equal(dayCell("2026-11-26", "ar", "gregorian").day, "26");
  const hijri = dayCell("2026-11-26", "ar", "hijri").day;
  assert.match(hijri, /^\d{1,2}$/);
  assert.notEqual(hijri, "26");
  assert.ok(dayCell("2026-11-26", "en").weekday.length > 0);
});

test("the title names the month, or both months when the week crosses one", () => {
  assert.match(monthTitle(weekDates("2026-11-12", 6), "en"), /^November 2026$/);
  assert.match(monthTitle(weekDates("2026-11-30", 6), "en"), /^November – December 2026$/);
  assert.match(monthTitle(weekDates("2026-11-26", 6), "ar", "hijri"), /\d{4} هـ$/);
});

test("calendar choice and the prayers of each day are kept on the device", () => {
  const storage = memoryStorage();
  assert.equal(readCalendar(storage), "gregorian");
  writeCalendar("hijri", storage);
  assert.equal(readCalendar(storage), "hijri");
  recordPrayerDay(storage, "user-a", "2026-11-25", ["Isha", "Fajr", "Asr"]);
  assert.deepEqual(prayerDay(storage, "user-a", "2026-11-25"), ["Fajr", "Asr", "Isha"]);
  assert.equal(prayerDay(storage, "user-b", "2026-11-25"), null, "accounts do not share");
  assert.deepEqual(donePrayers(new Set(["prayer-Fajr", "prayer-Fajr-next", "adhkar-morning", "prayer-Maghrib"])), ["Fajr", "Maghrib"]);
});
