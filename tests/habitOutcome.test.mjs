import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { habitOutcome, habitLogCountsAsDone, buildHabitResultPayload } = await import("../src/lib/habitOutcome.js");
const { buildHabitTasks } = await import("../src/lib/dayPath.js");

const date = "2026-11-17";
const reading = { id: "reading", title: "Reading", amount: 10, minimum_amount: 3, unit: "pages", duration_minutes: 20, active: true };
const log = (amount, extra = {}) => ({ habit_id: "reading", log_date: date, actual_amount: amount, ...extra });

test("partial result: below the minimum does not count as completion", () => {
  assert.equal(habitOutcome(log(2), reading), "partial");
  assert.equal(habitLogCountsAsDone(log(2), reading), false);
  const payload = buildHabitResultPayload({ habit: reading, logDate: date, actualAmount: 2, durationMinutes: 6 });
  assert.equal(payload.completed_target, false);
  assert.equal(payload.used_minimum, false);
});

test("partial result keeps the habit in the day's plan", () => {
  const tasks = buildHabitTasks([reading], [log(2)], date, "en");
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].source_habit_id, "reading");
  assert.equal(tasks[0].habit_partial_amount, 2);
});

test("minimum met: counts as completion and leaves the day's plan", () => {
  assert.equal(habitOutcome(log(3), reading), "minimum");
  assert.equal(habitOutcome(log(7), reading), "minimum");
  assert.equal(habitLogCountsAsDone(log(3), reading), true);
  const payload = buildHabitResultPayload({ habit: reading, logDate: date, actualAmount: 3, durationMinutes: 8 });
  assert.equal(payload.completed_target, false);
  assert.equal(payload.used_minimum, true);
  assert.deepEqual(buildHabitTasks([reading], [log(3)], date, "en"), []);
});

test("full target met: counts as completion and leaves the day's plan", () => {
  assert.equal(habitOutcome(log(10), reading), "full");
  assert.equal(habitOutcome(log(12), reading), "full");
  assert.equal(habitLogCountsAsDone(log(10), reading), true);
  const payload = buildHabitResultPayload({ habit: reading, logDate: date, actualAmount: 10, durationMinutes: 20 });
  assert.equal(payload.completed_target, true);
  assert.equal(payload.used_minimum, false);
  assert.deepEqual(buildHabitTasks([reading], [log(10)], date, "en"), []);
});

test("no result and other days' results leave the habit scheduled", () => {
  assert.equal(habitOutcome(log(0), reading), "none");
  assert.equal(habitOutcome(undefined, reading), "none");
  assert.equal(buildHabitTasks([reading], [], date, "en").length, 1);
  assert.equal(buildHabitTasks([reading], [{ ...log(10), log_date: "2026-11-16" }], date, "en").length, 1);
});

test("without the habit definition, saved flags decide the outcome", () => {
  assert.equal(habitOutcome(log(2), undefined), "partial");
  assert.equal(habitOutcome(log(3, { used_minimum: true }), undefined), "minimum");
  assert.equal(habitOutcome(log(10, { completed_target: true }), undefined), "full");
});
