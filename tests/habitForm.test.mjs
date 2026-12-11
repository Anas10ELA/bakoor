// Letter M (2026-12-05): the habits tab's form and rows in the phone app.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { habitFormFields, habitFormStart, habitRow, toggleWeekday } = await import("../src/lib/habitForm.js");
const { weekDatesEndingOn } = await import("../src/lib/habitStats.js");

test("a new habit in minutes: the target is its time, and history fields start empty", () => {
  const form = { ...habitFormStart(), title: "  المشي ", amount: "45", minimumAmount: "10" };
  const { fields } = habitFormFields(form);
  assert.equal(fields.title, "المشي");
  assert.equal(fields.duration_minutes, 45);
  assert.equal(fields.minimum_duration_minutes, 10);
  assert.deepEqual(fields.repeat_days, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(fields.frequency_per_week, 7);
  assert.equal(fields.active, true);
  assert.equal(fields.completion_count, 0);
  assert.equal(habitFormFields({ ...form, amount: "600" }).fields.duration_minutes, 240);
});

test("pages keep their own time; the minimum never passes the target; editing keeps history", () => {
  const habit = { id: "h1", title: "ورد قرآني", amount: 4, unit: "pages", duration_minutes: 20, minimum_amount: 1, minimum_duration_minutes: 5, preferred_anchor: "after_fajr", repeat_days: [5, 1], active: false };
  const form = habitFormStart(habit);
  assert.deepEqual(form.days, [5, 1]);
  const { fields } = habitFormFields({ ...form, minimumAmount: "9", days: toggleWeekday(form.days, 3) }, { editing: true });
  assert.equal(fields.duration_minutes, 20);
  assert.equal(fields.minimum_amount, 4);
  assert.deepEqual(fields.repeat_days, [1, 3, 5]);
  assert.equal("active" in fields, false);
  assert.deepEqual(habitFormFields({ ...form, title: " " }), { error: "habitFormError" });
  assert.deepEqual(habitFormFields({ ...form, days: [] }), { error: "habitFormError" });
  assert.deepEqual(habitFormStart(null, [2]).days, [2]);
});

test("a row: today's result, the week's dots, and yesterday still open", () => {
  const today = "2026-12-05"; // a Saturday
  const dates = weekDatesEndingOn(today);
  const habit = { id: "h1", title: "ورد قرآني", amount: 4, unit: "pages", minimum_amount: 1, preferred_anchor: "after_fajr", created_date: "2026-11-01" };
  const fresh = habitRow(habit, { logs: [], today, dates });
  // Counted as Arabic counts (src/lib/unitCount.js), no longer «4 صفحة».
  assert.equal(fresh.meta, "4 صفحات · بعد الفجر والأذكار");
  assert.equal(fresh.canCheck, true);
  assert.equal(fresh.lateDate, "2026-12-04");
  assert.equal(fresh.dots.at(-1).state, "today");
  const logs = [{ habit_id: "h1", log_date: today, actual_amount: 2, actual_unit: "pages" }, { habit_id: "h1", log_date: "2026-12-04", actual_amount: 4 }];
  const row = habitRow(habit, { logs, today, dates });
  assert.equal(row.done, true, "2 pages is past the minimum");
  assert.equal(row.meta, "صفحتان · حفظت الاستمرارية بالحد الأدنى");
  assert.equal(row.lateDate, null);
  assert.deepEqual(row.week, { completed: 2, expected: 7, rate: 29 });
  const paused = habitRow({ ...habit, active: false }, { logs: [], today, dates });
  assert.equal(paused.meta, "متوقفة مؤقتاً");
  assert.equal(paused.canCheck, false);
  const older = habitRow({ ...habit, unit: "صفحات" }, { logs: [{ habit_id: "h1", log_date: today, actual_amount: 3, actual_unit: "صفحات" }], today, dates });
  assert.equal(older.meta.startsWith("3 صفحات · "), true, "a unit saved as a word is never shown as a key");
  const friday = habitRow({ ...habit, repeat_days: [5] }, { logs: [], today, dates });
  assert.equal(friday.meta, "4 صفحات · بعد الفجر والأذكار · يوم راحة");
});
