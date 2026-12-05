// Letter K (2026-12-05): the sleep helper in the phone app, on the city's clock.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { fixtureTimings } = await import("./prayerFixture.mjs");
const { sleepDefaults, sleepView, stepDuration } = await import("../src/lib/sleepView.js");

const zone = "Africa/Cairo";
const timingsFor = (date) => (date === "2026-12-07" ? null : fixtureTimings);
const base = { mode: "wake", bedtime: "22:30", wakeTime: "06:00", duration: 480, latency: 15, zone, timingsFor };

test("at 22:00 in Cairo: tomorrow's Fajr, the wake time, and the short-night plan", () => {
  const view = sleepView({ ...base, deviceNow: new Date("2026-12-05T20:00:00Z") });
  assert.equal(view.today, "2026-12-05");
  assert.equal(view.fajrDate, "2026-12-06");
  assert.equal(view.fajrToday, false);
  assert.equal(view.result.wakeTime, "06:45");
  assert.equal(view.result.dayOffset, 1);
  assert.equal(view.overlapsFajr, true, "Fajr at 05:00 falls inside 22:30–06:45");
  assert.equal(view.fajrPlan.fitsTonight, false);
  assert.equal(view.fajrPlan.wakeTime, "04:45");
  assert.equal(view.fajrPlan.sleepMinutes, 390);
  assert.equal(view.fajrPlan.napMinutes, 90);
  assert.equal(view.afterMidnight, false);
  assert.equal(view.napDate, "2026-12-06");
  assert.equal(view.napStart, 12 * 60 + 40, "after the Dhuhr prayer block");
  assert.equal(view.todayIsha, "19:00");
});

test("after midnight the next Fajr is today's, and sleeping now comes first", () => {
  const view = sleepView({ ...base, deviceNow: new Date("2026-12-05T23:30:00Z") });
  assert.equal(view.today, "2026-12-06", "01:30 in Cairo");
  assert.equal(view.fajrDate, "2026-12-06");
  assert.equal(view.afterMidnight, true);
  assert.equal(view.fajrPlan.bedtime, "01:30");
});

test("a bedtime that fits wakes 15 minutes before Fajr; no times means no Fajr card", () => {
  const view = sleepView({ ...base, mode: "bed", wakeTime: "04:45", duration: 360, deviceNow: new Date("2026-12-05T18:00:00Z") });
  assert.equal(view.result.bedtime, "22:30");
  assert.equal(view.overlapsFajr, false);
  assert.equal(view.fajrPlan.fitsTonight, true);
  const none = sleepView({ ...base, timingsFor: () => null, deviceNow: new Date("2026-12-05T18:00:00Z") });
  assert.equal(none.fajr, null);
  assert.equal(none.fajrPlan, null);
  assert.equal(none.napStart, null);
  assert.equal(sleepView({ ...base, bedtime: "", deviceNow: new Date("2026-12-05T18:00:00Z") }).result, null);
});

test("defaults come from the account, and the length stays between 1 and 12 hours", () => {
  assert.deepEqual(sleepDefaults(null), { bedtime: "22:30", wakeTime: "06:00", duration: 480, latency: 15 });
  assert.deepEqual(sleepDefaults({ sleep_start_time: "23:00", sleep_wake_time: "05:30", sleep_duration_minutes: 420, sleep_latency_minutes: 0 }), { bedtime: "23:00", wakeTime: "05:30", duration: 420, latency: 0 });
  assert.equal(stepDuration(60, -15), 60);
  assert.equal(stepDuration(720, 15), 720);
  assert.equal(stepDuration(480, 15), 495);
});
