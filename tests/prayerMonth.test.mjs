import test from "node:test";
import assert from "node:assert/strict";
import {
  NEXT_MONTH_LEAD_DAYS, PRAYER_MONTH_PREFIX, calendarUrl, daysInMonth, missingMonths, monthKey, monthOf, nextMonth, parseMonth, pruneMonths, readDay, writeMonth,
} from "../src/lib/prayerMonth.js";
import { parsePrayerResponse, prayerRequestKey } from "../src/lib/prayerData.js";

// The app's month of prayer times in MMKV (docs/native-app-plan.md §3.1).
const mmkv = () => { const data = new Map(); return { getString: (k) => data.get(k), set: (k, v) => data.set(k, String(v)), getAllKeys: () => [...data.keys()], remove: (k) => data.delete(k), data }; };
const cairo = { city: "Cairo", country: "Egypt", method: 5, latitudeAdjustment: null, latitude: null, longitude: null, asrSchool: 0 };
const pad = (n) => String(n).padStart(2, "0");
// An AlAdhan calendar answer: one entry per day, each like a daily answer.
function calendar(month, { method = 5, skip = null, extra = null, timings = null, school = null } = {}) {
  const [year, value] = month.split("-");
  const total = daysInMonth(month);
  const data = [];
  for (let day = 1; day <= total; day += 1) {
    if (day === skip) continue;
    data.push({
      timings: timings || { Fajr: "05:00 (EET)", Sunrise: "06:20 (EET)", Dhuhr: "12:00 (EET)", Asr: "15:20 (EET)", Sunset: "17:38 (EET)", Maghrib: "17:40 (EET)", Isha: `19:${pad(day % 60)} (EET)` },
      date: { gregorian: { date: `${pad(day)}-${value}-${year}` }, hijri: { day: "1", month: { ar: "جمادى الآخرة" }, year: "1448" } },
      meta: { timezone: "Africa/Cairo", method: { id: method }, ...(school ? { school } : {}) },
    });
  }
  if (extra) data.push(extra(data[0]));
  return { code: 200, data };
}

test("months: names, lengths, the next one", () => {
  assert.equal(monthOf("2026-12-04"), "2026-12");
  assert.equal(monthOf("bad"), null);
  assert.deepEqual(["2026-02", "2028-02", "2026-12", "2026-04"].map(daysInMonth), [28, 29, 31, 30]);
  assert.equal(nextMonth("2026-12"), "2027-01");
  assert.equal(nextMonth("2027-01"), "2027-02");
});

test("the request: the website's own parameters, by city or by the device's coordinates, one call per month", () => {
  assert.equal(calendarUrl(cairo, "2026-12"), "https://api.aladhan.com/v1/calendarByCity/2026/12?city=Cairo&country=Egypt&method=5");
  const device = { ...cairo, latitude: 30.04, longitude: 31.24, latitudeAdjustment: 1, asrSchool: 1 };
  assert.equal(calendarUrl(device, "2027-02"), "https://api.aladhan.com/v1/calendar/2027/2?latitude=30.04&longitude=31.24&method=5&latitudeAdjustmentMethod=1&school=1");
  assert.throws(() => calendarUrl(cairo, "2026-13x"));
  assert.notEqual(monthKey(cairo, "2026-12"), monthKey({ ...cairo, asrSchool: 1 }, "2026-12"), "Hanafi is its own month");
  assert.ok(monthKey(cairo, "2026-12").startsWith(PRAYER_MONTH_PREFIX));
});

test("every day passes the website's daily checks; a short, doubled or wrong month is refused whole", () => {
  const days = parseMonth(calendar("2026-12"), cairo, "2026-12");
  assert.equal(Object.keys(days).length, 31);
  assert.deepEqual(days["2026-12-04"].timings, { Fajr: "05:00", Sunrise: "06:20", Dhuhr: "12:00", Asr: "15:20", Maghrib: "17:40", Isha: "19:04" });
  assert.equal(days["2026-12-04"].timezone, "Africa/Cairo");
  // The same answer the website would accept for that day.
  const entry = calendar("2026-12").data[3];
  assert.deepEqual(days["2026-12-04"], parsePrayerResponse({ code: 200, data: entry }, { ...cairo, date: "2026-12-04" }));
  assert.throws(() => parseMonth(calendar("2026-12", { skip: 15 }), cairo, "2026-12"), /INCOMPLETE/);
  assert.throws(() => parseMonth(calendar("2026-12", { extra: (first) => first }), cairo, "2026-12"), /MISMATCH/);
  assert.throws(() => parseMonth(calendar("2026-11"), cairo, "2026-12"), /MISMATCH/, "another month");
  assert.throws(() => parseMonth(calendar("2026-12", { method: 4 }), cairo, "2026-12"), /MISMATCH/, "another method");
  assert.throws(() => parseMonth({ code: 500 }, cairo, "2026-12"));
});

test("kept on the phone: today's times read with no network; nothing kept from a refused month", () => {
  const store = mmkv();
  assert.equal(readDay(store, cairo, "2026-12-04"), null);
  writeMonth(store, cairo, "2026-12", calendar("2026-12"), 1000);
  assert.equal(readDay(store, cairo, "2026-12-04").timings.Isha, "19:04");
  assert.equal(readDay(store, cairo, "2026-12-31").timings.Isha, "19:31");
  assert.equal(readDay(store, { ...cairo, asrSchool: 1 }, "2026-12-04"), null, "other settings, other month");
  assert.equal(readDay(store, cairo, "2027-01-01"), null);
  assert.throws(() => writeMonth(store, cairo, "2027-01", calendar("2027-01", { skip: 2 })));
  assert.equal(readDay(store, cairo, "2027-01-01"), null);
  store.set(monthKey(cairo, "2026-12"), "{broken");
  assert.equal(readDay(store, cairo, "2026-12-04"), null, "a broken record reads as missing (and is fetched again)");
  assert.equal(readDay(null, cairo, "2026-12-04"), null);
});

test("what to fetch: this month if missing; next month in the last week", () => {
  const store = mmkv();
  assert.deepEqual(missingMonths(store, cairo, "2026-12-04"), ["2026-12"]);
  writeMonth(store, cairo, "2026-12", calendar("2026-12"));
  assert.deepEqual(missingMonths(store, cairo, "2026-12-04"), []);
  assert.deepEqual(missingMonths(store, cairo, `2026-12-${31 - NEXT_MONTH_LEAD_DAYS}`), [], "not yet");
  assert.deepEqual(missingMonths(store, cairo, `2026-12-${32 - NEXT_MONTH_LEAD_DAYS}`), ["2027-01"]);
  writeMonth(store, cairo, "2027-01", calendar("2027-01"));
  assert.deepEqual(missingMonths(store, cairo, "2026-12-30"), []);
  assert.deepEqual(missingMonths(store, { ...cairo, city: "Alexandria" }, "2026-12-04"), ["2026-12"], "a new city starts again");
  assert.deepEqual(missingMonths(store, cairo, "bad"), []);
});

test("the store stays small: older months and other settings are dropped", () => {
  const store = mmkv();
  for (const month of ["2026-09", "2026-10", "2026-11", "2026-12", "2027-01"]) writeMonth(store, cairo, month, calendar(month));
  writeMonth(store, { ...cairo, asrSchool: 1 }, "2026-12", calendar("2026-12", { school: "HANAFI" }));
  store.set("other-app-key", "kept");
  assert.equal(pruneMonths(store, cairo, "2026-12-04"), 3);
  assert.deepEqual(store.getAllKeys().sort(), [monthKey(cairo, "2026-11"), monthKey(cairo, "2026-12"), monthKey(cairo, "2027-01"), "other-app-key"].sort());
  assert.equal(pruneMonths({ getString: () => null }, cairo, "2026-12-04"), 0, "a store without listing is left alone");
  assert.ok(Buffer.byteLength(store.data.get(monthKey(cairo, "2026-12"))) < 12000, "a month is a few kilobytes");
  assert.equal(prayerRequestKey({ ...cairo, date: "2026-12-04" }) !== prayerRequestKey({ ...cairo, date: "2026-12" }), true);
});
