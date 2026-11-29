// Phase 3 (2026-11-18): a day that ends after midnight, and Isha after midnight.
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { fixtureTimings } from "./prayerFixture.mjs";

register("./aliasHooks.mjs", import.meta.url);
const { activeDay, crossesMidnight, dayEndMinutes, dayLengthMinutes, minuteOnPlanDate, minuteToClock, prayerMinutes, validDayBounds } = await import("../src/lib/dayClock.js");
const { buildDayPath, buildDayPathVariants, buildSacredBlocks, lateDayState, minutesToTime, planningNotBefore } = await import("../src/lib/dayPath.js");
const { buildPlanSnapshot, validateSnapshot } = await import("../src/lib/dayMemory.js");
const { blockCountdown } = await import("../src/lib/countdown.js");
const { getNowState, getPrayerWindow } = await import("../src/lib/nowView.js");
const { parsePrayerResponse } = await import("../src/lib/prayerData.js");
const { dayEndForBedtime } = await import("../src/lib/sleep.js");

const date = "2026-11-18";
const task = (id, minutes, extra = {}) => ({ id, title: `Task ${id}`, status: "planned", scheduled_date: date, duration_minutes: minutes, priority: "important", energy_required: "low", ...extra });
const taskBlocks = (path) => path.schedule.filter((block) => block.kind === "task");

test("a day ending at 02:00 ends at minute 1560 of its plan date", () => {
  assert.equal(dayEndMinutes("04:00", "02:00"), 1560);
  assert.equal(dayEndMinutes("04:00", "23:00"), 1380);
  assert.equal(crossesMidnight("14:00", "06:00"), true);
  assert.equal(crossesMidnight("04:00", "23:00"), false);
  assert.equal(dayLengthMinutes("14:00", "02:00"), 720);
  assert.equal(validDayBounds("14:00", "02:00"), true);
  assert.equal(validDayBounds("10:00", "08:00"), false, "past 06:00 the next morning is not allowed");
  assert.equal(validDayBounds("04:00", "bad"), false);
  assert.equal(minuteToClock(1560), "02:00");
  assert.equal(minutesToTime(1530), "01:30");
});

test("at 01:30 a day ending at 02:00 is still yesterday's day", () => {
  const night = activeDay(new Date(2026, 10, 19, 1, 30), "04:00", "02:00");
  assert.equal(night.date, date);
  assert.equal(night.minute, 1530);
  const after = activeDay(new Date(2026, 10, 19, 2, 30), "04:00", "02:00");
  assert.equal(after.date, "2026-11-19");
  // A normal day changes at midnight as before.
  assert.equal(activeDay(new Date(2026, 10, 19, 0, 20), "04:00", "23:00").date, "2026-11-19");
  assert.equal(minuteOnPlanDate(date, new Date(2026, 10, 19, 1, 30)), 1530);
  assert.equal(planningNotBefore(date, new Date(2026, 10, 19, 1, 30)), 1530);
  assert.equal(planningNotBefore("2026-11-20", new Date(2026, 10, 19, 1, 30)), null);
});

test("tasks are planned after midnight, up to the day's end", () => {
  const path = buildDayPath({ tasks: [task("a", 20), task("b", 20)], timings: fixtureTimings, date, today: date, dayEnd: "02:00", notBefore: 23 * 60 + 50, language: "en" });
  const blocks = taskBlocks(path);
  assert.equal(path.dayEnd, 1560);
  assert.equal(blocks.length, 2);
  blocks.forEach((block) => {
    assert.ok(block.start >= 23 * 60 + 50 && block.end <= 1560, `${block.id} ${block.start}-${block.end}`);
  });
  assert.ok(blocks.some((block) => block.start >= 1440), "at least one task after midnight");
  const variants = buildDayPathVariants({ tasks: [task("a", 20)], timings: fixtureTimings, date, today: date, dayEnd: "02:00", notBefore: 1500, language: "en" });
  ["full", "balanced", "minimum"].forEach((id) => taskBlocks(variants[id]).forEach((block) => assert.ok(block.start >= 1500 && block.end <= 1560)));
});

test("a night shift until 06:00 reserves the next morning's Fajr", () => {
  const next = { ...fixtureTimings, Fajr: "05:01" };
  const tasks = Array.from({ length: 10 }, (_, index) => task(`n${index}`, 60));
  const path = buildDayPath({ tasks, timings: fixtureTimings, nextTimings: next, date, today: date, dayStart: "14:00", dayEnd: "06:00", language: "en" });
  const fajr = path.schedule.find((block) => block.id === "prayer-Fajr-next");
  assert.ok(fajr, "next Fajr is on the timeline");
  assert.equal(fajr.start, 1440 + 301);
  taskBlocks(path).forEach((block) => assert.ok(block.end <= fajr.start || block.start >= fajr.end, `${block.id} overlaps Fajr`));
  // A day that ends before the next Fajr does not get it.
  const short = buildDayPath({ tasks: [task("x", 30)], timings: fixtureTimings, date, today: date, dayEnd: "02:00", language: "en" });
  assert.ok(!short.schedule.some((block) => block.id === "prayer-Fajr-next"));
});

test("an Isha after midnight stays in order on the plan's axis", () => {
  const north = { Fajr: "02:10", Sunrise: "03:40", Dhuhr: "13:20", Asr: "17:40", Maghrib: "22:55", Isha: "00:40" };
  assert.equal(prayerMinutes(north).Isha, 1480);
  const isha = buildSacredBlocks(north, "en").find((block) => block.id === "prayer-Isha");
  assert.equal(isha.start, 1480);
  assert.equal(minutesToTime(isha.start), "00:40");
  const window = getPrayerWindow(north, 23 * 60 + 30);
  assert.equal(window.previous.key, "Maghrib");
  assert.equal(window.next.key, "Isha");
  // After Isha ends (01:20) it is late; at 23:30 it is not, though the clock reads later than "00:40".
  assert.equal(lateDayState({ minute: 23 * 60 + 30, timings: north, dayEnd: 1560 }).afterIsha, false);
  assert.equal(lateDayState({ minute: 1525, timings: north, dayEnd: 1560 }).afterIsha, true);
});

test("prayer data with Isha after midnight is accepted, up to 06:00", () => {
  const request = { city: "Oslo", country: "Norway", method: 3, date: "2026-06-20" };
  const payload = (Isha) => ({ code: 200, data: { timings: { Fajr: "02:10", Sunrise: "03:40", Dhuhr: "13:20", Asr: "17:40", Maghrib: "22:55", Isha }, date: { gregorian: { date: "20-06-2026" } }, meta: { timezone: "Europe/Oslo", method: { id: 3 } } } });
  assert.equal(parsePrayerResponse(payload("00:40"), request).timings.Isha, "00:40");
  assert.throws(() => parsePrayerResponse(payload("07:00"), request));
});

test("a saved plan that runs past midnight is valid, but not past its end", () => {
  const schedule = [{ id: "late", kind: "task", title: "Late", start: 1500, end: 1550, duration: 50 }];
  const snapshot = buildPlanSnapshot({ schedule, completedIds: new Set(), actualByBlock: {}, dayStart: "04:00", dayEnd: "02:00", variant: "full", energy: "medium", language: "en", timezone: "Africa/Cairo" });
  assert.equal(validateSnapshot(snapshot).day_end, "02:00");
  const tooLate = { ...snapshot, schedule: [{ ...schedule[0], start: 1570, end: 1600, duration: 30 }] };
  assert.throws(() => validateSnapshot(tooLate), /INVALID_PLAN/);
  assert.throws(() => validateSnapshot({ ...snapshot, day_end: "08:00" }), /INVALID_PLAN/);
});

test("the countdown and the Now screen follow yesterday's plan after midnight", () => {
  const now = new Date(2026, 10, 19, 1, 30);
  const block = { id: "late", kind: "task", start: 1500, end: 1560, duration: 60 };
  const countdown = blockCountdown(block, now, false, date);
  assert.equal(countdown.phase, "active");
  assert.equal(countdown.remainingSeconds, 30 * 60);
  assert.equal(blockCountdown(block, now, false, "2026-11-10").phase, "elapsed");
  const state = getNowState({ schedule: [block], completedIds: new Set(), minute: 1530, dayStart: "04:00", dayEnd: "02:00", timings: fixtureTimings, approved: true });
  assert.equal(state.current?.id, "late");
  assert.equal(state.mode, "current");
});

test("a bedtime after midnight can end the planned day", () => {
  assert.equal(dayEndForBedtime("00:30", "19:00", "04:00"), "00:30");
  assert.equal(dayEndForBedtime("03:30", "19:00", "04:00"), null, "too close to the day's start");
  assert.equal(dayEndForBedtime("00:30", "19:00"), null, "without the day's start, as before");
  assert.equal(dayEndForBedtime("22:30", "19:00", "04:00"), "22:30");
});
