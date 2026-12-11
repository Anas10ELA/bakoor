// Post-beta batch 1 (2026-12-11): skip, delete, and correcting past days.
import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { DELETE_REASONS, closable, closedIds, deleteBlock, deleteReason, restoreBlocks, skipBlock } = await import("../src/lib/taskStates.js");
const { buildPlanSnapshot, restoreEmptyParts, taskProgress, validateSnapshot } = await import("../src/lib/dayMemory.js");
const { markBlock } = await import("../src/lib/liveDay.js");
const { PAST_DAYS_OPEN, canOpenDay, earliestWeekOffset, stripDates } = await import("../src/lib/weekStrip.js");

const block = (id, start, end, extra = {}) => ({ id, start, end, duration: end - start, kind: "task", sourceId: `t-${id}`, title: id, ...extra });
const prayer = block("dhuhr", 720, 760, { kind: "prayer", sourceId: null });
const read = block("read", 600, 630);
const write1 = block("write-1", 800, 860, { sourceId: "t-write" });
const write2 = block("write-2", 900, 960, { sourceId: "t-write" });
const walk = block("walk", 1000, 1030, { sourceHabitId: "h-walk", sourceId: "habit-walk" });
const base = (extra = {}) => ({ schedule: [read, prayer, write1, write2, walk], completed_ids: [], actual_by_block: {}, task_overrides: {}, skipped_ids: [], ...extra });
const snap = (previous, changes) => buildPlanSnapshot({
  schedule: changes.schedule || previous.schedule,
  completedIds: changes.completedIds || new Set(previous.completed_ids),
  actualByBlock: previous.actual_by_block,
  dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "medium", language: "ar", timezone: "Africa/Cairo",
  previous, taskOverrides: changes.taskOverrides, skippedIds: changes.skippedIds,
});

test("only planned things close; prayers never", () => {
  assert.equal(closable(read), true);
  assert.equal(closable(block("x", 0, 10, { kind: "fixed" })), true);
  assert.equal(closable(prayer), false);
  assert.equal(closable(block("a", 0, 10, { kind: "adhkar" })), false);
  assert.equal(closable(null), false);
  assert.deepEqual(skipBlock(base(), prayer, true).skippedIds, new Set());
});

test("skipping closes a task as cancelled; opening it gives the status back", () => {
  const skipped = skipBlock(base(), read, true);
  assert.deepEqual([...skipped.skippedIds], ["read"]);
  assert.deepEqual(skipped.taskOverrides["t-read"], { status: "cancelled" });
  const saved = snap(base(), skipped);
  assert.deepEqual(saved.skipped_ids, ["read"]);
  validateSnapshot(saved);
  // The Task record follows, through the day's overrides.
  const task = { id: "t-read", status: "planned", duration_minutes: 30, scheduled_date: "2026-12-10" };
  assert.deepEqual(taskProgress(saved, [task], "2026-12-10"), [{ id: "t-read", changes: { status: "cancelled" } }]);
  const opened = skipBlock(saved, read, false);
  assert.deepEqual([...opened.skippedIds], []);
  assert.equal(opened.taskOverrides["t-read"], undefined);
  // A habit's session is skipped for the day only: its habit is not touched.
  const habit = skipBlock(base(), walk, true);
  assert.deepEqual([...habit.skippedIds], ["walk"]);
  assert.deepEqual(habit.taskOverrides, {});
});

test("a done block is not skipped, and done after a skip wins", () => {
  const done = base({ completed_ids: ["read"] });
  assert.deepEqual([...skipBlock(done, read, true).skippedIds], []);
  const skipped = snap(base(), skipBlock(base(), read, true));
  const marked = markBlock(skipped, read, true, {});
  assert.deepEqual([...marked.skippedIds], []);
  const saved = snap(skipped, marked);
  assert.deepEqual(saved.completed_ids, ["read"]);
  assert.deepEqual(saved.skipped_ids, []);
  assert.equal(saved.task_overrides["t-read"], undefined);
});

test("opening one session of a task keeps the task closed while another is skipped", () => {
  let day = snap(base(), skipBlock(base(), write1, true));
  day = snap(day, skipBlock(day, write2, true));
  const opened = skipBlock(day, write1, false);
  assert.deepEqual(opened.taskOverrides["t-write"], { status: "cancelled" });
});

test("delete removes the task's open sessions and cancels it; undo puts it back", () => {
  const day = base({ completed_ids: [], task_overrides: { "t-write": { status: "deferred", scheduled_date: "2026-12-12" } } });
  const gone = deleteBlock(day, write1);
  assert.deepEqual(gone.schedule.map((item) => item.id), ["read", "dhuhr", "walk"]);
  assert.deepEqual(gone.removed.map((item) => item.id), ["write-1", "write-2"]);
  assert.deepEqual(gone.taskOverrides["t-write"], { status: "cancelled" });
  const saved = snap(day, gone);
  validateSnapshot(saved);
  const back = restoreBlocks(saved, gone.removed, "t-write", gone.override);
  assert.deepEqual(back.schedule.map((item) => item.id), ["read", "dhuhr", "write-1", "write-2", "walk"]);
  assert.deepEqual(back.taskOverrides["t-write"], { status: "deferred", scheduled_date: "2026-12-12" });
  // A done session stays: what was done is not erased.
  const partly = deleteBlock(base({ completed_ids: ["write-1"] }), write2);
  assert.deepEqual(partly.schedule.map((item) => item.id), ["read", "dhuhr", "write-1", "walk"]);
  // Nothing comes back over a time taken since.
  const taken = restoreBlocks({ ...saved, schedule: [...saved.schedule, block("new", 810, 840)] }, gone.removed, "t-write", null);
  assert.deepEqual(taken.schedule.map((item) => item.id), ["read", "dhuhr", "new", "write-2", "walk"]);
  assert.equal(taken.taskOverrides["t-write"], undefined);
  // Prayers are never deleted.
  assert.equal(deleteBlock(day, prayer).schedule.length, 5);
});

test("delete reasons are a closed list", () => {
  assert.deepEqual(DELETE_REASONS, ["done_elsewhere", "not_needed", "no_time"]);
  assert.equal(deleteReason("no_time"), "no_time");
  assert.equal(deleteReason("anything else"), null);
  assert.equal(deleteReason(undefined), null);
});

test("done and skipped are both closed for «الآن» and the widget", () => {
  assert.deepEqual([...closedIds({ completed_ids: ["a"], skipped_ids: ["b"] })].sort(), ["a", "b"]);
  assert.deepEqual([...closedIds(null)], []);
  // Older saved days have no skipped_ids: they read as empty.
  const old = restoreEmptyParts({ snapshot: { schema_version: 1, schedule: [], completed_ids: [] } });
  assert.deepEqual(old.snapshot.skipped_ids, []);
});

test("past days open two weeks back; the strip pages by week", () => {
  const today = "2026-12-11"; // a Friday
  const tomorrow = "2026-12-12";
  assert.equal(PAST_DAYS_OPEN, 14);
  assert.equal(canOpenDay(today, today, tomorrow), true);
  assert.equal(canOpenDay(tomorrow, today, tomorrow), true);
  assert.equal(canOpenDay("2026-12-10", today, tomorrow), true);
  assert.equal(canOpenDay("2026-11-27", today, tomorrow), true);
  assert.equal(canOpenDay("2026-11-26", today, tomorrow), false);
  assert.equal(canOpenDay("2026-12-13", today, tomorrow), false);
  // Saturday weeks: this week is Sat 5 – Fri 11, and tomorrow starts the next.
  assert.deepEqual(stripDates(today, tomorrow, 0, 6), ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"]);
  // Pages move by seven days from it, so Saturday the 5th is on the page before.
  assert.deepEqual(stripDates(today, tomorrow, -1, 6), ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
  assert.equal(earliestWeekOffset(today, tomorrow, 6), -2);
  assert.ok(stripDates(today, tomorrow, -2, 6).includes("2026-11-27"));
  // A Wednesday: this week is Sat–Fri as it is, and the page before is the week before.
  assert.deepEqual(stripDates("2026-12-09", "2026-12-10", -1, 6)[0], "2026-11-28");
  assert.equal(earliestWeekOffset("2026-12-09", "2026-12-10", 6), -2);
  assert.ok(stripDates("2026-12-09", "2026-12-10", -2, 6).includes("2026-11-25"));
});

test("the app's copy is never hidden by a website string of the same name", async () => {
  // A collision showed «احذف حسابي» as the delete sheet's title (batch 1).
  const { appCopy } = await import("../src/lib/appCopy.js");
  const { t } = await import("../src/lib/i18n.js");
  for (const language of ["ar", "en"]) {
    for (const key of ["taskDeleteTitle", "taskDeleteLead", "taskSkip", "taskSkipped", "pastDayTitle", "weekEarlier", "weekLater", "taskGestureHint", "deleteNoReason"]) {
      assert.equal(t(language, key, { title: "x" }), appCopy[language][key].replace("{title}", "x"), `${language}:${key}`);
    }
  }
});
