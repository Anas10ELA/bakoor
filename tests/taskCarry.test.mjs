import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { carryChanges, keepEssentialDecisions, openTaskForSuggestion, overdueChanges, suggestionRecord } = await import("../src/lib/taskCarry.js");
const { buildTaskSuggestions, summarizeOverdue, unfinishedBefore } = await import("../src/lib/dayPath.js");

const today = "2026-12-05";
const tomorrow = "2026-12-06";
const task = (id, title, extra = {}) => ({ id, title, status: "planned", priority: "important", duration_minutes: 30, scheduled_date: today, ...extra });

test("an overdue decision moves the same task or cancels it", () => {
  assert.deepEqual(overdueChanges("today", { today, tomorrow }), { status: "planned", scheduled_date: today, start_time: "", end_time: "" });
  assert.equal(overdueChanges("tomorrow", { today, tomorrow }).scheduled_date, tomorrow);
  assert.deepEqual(overdueChanges("drop", { today, tomorrow }), { status: "cancelled" });
  assert.equal(carryChanges({ status: "in_progress" }, tomorrow).status, "in_progress");
});

test("keep only what matters: essential first, the rest to tomorrow", () => {
  const tasks = [
    task("old", "تقرير", { scheduled_date: "2026-12-02", priority: "essential", duration_minutes: 60 }),
    task("opt", "ترتيب", { scheduled_date: "2026-12-03", priority: "optional" }),
    task("mid", "مكالمة", { scheduled_date: "2026-12-04" }),
    task("now", "قراءة"),
  ];
  const overdue = summarizeOverdue(tasks, today);
  assert.equal(overdue.count, 3);
  const before = keepEssentialDecisions(overdue, { tasks, today, fullCapacity: { availableMinutes: 160 } });
  assert.deepEqual(before.decisions.map((item) => `${item.task.id}:${item.action}`), ["old:today", "mid:today", "opt:tomorrow"]);
  const after = keepEssentialDecisions(overdue, { tasks, today, freeAfterApproval: 30 });
  assert.equal(after.minimum, 1);
  assert.equal(after.release, 2);
});

test("suggestions add a new task the website's way, but an open one is moved", () => {
  const history = [
    task("r1", "مراجعة درس", { status: "completed", scheduled_date: "2026-11-30", actual_minutes: 40 }),
    task("r2", "مراجعة درس", { status: "completed", scheduled_date: "2026-12-01", actual_minutes: 50 }),
  ];
  const [suggestion] = buildTaskSuggestions(history, tomorrow);
  assert.equal(suggestion.suggestedDuration, 45);
  const record = suggestionRecord(suggestion, tomorrow);
  assert.equal(record.scheduled_date, tomorrow);
  assert.equal(record.suggested_from_task_id, "r2");
  assert.equal(record.recurrence_key, suggestion.key);
  const open = task("o", "مراجعة درس");
  assert.equal(openTaskForSuggestion(suggestion, unfinishedBefore([open], tomorrow))?.id, "o");
});
