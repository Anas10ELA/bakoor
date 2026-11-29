import assert from "node:assert/strict";
import test from "node:test";
import { getNowState, getPrayerWindow } from "../src/lib/nowView.js";

const timings = { Fajr: "05:00", Dhuhr: "12:00", Asr: "15:20", Maghrib: "17:40", Isha: "19:00" };
const schedule = [
  { id: "prayer-Fajr", kind: "prayer", start: 300, end: 345 },
  { id: "adhkar-morning", kind: "adhkar", start: 345, end: 360 },
  { id: "study", kind: "task", start: 360, end: 405 },
  { id: "prayer-Asr", kind: "prayer", start: 920, end: 960 },
  { id: "adhkar-evening", kind: "adhkar", start: 960, end: 975 },
];
const state = (minute, extra = {}) => getNowState({ minute, schedule, timings, approved: true, dayStart: "04:00", dayEnd: "23:00", ...extra });

test("prayer windows transition at adhan, not a minute late", () => {
  assert.equal(getPrayerWindow(timings, 299).next.key, "Fajr");
  assert.equal(getPrayerWindow(timings, 300).previous.key, "Fajr");
  assert.equal(getPrayerWindow(timings, 300).progress, 0);
  assert.equal(getPrayerWindow(timings, 920).previous.key, "Asr");
});
test("after Isha never claims today's Fajr is tomorrow's exact time", () => {
  assert.equal(getPrayerWindow(timings, 1200).next, null);
  assert.equal(getPrayerWindow(timings, 0).previous, null);
});
test("approved prayer reservations define the header without moving the plan", () => {
  const before = JSON.stringify(schedule);
  assert.equal(getPrayerWindow({ ...timings, Asr: "15:30" }, 925, schedule).previous.minute, 920);
  assert.equal(JSON.stringify(schedule), before);
});
test("invalid or unordered prayer times do not yield misleading periods", () => {
  assert.equal(getPrayerWindow({ ...timings, Asr: "00:00" }, 900), null);
  assert.equal(getPrayerWindow({ ...timings, Fajr: "25:00" }, 900), null);
  assert.equal(getPrayerWindow({}, 900), null);
});
test("prayer ends at 45 minutes then dhikr then the scheduled task", () => {
  assert.equal(state(344).current.id, "prayer-Fajr");
  assert.equal(state(345).current.id, "adhkar-morning");
  assert.equal(state(360).current.id, "study");
  assert.equal(state(405).current, null);
});
test("completed prayer keeps its reservation, never offers early deep work", () => {
  const completedIds = new Set(["prayer-Fajr"]);
  assert.equal(state(310, { completedIds }).current.id, "prayer-Fajr");
  assert.equal(completedIds.size, 1);
});
test("gaps show only a future task, never replay earlier unfinished work", () => {
  const result = state(600);
  assert.equal(result.mode, "space");
  assert.equal(result.current, null);
  assert.equal(result.next.id, "prayer-Asr");
  assert.equal(result.pendingCount, 1);
});
test("no approved plan means no actionable proposed task", () => {
  const result = state(370, { approved: false });
  assert.equal(result.mode, "unplanned");
  assert.equal(result.current, null);
  assert.equal(result.next, null);
});
test("wind-down does not remove a current task or alter its completion", () => {
  assert.equal(state(1340).mode, "closing");
  assert.equal(state(1380).mode, "rest");
  assert.equal(state(120).mode, "rest");
  assert.equal(state(1340, { schedule: [{ id: "late", kind: "task", start: 1330, end: 1350 }] }).current.id, "late");
  assert.equal(state(1400).pendingCount, 1);
});
test("prayers take priority over overlapping legacy data", () => {
  assert.equal(state(310, { schedule: [{ id: "bad", kind: "task", start: 290, end: 320 }, ...schedule] }).current.id, "prayer-Fajr");
});
