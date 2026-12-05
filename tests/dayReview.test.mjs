import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
register("./aliasHooks.mjs", import.meta.url);
const { reviewAnswers, reviewRecord, reviewSummary } = await import("../src/lib/dayReview.js");
const { dayHarvest } = await import("../src/lib/nowView.js");

const schedule = [
  { id: "a1", kind: "task", sourceId: "a", energy: "high", duration: 60, start: 600, end: 660 },
  { id: "a2", kind: "task", sourceId: "a", energy: "high", duration: 30, start: 700, end: 730 },
  { id: "b1", kind: "task", sourceId: "b", energy: "medium", duration: 30, start: 740, end: 770 },
  { id: "c1", kind: "task", sourceId: "c", energy: "high", duration: 45, start: 800, end: 845 },
  { id: "fajr", kind: "prayer", start: 300, end: 320 },
];

test("a split task counts once, and only when all its sessions are done", () => {
  const done = new Set(["a1", "b1", "c1", "fajr"]);
  const summary = reviewSummary(schedule, done, { c1: 50 });
  assert.deepEqual(summary, { plannedTasks: 3, completedTasks: 2, completionRate: 67, deepWorkMinutes: 110 });
  assert.equal(reviewSummary([], new Set()).completionRate, 0);
});

test("the review record matches the website's fields", () => {
  const summary = reviewSummary(schedule, new Set(["b1"]));
  const record = reviewRecord(summary, { ...reviewAnswers(), deferredReason: "low_energy", tomorrowAdjustment: "  أبدأ مبكرًا " }, "2026-12-05");
  assert.deepEqual(record, {
    energy_level: "medium", focus_quality: 3, deferred_reason: "low_energy", tomorrow_adjustment: "أبدأ مبكرًا",
    planned_tasks: 3, completed_tasks: 1, completion_rate: 33, deep_work_minutes: 0, gratitude: [], review_date: "2026-12-05",
  });
  assert.equal(reviewRecord(summary, { ...reviewAnswers(), deferredReason: "made_up", focusQuality: 9 }, "2026-12-05").deferred_reason, "none");
  assert.equal(reviewAnswers({ energy_level: "low", focus_quality: 5 }).focusQuality, 5);
});

test("the harvest leaves out tasks already moved to another day", () => {
  const tasks = [
    { id: "a", title: "تقرير", status: "planned", scheduled_date: "2026-12-05" },
    { id: "b", title: "مكالمة", status: "completed", scheduled_date: "2026-12-05" },
    { id: "c", title: "قراءة", status: "planned", scheduled_date: "2026-12-06" },
  ];
  const harvest = dayHarvest(schedule, new Set(["b1"]), tasks, "2026-12-05");
  assert.equal(harvest.total, 2);
  assert.equal(harvest.done, 1);
  assert.deepEqual(harvest.open.map((task) => task.id), ["a"]);
});
