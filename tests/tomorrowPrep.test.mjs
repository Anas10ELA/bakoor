// Post-beta batch 2 (2026-12-11): «تجهيز الغد».
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { initialPicks, prepWrites, tomorrowPrep } = await import("../src/lib/tomorrowPrep.js");

const today = "2026-12-11";
const tomorrow = "2026-12-12";
const task = (id, title, extra = {}) => ({ id, title, status: "planned", scheduled_date: today, duration_minutes: 30, category: "personal", ...extra });
const block = (id, sourceId, extra = {}) => ({ id, kind: "task", sourceId, title: id, start: 600, end: 630, duration: 30, ...extra });

const tasks = [
  task("read", "قراءة كتاب"),
  task("mail", "مراجعة البريد", { status: "completed", actual_minutes: 20 }),
  task("mail-old", "مراجعة البريد", { status: "completed", scheduled_date: "2026-12-09", actual_minutes: 30 }),
  task("call", "اتصال بالوالدة", { status: "completed" }),
  task("gym", "رياضة", { status: "completed", scheduled_date: "2026-12-08" }),
  task("gym-old", "رياضة", { status: "completed", scheduled_date: "2026-12-05" }),
  task("walk", "مشي", { is_habit: true, status: "completed" }),
  task("gone", "مهمة محذوفة", { status: "cancelled" }),
];
const schedule = [
  block("b-read", "read"),
  block("b-mail", "mail"),
  block("b-call", "call"),
  block("b-walk", "habit-walk", { sourceHabitId: "walk" }),
  { id: "prayer-Dhuhr", kind: "prayer", title: "الظهر", start: 720, end: 760, duration: 40 },
];
const done = new Set(["b-mail", "b-call", "b-walk", "prayer-Dhuhr"]);

test("open tasks move, done and routine tasks repeat; habits and prayers stay out", () => {
  const prep = tomorrowPrep({ schedule, completedIds: done, tasks, today, tomorrow });
  assert.deepEqual(prep.carry.map((item) => [item.id, item.picked]), [["read", true]]);
  const repeat = Object.fromEntries(prep.repeat.map((item) => [item.title, item]));
  // Done today and twice before: a routine, picked; its time learnt from the records.
  assert.equal(repeat["مراجعة البريد"].routine, true);
  assert.equal(repeat["مراجعة البريد"].picked, true);
  assert.equal(repeat["مراجعة البريد"].duration, 25);
  // Done once, today: offered, not picked.
  assert.equal(repeat["اتصال بالوالدة"].picked, false);
  // A routine of other days is offered too.
  assert.equal(repeat["رياضة"].routine, true);
  assert.equal(repeat["مشي"], undefined);
  assert.equal(repeat["مهمة محذوفة"], undefined);
  assert.equal(repeat["قراءة كتاب"], undefined);
  assert.deepEqual([...initialPicks(prep)].sort(), ["read", "repeat-رياضة", "repeat-مراجعة البريد"].sort());
});

test("one batch: moves keep the record, repeats are new tasks for tomorrow", () => {
  const prep = tomorrowPrep({ schedule, completedIds: done, tasks, today, tomorrow });
  const writes = prepWrites(prep, initialPicks(prep), tomorrow);
  assert.deepEqual(writes.moves, [{ task: tasks[0], changes: { status: "planned", scheduled_date: tomorrow, start_time: "", end_time: "" } }]);
  assert.equal(writes.records.length, 2);
  for (const record of writes.records) {
    assert.equal(record.scheduled_date, tomorrow);
    assert.equal(record.status, "planned");
    assert.ok(record.suggested_from_task_id);
  }
  assert.deepEqual(prepWrites(prep, new Set(), tomorrow), { moves: [], records: [] });
});

test("what tomorrow already holds is not offered again", () => {
  const already = [...tasks, task("mail-tomorrow", "مراجعة البريد", { scheduled_date: tomorrow })];
  const prep = tomorrowPrep({ schedule, completedIds: done, tasks: already, today, tomorrow });
  assert.equal(prep.repeat.some((item) => item.title === "مراجعة البريد"), false);
  // Nothing in the day: nothing to prepare but the routines.
  const empty = tomorrowPrep({ schedule: [], completedIds: new Set(), tasks: [], today, tomorrow });
  assert.deepEqual(empty, { carry: [], repeat: [] });
});
