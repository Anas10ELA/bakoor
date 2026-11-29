import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { quickStartDay, quickStartProfile, validQuickStartPlace } = await import("../src/lib/quickStart.js");

const cairo = { Fajr: "04:40", Sunrise: "06:10", Dhuhr: "11:40", Asr: "14:40", Maghrib: "17:00", Isha: "18:20" };

test("wake 30 min before Fajr with 8 hours of sleep", () => {
  const day = quickStartDay({ wake: "before_fajr", sleepMinutes: 480, timings: cairo });
  assert.equal(day.sleep_wake_time, "04:10");
  assert.equal(day.sleep_start_time, "20:10");
  assert.equal(day.day_start_time, "04:10");
  assert.equal(day.day_end_time, "20:10");
  assert.equal(day.wake_offset_before_fajr, 30);
  assert.equal(day.fromPrayers, true);
});

test("wake after sunrise moves the whole day later", () => {
  const day = quickStartDay({ wake: "after_sunrise", sleepMinutes: 420, timings: cairo });
  assert.equal(day.sleep_wake_time, "06:40");
  assert.equal(day.sleep_start_time, "23:40");
  assert.equal(day.day_end_time, "23:40");
});

test("an early bedtime never ends the day before Isha is over", () => {
  const summer = { ...cairo, Fajr: "03:15", Isha: "21:10" };
  const day = quickStartDay({ wake: "at_fajr", sleepMinutes: 510, timings: summer });
  assert.equal(day.sleep_start_time, "18:45");
  assert.equal(day.day_end_time, "21:50");
});

test("without verified times the usual day is kept and flagged", () => {
  const day = quickStartDay({ wake: "before_fajr", sleepMinutes: 480, timings: {} });
  assert.equal(day.fromPrayers, false);
  assert.equal(day.day_start_time, "04:00");
  assert.equal(day.day_end_time, "23:00");
});

test("profile payload: manual city vs device location", () => {
  const day = quickStartDay({ timings: cairo });
  const manual = quickStartProfile({ place: { city: " Cairo ", country: "Egypt", location_source: "manual", latitude: null, longitude: null, calculation_method: 5 }, day, language: "ar", timezone: "Africa/Cairo" });
  assert.equal(manual.city, "Cairo");
  assert.equal(manual.onboarding_complete, true);
  assert.equal(manual.calculation_method, 5);
  assert.equal("fromPrayers" in manual, false);
  assert.equal("latitude" in manual, false);
  const gps = quickStartProfile({ place: { city: "Cairo", country: "Egypt", location_source: "gps", latitude: 30.04, longitude: 31.24, calculation_method: 5 }, day, language: "en", timezone: "Africa/Cairo" });
  assert.equal(gps.location_source, "gps");
  assert.equal(gps.city, "");
  assert.equal(gps.latitude, 30.04);
});

test("a place needs a city and country, or device coordinates", () => {
  assert.equal(validQuickStartPlace({ city: "", country: "Egypt", location_source: "manual", latitude: null, longitude: null }), false);
  assert.equal(validQuickStartPlace({ city: "", country: "", location_source: "gps", latitude: 30, longitude: 31 }), true);
});
