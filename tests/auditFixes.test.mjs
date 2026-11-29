// Regression tests for the 2026-11-17 QA audit (level 0 and level 1 items).
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { fixtureTimings } from "./prayerFixture.mjs";

register("./aliasHooks.mjs", import.meta.url);
const {
  buildDayPath,
  buildDayPathVariants,
  buildHabitTasks,
  isOverdueTask,
  lateDayState,
  nextDateAfter,
  pickOverdueToKeep,
  planningNotBefore,
  planningStartMinute,
  summarizeOverdue,
  taskBelongsToDate,
  taskDuplicatesHabit,
} = await import("../src/lib/dayPath.js");
const { canUpdateHabitResult, habitQuickAmounts, initialCheckInAmount, buildHabitResultPayload, habitLogCountsAsDone } = await import("../src/lib/habitOutcome.js");
const { weeklyStats, expectedHabitDates, weekDatesEndingOn } = await import("../src/lib/habitStats.js");
const { beforeFajrPlan, dayEndForBedtime, nextFajrDate } = await import("../src/lib/sleep.js");
const { t } = await import("../src/lib/i18n.js");

const date = "2026-11-17";
const task = (id, minutes, extra = {}) => ({ id, title: `Task ${id}`, status: "planned", scheduled_date: date, duration_minutes: minutes, priority: "important", energy_required: "medium", ...extra });
const eightTasks = Array.from({ length: 8 }, (_, index) => task(`t${index}`, 45));
const taskBlocks = (path) => path.schedule.filter((block) => block.kind === "task");

// ---- Level 0.1: the plan for today never starts in the past ----

test("a plan built late at night places no task before the current time", () => {
  // The audit scenario: opened at 23:22 with a day ending at 23:59.
  const path = buildDayPath({ tasks: eightTasks, timings: fixtureTimings, date, dayEnd: "23:59", notBefore: 23 * 60 + 22, language: "en" });
  assert.equal(path.planFrom, 23 * 60 + 30);
  assert.equal(path.startsLate, true);
  taskBlocks(path).forEach((block) => assert.ok(block.start >= 23 * 60 + 22, `${block.id} starts at ${block.start}`));
  assert.ok(path.unscheduled.length >= 7, "almost nothing fits in the last half hour");
  assert.equal(path.capacity.risk, "overloaded");
});

test("a plan built mid-morning schedules from now and counts only the remaining capacity", () => {
  const fromStart = buildDayPath({ tasks: eightTasks, timings: fixtureTimings, date, language: "en" });
  const fromTen = buildDayPath({ tasks: eightTasks, timings: fixtureTimings, date, notBefore: 10 * 60, language: "en" });
  taskBlocks(fromTen).forEach((block) => assert.ok(block.start >= 10 * 60 + 5));
  assert.ok(fromTen.capacity.availableMinutes < fromStart.capacity.availableMinutes);
  // Prayers stay on the timeline even when they are already over.
  assert.ok(fromTen.schedule.some((block) => block.id === "prayer-Fajr"));
});

test("no task in any proposal is already over when the plan is adopted", () => {
  const minute = 16 * 60 + 2;
  const { full, balanced, minimum } = buildDayPathVariants({ tasks: eightTasks, timings: fixtureTimings, date, notBefore: minute, language: "en" });
  [full, balanced, minimum].forEach((variant) => {
    const past = taskBlocks(variant).filter((block) => block.end <= minute);
    assert.deepEqual(past, [], `${variant.id} has past tasks`);
  });
});

test("tomorrow's plan and plans without a clock still use the whole day", () => {
  const path = buildDayPath({ tasks: [task("a", 30)], timings: fixtureTimings, date, language: "en" });
  assert.equal(path.planFrom, path.dayStart);
  assert.equal(path.startsLate, false);
  assert.equal(planningNotBefore("2026-11-18", new Date(2026, 10, 17, 23, 22)), null);
  assert.equal(planningNotBefore("2026-11-17", new Date(2026, 10, 17, 23, 22)), 23 * 60 + 22);
  assert.equal(planningStartMinute(240, 1380, 100), 240);
  assert.equal(planningStartMinute(240, 1380, 1379), 1380);
});

// ---- Level 0.2: after Isha the app asks, it never decides ----

test("after Isha the day counts as late so the app asks the question", () => {
  // Isha 19:00 + 40 minutes of prayer.
  assert.equal(lateDayState({ minute: 19 * 60 + 39, timings: fixtureTimings, dayEnd: "23:00" }).late, false);
  const late = lateDayState({ minute: 19 * 60 + 40, timings: fixtureTimings, dayEnd: "23:00" });
  assert.equal(late.late, true);
  assert.equal(late.afterIsha, true);
});

test("less than an hour left also asks, even without prayer times", () => {
  const state = lateDayState({ minute: 22 * 60 + 10, timings: {}, dayEnd: "23:00" });
  assert.equal(state.late, true);
  assert.equal(state.shortDay, true);
  assert.equal(state.afterIsha, false);
  assert.equal(lateDayState({ minute: 9 * 60, timings: {}, dayEnd: "23:00" }).late, false);
});

test("the question offers both answers in Arabic and English", () => {
  ["ar", "en"].forEach((language) => {
    ["lateDayTitle", "lateDayAfterIsha", "lateDayShort", "lateDayFinishToday", "lateDayPrepareTomorrow"].forEach((key) => {
      assert.notEqual(t(language, key), key, `${language}.${key} is missing`);
    });
  });
});

// ---- Level 0.3: deferred tasks never vanish ----

test("a task deferred to a day that has passed carries into today", () => {
  const deferred = task("d", 30, { status: "deferred", scheduled_date: "2026-11-15" });
  assert.equal(taskBelongsToDate(deferred, "2026-11-17", "2026-11-17"), true);
  assert.equal(taskBelongsToDate(deferred, "2026-11-18", "2026-11-18"), true);
  assert.equal(isOverdueTask(deferred, "2026-11-17"), true);
  const path = buildDayPath({ tasks: [deferred], timings: fixtureTimings, date, today: date, language: "en" });
  const block = taskBlocks(path)[0];
  assert.equal(block.sourceId, "d");
  assert.equal(block.carriedFrom, "2026-11-15");
});

test("a deferred task stays out of days before its target day", () => {
  const deferred = task("d", 30, { status: "deferred", scheduled_date: "2026-11-18" });
  assert.equal(taskBelongsToDate(deferred, "2026-11-17", "2026-11-17"), false);
  assert.equal(taskBelongsToDate(deferred, "2026-11-18", "2026-11-17"), true);
  assert.equal(taskBelongsToDate({ ...deferred, status: "cancelled", scheduled_date: "2026-11-01" }, "2026-11-17", "2026-11-17"), false);
});

test("deferring moves to the day after the plan's day, not after the device clock", () => {
  assert.equal(nextDateAfter("2026-11-18"), "2026-11-19");
  assert.equal(nextDateAfter("2026-11-30"), "2026-12-01");
  assert.equal(nextDateAfter("2026-12-31"), "2027-01-01");
});

// ---- Level 0.4: the habit check-in does not start at the full target ----

const reading = { id: "reading", title: "Reading", amount: 10, minimum_amount: 3, unit: "pages", duration_minutes: 20, active: true };

test("a new check-in starts empty, so one tap on Save cannot record the full target", () => {
  assert.equal(initialCheckInAmount(undefined), "");
  assert.equal(initialCheckInAmount({ actual_amount: 0 }), "");
  // An empty amount is not a result that can be saved as done.
  assert.equal(habitLogCountsAsDone({ actual_amount: Number("" || 0) }, reading), false);
});

test("a correction starts at the saved amount", () => {
  assert.equal(initialCheckInAmount({ actual_amount: 3 }), 3);
});

test("quick answers give the full target and the minimum in one tap", () => {
  assert.deepEqual(habitQuickAmounts(reading), { full: 10, minimum: 3, hasDistinctMinimum: true });
  assert.equal(habitQuickAmounts({ amount: 5, minimum_amount: 5 }).hasDistinctMinimum, false);
  assert.equal(buildHabitResultPayload({ habit: reading, logDate: date, actualAmount: habitQuickAmounts(reading).minimum }).used_minimum, true);
});

// ---- Level 0.5: a result can be corrected whatever its outcome ----

test("partial, minimum and full results can all be updated", () => {
  assert.equal(canUpdateHabitResult({ actual_amount: 2 }), true);
  assert.equal(canUpdateHabitResult({ actual_amount: 3 }), true);
  assert.equal(canUpdateHabitResult({ actual_amount: 10 }), true);
  assert.equal(canUpdateHabitResult(undefined), false);
});

test("correcting a minimum result down to partial puts the habit back in the plan", () => {
  const minimum = { habit_id: "reading", log_date: date, actual_amount: 3 };
  assert.deepEqual(buildHabitTasks([reading], [minimum], date, "en"), []);
  const corrected = { ...minimum, ...buildHabitResultPayload({ habit: reading, logDate: date, actualAmount: 2 }) };
  assert.equal(buildHabitTasks([reading], [corrected], date, "en").length, 1);
});

// ---- Level 1: coming back after an absence ----

test("returning after two days lists overdue tasks oldest first", () => {
  const tasks = [
    task("old", 60, { scheduled_date: "2026-11-15" }),
    task("newer", 30, { scheduled_date: "2026-11-16", status: "deferred" }),
    task("today", 30, { scheduled_date: "2026-11-17" }),
    task("done", 30, { scheduled_date: "2026-11-15", status: "completed" }),
  ];
  const summary = summarizeOverdue(tasks, "2026-11-17");
  assert.deepEqual(summary.tasks.map((item) => item.id), ["old", "newer"]);
  assert.equal(summary.daysAway, 2);
  assert.equal(summary.minutes, 90);
});

test("keep only what matters fills about 70% of the free time, essential first", () => {
  const overdue = [
    task("a", 60, { scheduled_date: "2026-11-15", priority: "important" }),
    task("b", 60, { scheduled_date: "2026-11-16", priority: "essential" }),
    task("c", 60, { scheduled_date: "2026-11-15", priority: "optional" }),
    task("d", 60, { scheduled_date: "2026-11-14", priority: "important" }),
  ];
  const { keep, release, usedMinutes } = pickOverdueToKeep(overdue, 200);
  assert.deepEqual(keep.map((item) => item.id), ["b", "d"]);
  assert.deepEqual(release.map((item) => item.id).sort(), ["a", "c"]);
  assert.ok(usedMinutes <= 140);
});

test("twelve overdue hours are reported as overloaded, not as tight", () => {
  const tasks = Array.from({ length: 12 }, (_, index) => task(`o${index}`, 60, { scheduled_date: "2026-11-15" }));
  const path = buildDayPath({ tasks, timings: fixtureTimings, date, today: date, notBefore: 8 * 60, language: "en" });
  assert.equal(path.capacity.risk, "overloaded");
});

// ---- Level 1: weekly continuity for a new habit ----

test("a habit created today and done today shows 100%, not 14%", () => {
  const habit = { ...reading, created_date: "2026-11-17T08:00:00Z" };
  const stats = weeklyStats([habit], [{ habit_id: "reading", log_date: "2026-11-17", actual_amount: 10 }], "2026-11-17");
  assert.equal(stats.expected, 1);
  assert.equal(stats.rate, 100);
  assert.deepEqual(weekDatesEndingOn("2026-11-17"), ["2026-11-11", "2026-11-12", "2026-11-13", "2026-11-14", "2026-11-15", "2026-11-16", "2026-11-17"]);
  assert.equal(expectedHabitDates({ ...reading }, weekDatesEndingOn("2026-11-17")).length, 7);
});

// ---- Level 1: sleep calculator around midnight and Fajr ----

test("after midnight the next Fajr is today's", () => {
  assert.equal(nextFajrDate({ nowMinute: 90, todayFajr: "05:00", today: "2026-11-18", tomorrow: "2026-11-19" }), "2026-11-18");
  assert.equal(nextFajrDate({ nowMinute: 23 * 60, todayFajr: "05:00", today: "2026-11-18", tomorrow: "2026-11-19" }), "2026-11-19");
  assert.equal(nextFajrDate({ nowMinute: 90, todayFajr: null, today: "2026-11-18", tomorrow: "2026-11-19" }), "2026-11-19");
});

test("sleeping at 01:30 with Fajr at 05:00 proposes sleep now plus a nap, not a bedtime in the past", () => {
  const plan = beforeFajrPlan({ nowMinute: 90, fajr: "05:00", duration: 480, latency: 15 });
  assert.equal(plan.fitsTonight, false);
  assert.equal(plan.bedtime, "01:30");
  assert.equal(plan.wakeTime, "04:45");
  assert.equal(plan.sleepMinutes, 180);
  assert.equal(plan.napMinutes, 90);
});

test("an early evening still gets a normal bedtime before Fajr", () => {
  const plan = beforeFajrPlan({ nowMinute: 20 * 60, fajr: "05:00", duration: 420, latency: 15 });
  assert.equal(plan.fitsTonight, true);
  assert.equal(plan.bedtime, "21:30");
  assert.equal(plan.napMinutes, 0);
});

test("an evening bedtime becomes the end of the planned day", () => {
  assert.equal(dayEndForBedtime("22:30"), "22:30");
  assert.equal(dayEndForBedtime("00:30"), null);
});

// ---- Level 1: deep work and prayer windows ----

test("deep-work sessions get at least a 15-minute break between them", () => {
  const deep = task("deep", 300, { is_deep_work: true, energy_required: "high" });
  const path = buildDayPath({ tasks: [deep], timings: fixtureTimings, date, language: "en", profile: { deep_work_session_minutes: 90 } });
  const sessions = taskBlocks(path).sort((a, b) => a.start - b.start);
  assert.ok(sessions.length >= 4);
  sessions.slice(1).forEach((session, index) => {
    assert.ok(session.start - sessions[index].end >= 15, `gap before session ${index + 2} is ${session.start - sessions[index].end}`);
  });
});

test("tasks that do not fit after Maghrib are flagged instead of moved silently", () => {
  const tasks = Array.from({ length: 5 }, (_, index) => task(`m${index}`, 40, { preferred_anchor: "after_maghrib" }));
  const path = buildDayPath({ tasks, timings: fixtureTimings, date, language: "en" });
  const flagged = taskBlocks(path).filter((block) => block.anchorMissed);
  assert.ok(flagged.length >= 1);
  flagged.forEach((block) => assert.match(block.placementReason, /Maghrib/));
});

// ---- Level 1: the same wird is not scheduled twice ----

test("a task repeating an active habit is not scheduled a second time", () => {
  assert.equal(taskDuplicatesHabit("قراءة الورد القرآني", "ورد قرآني"), true);
  assert.equal(taskDuplicatesHabit("رياضة مع أحمد اليوم", "رياضة"), false);
  const wird = { id: "wird", title: "ورد قرآني", amount: 1, minimum_amount: 1, unit: "hizb", duration_minutes: 20, active: true };
  const tasks = [...buildHabitTasks([wird], [], date, "ar"), task("w", 30, { title: "قراءة الورد القرآني" })];
  const path = buildDayPath({ tasks, timings: fixtureTimings, date, language: "ar" });
  assert.deepEqual(taskBlocks(path).map((block) => block.sourceId), ["habit-wird-2026-11-17"]);
  assert.equal(path.duplicates.length, 1);
  assert.equal(path.duplicates[0].taskId, "w");
});

// ---- Level 2: a task can be tied to a prayer and marked essential ----

test("a task tied to after Asr is placed after Asr and its adhkar", () => {
  const path = buildDayPath({ tasks: [task("asr", 30, { preferred_anchor: "after_asr" })], timings: fixtureTimings, date, language: "en" });
  const block = path.schedule.find((item) => item.kind === "task");
  // Asr 15:20 + 40 minutes + 15 minutes of evening adhkar.
  assert.ok(block.start >= 15 * 60 + 20 + 40 + 15, `starts at ${block.start}`);
});

test("an essential task stays in the balanced plan ahead of an important one", () => {
  const tasks = [task("imp", 300, { priority: "important" }), task("imp2", 300, { priority: "important" }), task("ess", 300, { priority: "essential" })];
  const { balanced } = buildDayPathVariants({ tasks, timings: fixtureTimings, date, language: "en" });
  const essential = balanced.schedule.find((item) => item.sourceId === "ess");
  assert.ok(essential, "essential task is scheduled");
  assert.ok(!essential.isMinimum, "essential task keeps its full length");
});
