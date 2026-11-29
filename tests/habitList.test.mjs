import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { habitWeekDots, weekDatesEndingOn } = await import("../src/lib/habitStats.js");

const dates = weekDatesEndingOn("2026-11-23"); // Mon 17 … Mon 23
const states = (habit, logs) => habitWeekDots(habit, logs, dates).map((dot) => dot.state);
const log = (date, amount, extra = {}) => ({ habit_id: "h", log_date: date, actual_amount: amount, ...extra });

test("a daily habit: done, minimum, partial, missed, and today still open", () => {
  const habit = { id: "h", amount: 10, minimum_amount: 2, created_date: "2026-11-01" };
  assert.deepEqual(states(habit, [log("2026-11-17", 10), log("2026-11-18", 2), log("2026-11-19", 1), log("2026-11-22", 10)]), ["done", "done", "partial", "missed", "missed", "done", "today"]);
});

test("days before the habit existed and days it is not planned are rest", () => {
  const created = { id: "h", amount: 1, created_date: "2026-11-21" };
  assert.deepEqual(states(created, []), ["rest", "rest", "rest", "rest", "missed", "missed", "today"]);
  const monOnly = { id: "h", amount: 1, created_date: "2026-11-01", repeat_days: [1] };
  const result = states(monOnly, [log("2026-11-17", 1)]);
  assert.equal(result[0], "done");
  assert.equal(result.slice(1, 6).every((state) => state === "rest"), true, result.join(","));
  assert.equal(result[6], "today");
});
