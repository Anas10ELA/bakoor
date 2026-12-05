import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { fixtureTimings } from "./prayerFixture.mjs";

register("./aliasHooks.mjs", import.meta.url);
const { activeBlock, applyHabitResult, completionQuestion, dayRisk, estimateMessageKey, markBlock, offerGap, planRevision, prayerRequest, recoverBlock, recoverySuggestions, shrinkSpentGaps, timelineGaps, visibleHourMarkers } = await import("../src/lib/liveDay.js");
const { buildDayPath, timeToMinutes } = await import("../src/lib/dayPath.js");
const { buildPlanSnapshot, validateSnapshot } = await import("../src/lib/dayMemory.js");

// The phone app's live day (docs/native-app-plan.md, M2): the same rules as
// the website's live day in Dashboard.jsx.
const date = "2026-12-05";
const plan = buildDayPath({
  tasks: [{ id: "t1", title: "مراجعة", status: "planned", scheduled_date: date, duration_minutes: 60, priority: "important" }],
  timings: fixtureTimings,
  dayStart: "04:00",
  dayEnd: "23:00",
  date,
  today: date,
});

test("prayer request: the person's place and method, else Cairo with Egypt's method", () => {
  assert.deepEqual(prayerRequest(null), { city: "Cairo", country: "Egypt", method: 5, latitudeAdjustment: null, latitude: null, longitude: null, asrSchool: 0 });
  assert.deepEqual(prayerRequest({ city: "Riyadh", country: "Saudi Arabia", calculation_method: 4, asr_school: 1 }), { city: "Riyadh", country: "Saudi Arabia", method: 4, latitudeAdjustment: null, latitude: null, longitude: null, asrSchool: 1 });
  // No method chosen: the country's own.
  assert.equal(prayerRequest({ city: "Riyadh", country: "Saudi Arabia" }).method, 4);
  // A city without a country is not a place yet.
  assert.equal(prayerRequest({ city: "Riyadh", country: "" }).city, "Cairo");
  // The device's location wins when it is the chosen source.
  const gps = prayerRequest({ location_source: "gps", latitude: 30.0444, longitude: 31.2357, city: "Cairo", country: "Egypt" });
  assert.equal(typeof gps.latitude, "number");
});

test("gaps: free time between prayers becomes pills, including before Fajr; spent ones shrink", () => {
  const start = timeToMinutes("04:00");
  const end = timeToMinutes("23:00");
  const { gaps, capacity } = timelineGaps(plan.schedule, start, end);
  assert.ok(gaps.length >= 5);
  assert.ok(gaps[0].start === start, "the stretch before Fajr is drawn");
  assert.ok(gaps.every((gap) => gap.minutes >= 15 && gap.height >= 48 && gap.height <= 96 && gap.height % 8 === 0));
  assert.equal(capacity.busyPercent + capacity.freePercent, 100);
  // No gap overlaps a block.
  for (const gap of gaps) assert.ok(!plan.schedule.some((block) => block.start < gap.end && gap.start < block.end));
  const shrunk = shrinkSpentGaps(gaps, 13 * 60);
  assert.ok(shrunk.filter((gap) => gap.end <= 13 * 60).every((gap) => gap.spent && gap.height <= 32));
  assert.ok(shrunk.filter((gap) => gap.start >= 13 * 60 && gap.minutes >= 15).every((gap) => !gap.spent));
  // Hour lines are hidden inside a pill.
  assert.ok(visibleHourMarkers(start, end, gaps).every((minute) => !gaps.some((gap) => minute > gap.start && minute < gap.end)));
});

test("offer: only what is still ahead and before midnight", () => {
  assert.equal(offerGap({ start: 600, end: 700, minutes: 100 }, 690), null);
  assert.deepEqual([offerGap({ start: 600, end: 700, minutes: 100 }, 640)].map((gap) => [gap.start, gap.end]), [[640, 700]]);
  assert.equal(offerGap({ start: 1430, end: 1500, minutes: 70 }, 0)?.end ?? null, null);
});

test("day status: relaxed, tight under 90 free minutes or a 72% load, crowded past 92%", () => {
  const tasks = (minutes) => [{ kind: "prayer", duration: 30 }, { kind: "task", duration: minutes }];
  assert.equal(dayRisk(tasks(60), { gapMinutes: 300 }), "balanced");
  assert.equal(dayRisk(tasks(60), { gapMinutes: 60 }), "tight");
  assert.equal(dayRisk(tasks(300), { gapMinutes: 100 }), "tight");
  assert.equal(dayRisk(tasks(300), { gapMinutes: 20 }), "overloaded");
  assert.equal(dayRisk([], { gapMinutes: 0 }), "tight");
});

test("active block: the one under way, else the next open one", () => {
  const schedule = [{ id: "a", start: 300, end: 330 }, { id: "b", start: 400, end: 460 }, { id: "c", start: 500, end: 520 }];
  assert.deepEqual(activeBlock(schedule, new Set(), 410), { block: schedule[1], current: true });
  assert.deepEqual(activeBlock(schedule, new Set(["b"]), 410), { block: schedule[2], current: false });
  assert.deepEqual(activeBlock(schedule, new Set(["a", "b", "c"]), 410), { block: null, current: false });
});

test("marking done and undoing: tasks keep their minutes, habits log the full target, undo clears both", () => {
  const snapshot = buildPlanSnapshot({ schedule: plan.schedule, completedIds: new Set(), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "medium", language: "ar", timezone: "Africa/Cairo", tasks: [] });
  const task = plan.schedule.find((block) => block.kind === "task" && block.sourceId === "t1");
  const done = markBlock(snapshot, task, true, { minutes: task.duration });
  assert.ok(done.completedIds.has(task.id));
  assert.equal(done.actualByBlock[task.id], task.duration);
  const undone = markBlock({ ...snapshot, completed_ids: [...done.completedIds], actual_by_block: done.actualByBlock }, task, false);
  assert.equal(undone.completedIds.has(task.id), false);
  assert.equal(task.id in undone.actualByBlock, false);

  const habit = { id: "h1", title: "ورد", amount: 2, minimum_amount: 1, unit: "pages" };
  const habitBlock = { id: "hb", kind: "task", sourceId: "habit-h1", sourceHabitId: "h1", start: 400, end: 410, duration: 10 };
  const logged = markBlock(snapshot, habitBlock, true, { habit, logDate: date });
  assert.deepEqual([logged.habitResults.h1.actual_amount, logged.habitResults.h1.completed_target, logged.habitResults.h1.log_date], [2, true, date]);
  const cleared = markBlock({ ...snapshot, habit_results: logged.habitResults, completed_ids: ["hb"] }, habitBlock, false);
  assert.deepEqual([cleared.habitResults.h1.actual_amount, cleared.habitResults.h1.completed_target], [0, false]);
});

test("a revision sits on the current head and stays a valid snapshot", () => {
  const snapshot = buildPlanSnapshot({ schedule: plan.schedule, completedIds: new Set(), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "medium", language: "ar", timezone: "Africa/Cairo", tasks: [] });
  const first = planRevision({ date, snapshot, event: { type: "approve" }, operationId: "op1", recordedAt: "2026-12-05T05:00:00.000Z" });
  assert.deepEqual(first.parent_ids, []);
  assert.equal(first.event.type, "approve");
  const second = planRevision({ date, head: first, snapshot, event: { type: "complete", block_id: "x" }, operationId: "op2", recordedAt: "2026-12-05T06:00:00.000Z" });
  assert.deepEqual(second.parent_ids, ["op1"]);
  assert.doesNotThrow(() => validateSnapshot(second.snapshot));
});

// M2 letter B: completing as the website does.
test("a ticked habit is logged at its full amount (the habit's own field)", () => {
  const snapshot = buildPlanSnapshot({ schedule: plan.schedule, completedIds: new Set(), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "medium", language: "ar", timezone: "Africa/Cairo", tasks: [] });
  const habit = { id: "h2", title: "ورد", amount: 4, minimum_amount: 1, unit: "pages" };
  const block = { id: "hb2", kind: "task", sourceId: "habit-h2", sourceHabitId: "h2", start: 400, end: 410, duration: 10 };
  const logged = markBlock(snapshot, block, true, { habit, logDate: date });
  assert.deepEqual([logged.habitResults.h2.actual_amount, logged.habitResults.h2.completed_target], [4, true]);
});

test("a task records the minutes it took, or none, and «انتهت كلها» after a shortened version", () => {
  const snapshot = buildPlanSnapshot({ schedule: plan.schedule, completedIds: new Set(), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "medium", language: "ar", timezone: "Africa/Cairo", tasks: [] });
  const task = plan.schedule.find((block) => block.kind === "task" && block.sourceId === "t1");
  assert.equal(markBlock(snapshot, task, true, { minutes: 75 }).actualByBlock[task.id], 75);
  assert.equal(task.id in markBlock(snapshot, task, true).actualByBlock, false);
  const finished = markBlock(snapshot, task, true, { minutes: 20, taskFinished: true });
  assert.deepEqual(finished.taskOverrides.t1, { status: "completed" });
  const reopened = markBlock({ ...snapshot, completed_ids: [task.id], task_overrides: finished.taskOverrides }, task, false);
  assert.equal("t1" in reopened.taskOverrides, false);
});

test("completing asks: a habit its result, a task its minutes once, a prayer nothing", () => {
  const task = plan.schedule.find((block) => block.kind === "task" && block.sourceId === "t1");
  const prayer = plan.schedule.find((block) => block.kind === "prayer");
  const habitBlock = { id: "hb", kind: "task", sourceId: "habit-h1", sourceHabitId: "h1", start: 400, end: 410, duration: 10 };
  assert.equal(completionQuestion(habitBlock, [{ id: "h1" }]), "habit");
  assert.equal(completionQuestion(task, []), "actual");
  assert.equal(completionQuestion(task, [], { [task.id]: 30 }), null);
  assert.equal(completionQuestion(prayer, []), null);
});

test("a habit result opens or closes all its blocks, by whether it counts", () => {
  const habit = { id: "h1", title: "ورد", amount: 4, minimum_amount: 2, unit: "pages" };
  const schedule = [...plan.schedule, { id: "hb-a", kind: "task", sourceHabitId: "h1", start: 1000, end: 1010, duration: 10 }, { id: "hb-b", kind: "task", sourceHabitId: "h1", start: 1100, end: 1110, duration: 10 }];
  const snapshot = buildPlanSnapshot({ schedule, completedIds: new Set(), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "medium", language: "ar", timezone: "Africa/Cairo", tasks: [] });
  const minimum = applyHabitResult(snapshot, { habit_id: "h1", log_date: date, actual_amount: 2, actual_duration_minutes: 12, completed_target: false, used_minimum: true }, habit);
  assert.ok(minimum.completedIds.has("hb-a") && minimum.completedIds.has("hb-b"));
  assert.deepEqual([minimum.actualByBlock["hb-a"], minimum.actualByBlock["hb-b"]], [12, 0]);
  const partial = applyHabitResult({ ...snapshot, completed_ids: ["hb-a", "hb-b"] }, { habit_id: "h1", log_date: date, actual_amount: 1, actual_duration_minutes: 5, completed_target: false, used_minimum: false }, habit);
  assert.equal(partial.completedIds.has("hb-a"), false);
  assert.equal(partial.habitResults.h1.actual_amount, 1);
});

test("the estimate line follows the website's 20% bands", () => {
  assert.equal(estimateMessageKey(60, 80), "estimateUnder");
  assert.equal(estimateMessageKey(60, 40), "estimateOver");
  assert.equal(estimateMessageKey(60, 65), "estimateAccurate");
});

test("«لم أستطع»: nearest free place, after the next prayer, or tomorrow", () => {
  const task = plan.schedule.find((block) => block.kind === "task" && block.sourceId === "t1");
  const end = timeToMinutes("23:00");
  const now = task.start + 10;
  const options = recoverySuggestions(task, plan.schedule, end, now);
  assert.ok(options.nearest >= Math.max(now + 5, task.end) && options.nearest % 5 === 0);
  const others = plan.schedule.filter((block) => block.id !== task.id);
  assert.ok(!others.some((block) => options.nearest < block.end && options.nearest + task.duration > block.start));
  assert.ok(options.nextPrayer && options.afterPrayer >= options.nextPrayer.end);
  assert.equal(recoverySuggestions(task, plan.schedule, end, end).nearest, null);

  const snapshot = buildPlanSnapshot({ schedule: plan.schedule, completedIds: new Set(), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "medium", language: "ar", timezone: "Africa/Cairo", tasks: [] });
  const moved = recoverBlock(snapshot, task, "nearest", options.nearest, date, "سبب");
  const block = moved.schedule.find((item) => item.id === task.id);
  assert.deepEqual([block.start, block.end, block.recovered, block.placementReason], [options.nearest, options.nearest + task.duration, true, "سبب"]);
  const deferred = recoverBlock(snapshot, task, "tomorrow", null, date);
  assert.equal(deferred.schedule.some((item) => item.sourceId === "t1"), false);
  assert.deepEqual(deferred.taskOverrides.t1, { status: "deferred", scheduled_date: "2026-12-06", start_time: "", end_time: "" });
});
