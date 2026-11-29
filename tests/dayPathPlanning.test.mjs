import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { fixtureTimings } from "./prayerFixture.mjs";

register("./aliasHooks.mjs", import.meta.url);
const { buildDayPathVariants, rescueRemainingDay } = await import("../src/lib/dayPath.js");

const date = "2026-11-17";
const task = (id, minutes, extra = {}) => ({ id, title: `Task ${id}`, status: "planned", scheduled_date: date, duration_minutes: minutes, minimum_duration_minutes: 15, priority: "important", energy_required: "medium", ...extra });

test("minimum proposal shows the time each shortened task leaves unscheduled", () => {
  const { minimum, full } = buildDayPathVariants({ tasks: [task("a", 90), task("b", 60)], timings: fixtureTimings, date, language: "en" });
  const blocks = minimum.schedule.filter((block) => block.kind === "task");
  assert.equal(blocks.length, 2);
  const a = blocks.find((block) => block.sourceId === "a");
  assert.equal(a.isMinimum, true);
  assert.equal(a.duration, 15);
  assert.equal(a.originalMinutes, 90);
  assert.equal(a.unscheduledMinutes, 75);
  assert.equal(blocks.find((block) => block.sourceId === "b").unscheduledMinutes, 45);
  assert.equal(minimum.capacity.shortenedMinutes, 120);
  assert.deepEqual(minimum.shortened.map((item) => [item.taskId, item.unscheduledMinutes]).sort(), [["a", 75], ["b", 45]]);
  assert.equal(full.capacity.shortenedMinutes, undefined);
  assert.deepEqual(full.shortened, []);
});

test("a task whose minimum equals its full length leaves nothing unscheduled", () => {
  const { minimum } = buildDayPathVariants({ tasks: [task("short", 15)], timings: fixtureTimings, date, language: "en" });
  const block = minimum.schedule.find((item) => item.kind === "task");
  assert.equal(block.unscheduledMinutes, 0);
  assert.equal(minimum.capacity.shortenedMinutes, 0);
  assert.deepEqual(minimum.shortened, []);
});

test("balanced proposal reports leftover only for tasks it shortened", () => {
  const tasks = [task("big", 600, { priority: "essential" }), task("huge", 600, { priority: "important" })];
  const { balanced } = buildDayPathVariants({ tasks, timings: fixtureTimings, date, language: "en" });
  const shortenedBlocks = balanced.schedule.filter((block) => block.kind === "task" && block.isMinimum);
  assert.ok(shortenedBlocks.length >= 1);
  shortenedBlocks.forEach((block) => assert.equal(block.unscheduledMinutes, block.originalMinutes - block.duration));
  assert.equal(balanced.capacity.shortenedMinutes, balanced.shortened.reduce((sum, item) => sum + item.unscheduledMinutes, 0));
});

test("minimum rescue shows the time left unscheduled on each shortened block", () => {
  const schedule = [{ id: "task-x-1", sourceId: "x", title: "X", kind: "task", start: 600, end: 690, duration: 90 }];
  const result = rescueRemainingDay({ schedule, tasks: [task("x", 90)], currentMinute: 500, dayStart: 240, dayEnd: 1380, useMinimum: true, language: "en" });
  const block = result.schedule.find((item) => item.kind === "task");
  assert.equal(block.isMinimum, true);
  assert.equal(block.duration, 15);
  assert.equal(block.unscheduledMinutes, 75);
  assert.equal(result.savedMinutes, 75);
});

const { buildDayPath, findPrayerConflict, splitAroundPrayers } = await import("../src/lib/dayPath.js");
const personal = (id, start_time, end_time, extra = {}) => ({ id, title: `Block ${id}`, block_type: "fixed", generated_by: "user", scheduled_date: date, start_time, end_time, ...extra });
const prayerOverlaps = (path) => path.fixed.filter((block) => path.sacred.some((prayer) => prayer.kind === "prayer" && block.start < prayer.end && block.end > prayer.start));

test("a new personal block that overlaps a prayer is detected", () => {
  // Dhuhr in the fixture is 12:00 for 40 minutes.
  const conflict = findPrayerConflict(11 * 60 + 30, 12 * 60 + 10, fixtureTimings, "en");
  assert.equal(conflict?.id, "prayer-Dhuhr");
  assert.equal(findPrayerConflict(12 * 60 + 40, 13 * 60, fixtureTimings, "en"), null);
  assert.equal(findPrayerConflict(11 * 60, 12 * 60, fixtureTimings, "en"), null);
  assert.equal(findPrayerConflict(11 * 60, 13 * 60, {}, "en"), null);
});

test("an existing personal block is cut around the prayer it covers", () => {
  const path = buildDayPath({ blocks: [personal("gym", "11:30", "13:00")], timings: fixtureTimings, date, language: "en" });
  assert.deepEqual(path.fixed.map((block) => [block.id, block.start, block.end]), [
    ["fixed-gym", 690, 720],
    ["fixed-gym-2", 760, 780],
  ]);
  assert.ok(path.fixed.every((block) => block.trimmedForPrayer));
  assert.deepEqual(prayerOverlaps(path), []);
});

test("a personal block fully inside a prayer is dropped, and one clear of prayers is untouched", () => {
  const path = buildDayPath({ blocks: [personal("call", "12:10", "12:30"), personal("study", "08:00", "09:00")], timings: fixtureTimings, date, language: "en" });
  assert.deepEqual(path.fixed.map((block) => [block.id, block.start, block.end, Boolean(block.trimmedForPrayer)]), [["fixed-study", 480, 540, false]]);
});

test("personal blocks spanning several prayers never overlap any of them", () => {
  const path = buildDayPath({ blocks: [personal("long", "04:30", "20:30")], timings: fixtureTimings, date, language: "en" });
  assert.ok(path.fixed.length >= 4);
  assert.deepEqual(prayerOverlaps(path), []);
  assert.deepEqual(splitAroundPrayers(100, 200, []), [{ start: 100, end: 200 }]);
});
