import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { createLocalRecords, demoCarryState, demoStartStore } = await import("../src/lib/localRecords.js");
const { carryCount, demoCarryOver } = await import("../src/lib/demoCarry.js");
const { getLocalDate } = await import("../src/lib/dayPath.js");

function memory(start = {}) {
  let store = JSON.parse(JSON.stringify(start));
  let counter = 0;
  return createLocalRecords({ read: () => JSON.parse(JSON.stringify(store)), write: (next) => { store = next; }, newId: () => `id${counter++}` });
}

test("the local store answers the backend's calls in the website's shape", async () => {
  const records = memory();
  const user = { $id: "demo" };
  const task = await records.createRecord("Task", user, { title: "مهمة", status: "planned", scheduled_date: "2026-12-06" });
  assert.equal(task.id, "id0");
  assert.ok(task.created_date);
  await records.updateRecord("Task", task.id, { status: "completed" });
  const day = await records.loadDayData("2026-12-06");
  assert.equal(day.tasks.length, 0);
  assert.equal(day.doneTasks[0].title, "مهمة");
  assert.equal(day.preference, null);
  const preference = await records.savePreference(user, null, { city: "Cairo" });
  await records.savePreference(user, preference, { country: "Egypt" });
  assert.equal((await records.loadDayData("2026-12-06")).preference.country, "Egypt");
  // One HabitLog per habit and day.
  await records.saveHabitLog(user, { habit_id: "h", log_date: "2026-12-06", actual_amount: 1 });
  await records.saveHabitLog(user, { habit_id: "h", log_date: "2026-12-06", actual_amount: 3 });
  const week = await records.habitWeek(["2026-12-06"]);
  assert.deepEqual(week.logs.map((log) => log.actual_amount), [3]);
  await records.deleteRecord("Task", task.id);
  assert.equal((await records.tasksFor("2026-12-06")).length, 0);
});

test("the demo starts from the website's samples, and only what the visitor added is carried", async () => {
  const start = demoStartStore();
  assert.equal(start.UserPreference[0].onboarding_complete, true); // no welcome inside the demo
  assert.ok(start.Habit.length >= 3 && start.Task.length >= 1 && start.HabitLog.length > 0);
  const today = getLocalDate();
  assert.equal(carryCount(demoCarryOver(demoCarryState(start), { today })), 0);
  const records = memory(start);
  await records.createRecord("Habit", { $id: "demo" }, { title: "ورد المساء", active: true, preferred_anchor: "after_asr" });
  await records.createRecord("Task", { $id: "demo" }, { title: "زيارة الأهل", status: "planned", scheduled_date: today });
  const store = { Task: await records.listRecords("Task"), TimeBlock: await records.listRecords("TimeBlock"), Habit: await records.listRecords("Habit") };
  const offer = demoCarryOver(demoCarryState(store), { today });
  assert.deepEqual(offer.habits.map(({ record }) => record.title), ["ورد المساء"]);
  assert.deepEqual(offer.tasks.map(({ record }) => record.title), ["زيارة الأهل"]);
  assert.equal(demoCarryState(null), null);
});
