import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { fixtureTimings } from "./prayerFixture.mjs";
register("./aliasHooks.mjs", import.meta.url);
const { PLAN_VARIANTS, decisionSummary, linkedBookingFields, planningHelperMessage, variantSummary } = await import("../src/lib/planOptions.js");
const { buildDayPathVariants, timeToMinutes } = await import("../src/lib/dayPath.js");
const { suggestTaskSetup } = await import("../src/lib/taskAssist.js");

const today = "2026-12-05";
const task = (id, title, minutes, extra = {}) => ({ id, title, status: "planned", priority: "important", category: "study", energy_required: "medium", duration_minutes: minutes, scheduled_date: today, preferred_anchor: "flexible", ...extra });

test("the three plans come in the website's order with their own copy keys", () => {
  assert.deepEqual(PLAN_VARIANTS.map((plan) => plan.id), ["full", "balanced", "minimum"]);
  assert.ok(PLAN_VARIANTS.every((plan) => plan.title.startsWith("variant") && plan.description.endsWith("Description")));
});

test("a plan's line counts task minutes, tasks left outside and shortened time", () => {
  const variant = {
    schedule: [{ kind: "prayer", duration: 40 }, { kind: "task", duration: 30 }, { kind: "task", duration: 45 }, { kind: "fixed", duration: 60 }],
    unscheduled: [{ id: "x" }],
    capacity: { shortenedMinutes: 20 },
  };
  assert.deepEqual(variantSummary(variant), { taskMinutes: 75, outside: 1, shortenedMinutes: 20 });
  assert.deepEqual(variantSummary(null), { taskMinutes: 0, outside: 0, shortenedMinutes: 0 });
});

test("the planning helper speaks to an empty day, missing times, an overfull day and a ready one", () => {
  assert.equal(planningHelperMessage({ taskCount: 0, timesReady: true }).key, "planningHelperEmpty");
  assert.equal(planningHelperMessage({ taskCount: 2, timesReady: false }).key, "planningHelperWaiting");
  assert.equal(planningHelperMessage({ taskCount: 2, timesReady: true, full: { unscheduled: [1] } }).key, "planningHelperFull");
  assert.deepEqual(planningHelperMessage({ taskCount: 2, timesReady: true, full: { unscheduled: [], capacity: { bufferMinutes: 94.6 } } }), { key: "planningHelperReady", params: { count: 2, minutes: 95 } });
});

test("a booking linked to a task keeps the task from starting before the chosen offset", () => {
  const study = task("study", "مراجعة درس", 45);
  const booking = { id: "class", title: "محاضرة", block_type: "fixed", scheduled_date: today, start_time: "08:00", end_time: "09:00", ...linkedBookingFields(study, 120) };
  assert.deepEqual(linkedBookingFields(null, 120), { linked_task_id: "", linked_task_title: "", relative_offset_minutes: 0 });
  const { balanced } = buildDayPathVariants({ tasks: [study], blocks: [booking], timings: fixtureTimings, date: today, today, language: "ar" });
  const placed = balanced.schedule.find((block) => block.sourceId === "study");
  assert.ok(placed, "the task is placed");
  assert.ok(placed.start >= timeToMinutes("10:00"), `starts ${placed.start}, not before 10:00`);
});

test("completed tasks with real minutes teach the planner and the task helper", () => {
  const done = [1, 2, 3].map((n) => task(`done-${n}`, "مراجعة درس", 30, { status: "completed", actual_minutes: 50, scheduled_date: `2026-11-0${n}` }));
  const open = task("study", "مراجعة درس", 30);
  const withHistory = buildDayPathVariants({ tasks: [open], learningTasks: [open, ...done], timings: fixtureTimings, date: today, today, language: "ar" });
  const summary = decisionSummary(withHistory.full.schedule);
  assert.equal(summary.decisions.length, 1);
  assert.equal(summary.learnedTasks, 1);
  assert.ok(summary.averageFit > 0);
  const without = decisionSummary(buildDayPathVariants({ tasks: [open], timings: fixtureTimings, date: today, today, language: "ar" }).full.schedule);
  assert.equal(without.learnedTasks, 0);
  assert.deepEqual(suggestTaskSetup("مراجعة درس", [open, ...done], today), { duration: 50, energy: "medium", source: "measured", samples: 3 });
});
