// Launch readiness, phase 2 (2026-11-19): ready-made awrad and habits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const library = await import("../src/lib/habitLibrary.js");

const schema = JSON.parse((await readFile(new URL("../base44/entities/habit.jsonc", import.meta.url), "utf8")).replace(/^\s*\/\/.*$/gm, ""));

test("every preset is a valid Habit record for the Base44 schema", () => {
  const props = schema.properties;
  for (const item of library.HABIT_LIBRARY) {
    const habit = library.habitFromLibrary(item);
    for (const field of schema.required) assert.ok(habit[field] !== undefined && habit[field] !== "", `${item.key}: ${field}`);
    for (const [field, value] of Object.entries(habit)) {
      assert.ok(props[field], `${item.key}: unknown field ${field}`);
      const rule = props[field];
      if (rule.enum) assert.ok(rule.enum.includes(value), `${item.key}: ${field}=${value}`);
      if (rule.minimum !== undefined) assert.ok(value >= rule.minimum, `${item.key}: ${field} below minimum`);
      if (rule.maximum !== undefined) assert.ok(value <= rule.maximum, `${item.key}: ${field} above maximum`);
    }
    assert.ok(habit.minimum_amount <= habit.amount, `${item.key}: minimum above target`);
    assert.ok(habit.minimum_duration_minutes <= habit.duration_minutes, `${item.key}: minimum longer than full`);
    assert.deepEqual(habit.repeat_days, [0, 1, 2, 3, 4, 5, 6]);
  }
});

test("presets have unique keys and titles, and both groups exist", () => {
  const keys = library.HABIT_LIBRARY.map((item) => item.key);
  const titles = library.HABIT_LIBRARY.map((item) => item.title);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(new Set(titles).size, titles.length);
  assert.ok(library.HABIT_LIBRARY.some((item) => item.group === "wird"));
  assert.ok(library.HABIT_LIBRARY.some((item) => item.group === "habit"));
  for (const key of library.WELCOME_DEFAULTS) assert.ok(library.libraryItem(key), key);
});

test("morning and evening adhkar are not presets (the day path already reserves them)", () => {
  assert.ok(!library.HABIT_LIBRARY.some((item) => /أذكار/.test(item.title)));
});

test("a preset already added (same title, extra spaces ignored) is not offered again", () => {
  const habits = [{ id: "h1", title: "  ورد   قرآني " }, { id: "h2", title: "المشي" }];
  const offered = library.availableLibraryItems(habits).map((item) => item.key);
  assert.ok(!offered.includes("quran"));
  assert.ok(!offered.includes("walk"));
  assert.ok(offered.includes("reading"));
  assert.equal(library.availableLibraryItems([]).length, library.HABIT_LIBRARY.length);
});

test("sleep goals are realistic and within the profile schema", () => {
  for (const minutes of library.SLEEP_GOALS) assert.ok(minutes >= 360 && minutes <= 600, String(minutes));
});
