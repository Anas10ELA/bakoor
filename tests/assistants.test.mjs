import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateSleep, parseClock, sleepContainsTime } from "../src/lib/sleep.js";
import { suggestTaskSetup } from "../src/lib/taskAssist.js";

test("wake calculation includes latency and crosses midnight", () => {
  const result = calculateSleep({ mode: "wake", time: "22:30", duration: 480, latency: 15 });
  assert.equal(result.resultTime, "06:45");
  assert.equal(result.dayOffset, 1);
  assert.equal(result.inBed, 495);
});

test("bedtime calculation uses the previous day", () => {
  const result = calculateSleep({ mode: "bed", time: "05:00", duration: 480, latency: 15 });
  assert.equal(result.resultTime, "20:45");
  assert.equal(result.dayOffset, -1);
});

test("same-day sleep and midnight boundaries", () => {
  assert.equal(calculateSleep({ mode: "wake", time: "08:00", duration: 60, latency: 0 }).dayOffset, 0);
  const result = calculateSleep({ mode: "wake", time: "16:00", duration: 480, latency: 0 });
  assert.equal(result.resultTime, "00:00");
  assert.equal(result.dayOffset, 1);
});

test("invalid values are rejected", () => {
  for (const time of ["", "24:00", "10:60", "3:00", "garbage"]) assert.equal(parseClock(time), null);
  for (const duration of [0, 721, 90.1, ""]) assert.equal(calculateSleep({ mode: "bed", time: "05:00", duration, latency: 0 }), null);
  assert.equal(calculateSleep({ mode: "bed", time: "05:00", duration: 480, latency: -1 }), null);
});

test("both directions round-trip across every hour", () => {
  for (let hour = 0; hour < 24; hour++) {
    const time = `${String(hour).padStart(2, "0")}:15`;
    const wake = calculateSleep({ mode: "wake", time, duration: 465, latency: 20 });
    assert.equal(calculateSleep({ mode: "bed", time: wake.wakeTime, duration: 465, latency: 20 }).bedtime, time);
  }
});

test("prayer overlap handles midnight and exact wake boundary", () => {
  const result = calculateSleep({ mode: "bed", time: "06:00", duration: 480, latency: 15 });
  assert.equal(sleepContainsTime(result, "05:00"), true);
  assert.equal(sleepContainsTime(result, "23:00"), true);
  assert.equal(sleepContainsTime(result, "06:00"), false);
  assert.equal(sleepContainsTime(result, "12:00"), false);
});

test("Arabic and English tasks receive editable starter estimates", () => {
  for (const title of ["مذاكرة", "study"]) {
    assert.equal(suggestTaskSetup(title).energy, "high");
    assert.equal(suggestTaskSetup(title).duration, 60);
  }
  assert.equal(suggestTaskSetup("قراءة القرآن").duration, 20);
  assert.equal(suggestTaskSetup("xyzxyz"), null);
  assert.equal(suggestTaskSetup(""), null);
});

test("assistant uses only complete measurements, ignores canceled and future tasks", () => {
  const tasks = [
    { title: "Study", status: "completed", actual_minutes: 50, energy_required: "high", scheduled_date: "2026-10-27" },
    { title: "study", status: "completed", actual_minutes: 60, scheduled_date: "2026-10-26" },
    { title: "study", status: "in_progress", actual_minutes: 2 },
    { title: "study", status: "cancelled", actual_minutes: 300 },
    { title: "study", status: "completed", actual_minutes: 400, scheduled_date: "2026-11-01" },
  ];
  const result = suggestTaskSetup(" STUDY ", tasks, "2026-10-28");
  assert.equal(result.duration, 55);
  assert.equal(result.energy, "high");
  assert.equal(result.samples, 2);
  assert.equal(result.source, "measured");
});

test("previous custom durations are kept and bounded", () => {
  const result = suggestTaskSetup("custom task", [{ title: "custom task", duration_minutes: 55, energy_required: "low" }]);
  assert.equal(result.duration, 55);
  assert.equal(result.source, "history");
  assert.equal(suggestTaskSetup("custom task", [{ title: "custom task", duration_minutes: 9999 }]).duration, 480);
});
