import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { fixtureTimings } from "./prayerFixture.mjs";
register("./aliasHooks.mjs", import.meta.url);
const { conflictVersions, estimateAccuracy, moveBounds, moveMessage, rescueStats, resolveRevision } = await import("../src/lib/dayEdit.js");
const { buildDayPathVariants, rescueRemainingDay, timeToMinutes } = await import("../src/lib/dayPath.js");
const { buildPlanSnapshot, createDayPlanRepository, planHeads } = await import("../src/lib/dayMemory.js");
const { planMove } = await import("../src/lib/moveTask.js");

const today = "2026-12-05";
const task = (id, title, minutes, extra = {}) => ({ id, title, status: "planned", priority: "important", category: "study", energy_required: "medium", duration_minutes: minutes, scheduled_date: today, preferred_anchor: "flexible", ...extra });
const tasks = [task("a", "مراجعة درس", 45), task("b", "قراءة", 30, { minimum_duration_minutes: 10 }), task("c", "تمرين", 40)];
const day = () => buildDayPathVariants({ tasks, timings: fixtureTimings, date: today, today, language: "ar" }).balanced.schedule;

test("estimate accuracy averages how close the recorded minutes came", () => {
  const schedule = [{ id: "x", duration: 40 }, { id: "y", duration: 30 }, { id: "z", duration: 20 }];
  assert.deepEqual(estimateAccuracy(schedule, { x: 50, y: 30 }), { value: 88, count: 2 });
  assert.equal(estimateAccuracy(schedule, {}), null);
});

test("rescue counts open tasks once and keeps prayers, bookings and done blocks", () => {
  const schedule = day();
  const first = schedule.find((block) => block.kind === "task");
  const stats = rescueStats(schedule, new Set([first.id]));
  assert.equal(stats.remainingTasks, 2);
  assert.equal(stats.protectedAnchors + schedule.filter((block) => block.kind === "task" && block.id !== first.id).length, schedule.length);
});

test("the rescue planner keeps done blocks and prayers and shortens to the minimum", () => {
  const schedule = day();
  const done = schedule.find((block) => block.kind === "task");
  const prayers = schedule.filter((block) => block.kind === "prayer").map((block) => `${block.id}@${block.start}`);
  const result = rescueRemainingDay({ schedule, tasks, completedIds: new Set([done.id]), currentMinute: timeToMinutes("13:00"), dayStart: timeToMinutes("04:00"), dayEnd: timeToMinutes("23:00"), currentEnergy: "low", useMinimum: true, language: "ar" });
  assert.deepEqual(result.schedule.filter((block) => block.kind === "prayer").map((block) => `${block.id}@${block.start}`), prayers);
  assert.ok(result.schedule.some((block) => block.id === done.id && block.start === done.start));
  const moved = result.schedule.filter((block) => block.recovered);
  assert.ok(moved.length >= 1 && moved.every((block) => block.start >= timeToMinutes("13:05") && block.isMinimum));
  assert.ok(result.savedMinutes > 0);
  const snapshot = buildPlanSnapshot({ schedule: result.schedule, completedIds: new Set([done.id]), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "low", language: "ar", timezone: "Africa/Cairo", tasks, rescueSummary: result });
  assert.equal(snapshot.rescue_summary.savedMinutes, result.savedMinutes);
});

test("a task dragged on today never lands before now; prayers never move", () => {
  const schedule = day();
  const block = schedule.filter((item) => item.kind === "task").at(-1);
  const bounds = moveBounds(block, { dayStart: timeToMinutes("04:00"), dayEnd: timeToMinutes("23:00"), planFrom: timeToMinutes("12:02") });
  assert.equal(bounds.earliest, Math.min(block.start, timeToMinutes("12:05")));
  const plan = planMove(schedule, block.id, timeToMinutes("05:00"), bounds);
  assert.ok(plan.start >= bounds.earliest);
  const prayers = (list) => list.filter((item) => item.kind === "prayer").map((item) => item.start);
  assert.deepEqual(prayers(plan.schedule), prayers(schedule));
  assert.deepEqual(moveMessage({ start: 600, shifted: [] }, { title: "قراءة" }), { key: "movedTask", params: { title: "قراءة", start: 600, count: 0 } });
  assert.equal(moveMessage({ start: 600, shifted: [{}, {}] }, { title: "قراءة" }).key, "movedTaskPushed");
});

test("two versions of a day are shown, and choosing one joins them into a single head", async () => {
  const rows = [];
  const repo = createDayPlanRepository({
    list: async () => rows.map((row) => structuredClone(row)),
    create: async (payload) => { const row = { ...structuredClone(payload), created_date: `2026-12-05T0${rows.length}:00:00Z` }; rows.push(row); return row; },
  });
  const snapshot = (completed) => buildPlanSnapshot({ schedule: day(), completedIds: new Set(completed), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "medium", language: "ar", timezone: "Africa/Cairo", tasks });
  const base = await repo.save({ plan_date: today, parent_ids: [], operation_id: "base", snapshot: snapshot([]), event: { type: "approve" } });
  // Two phones save on the same base: the second one is a conflict.
  rows.push({ plan_date: today, parent_ids: ["base"], operation_id: "phone", revision: 2, snapshot: snapshot([day()[0].id]), event: { type: "complete" }, created_date: "2026-12-05T08:00:00Z" });
  rows.push({ plan_date: today, parent_ids: ["base"], operation_id: "web", revision: 3, snapshot: snapshot([]), event: { type: "approve" }, created_date: "2026-12-05T09:00:00Z" });
  const heads = await repo.load(today);
  assert.equal(heads.length, 2);
  const versions = conflictVersions(heads);
  assert.deepEqual(versions.map((item) => [item.id, item.done]), [["web", 0], ["phone", 1]]);
  assert.equal(versions[1].rows.length, versions[1].total);
  const chosen = versions.find((item) => item.id === "phone");
  const saved = await repo.save(resolveRevision({ date: today, heads, record: chosen.record, operationId: "resolve", recordedAt: "2026-12-05T10:00:00Z" }));
  assert.equal(saved.event.type, "resolve_conflict");
  const after = planHeads(rows);
  assert.deepEqual(after.map((item) => item.operation_id), ["resolve"]);
  assert.deepEqual(after[0].snapshot.completed_ids, [day()[0].id]);
  assert.ok(base);
});
