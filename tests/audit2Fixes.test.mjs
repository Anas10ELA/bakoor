// Regression tests for the second audit (2026-11-18), batch 1: logic and data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { fixtureTimings } from "./prayerFixture.mjs";

register("./aliasHooks.mjs", import.meta.url);
const {
  buildDayPath,
  buildDayPathVariants,
  buildHabitTasks,
  buildSacredBlocks,
  buildTaskSuggestions,
  pickOverdueToKeep,
  taskDuplicatesHabit,
  unfinishedBefore,
} = await import("../src/lib/dayPath.js");
const { weeklyStats, habitWeekResult, localCreatedDate, missedYesterday, weekDatesEndingOn } = await import("../src/lib/habitStats.js");
const { clearedHabitResult, habitLogCountsAsDone, canUpdateHabitResult } = await import("../src/lib/habitOutcome.js");
const { demoHabits, demoHabitLogs, fallbackPrayerTimes } = await import("../src/data/demoData.js");
const { beforeFajrPlan, dayEndForBedtime, formatSleepHours } = await import("../src/lib/sleep.js");
const { buildPlanSnapshot, taskProgress } = await import("../src/lib/dayMemory.js");

const today = "2026-11-18";
const tomorrow = "2026-11-19";
const task = (id, minutes, extra = {}) => ({ id, title: `Task ${id}`, status: "planned", scheduled_date: today, duration_minutes: minutes, priority: "important", energy_required: "medium", ...extra });
const taskBlocks = (path) => path.schedule.filter((block) => block.kind === "task");

// ---- 1. "Prepare tomorrow" carries today's unfinished tasks without copies ----

test("today's unfinished tasks are offered to move, not suggested as new copies", () => {
  const room = task("room", 30, { title: "ترتيب غرفتي", recurrence_key: "ترتيب غرفتي" });
  const doneBefore = task("room-old", 30, { title: "ترتيب غرفتي", recurrence_key: "ترتيب غرفتي", status: "completed", scheduled_date: "2026-11-15" });
  const gym = task("gym", 60, { title: "الذهاب إلى النادي", recurrence_key: "الذهاب إلى النادي", status: "completed", scheduled_date: "2026-11-16" });
  const finishedToday = task("call", 15, { status: "completed" });
  const tasks = [room, doneBefore, gym, finishedToday];

  assert.deepEqual(unfinishedBefore(tasks, tomorrow).map((item) => item.id), ["room"]);
  const keys = buildTaskSuggestions(tasks, tomorrow).map((item) => item.key);
  assert.ok(!keys.includes("ترتيب غرفتي"), "an open task is never suggested as a new copy");
  assert.ok(keys.includes("الذهاب إلى النادي"), "finished history is still suggested");
});

test("moving the same record to tomorrow schedules it once the next morning", () => {
  const room = task("room", 30, { title: "ترتيب غرفتي" });
  // What "move to tomorrow" does: change the record's date, no new record.
  const moved = [{ ...room, scheduled_date: tomorrow }];
  const morning = buildDayPath({ tasks: moved, timings: fixtureTimings, date: tomorrow, today: tomorrow, notBefore: 8 * 60, language: "ar" });
  assert.equal(taskBlocks(morning).filter((block) => block.sourceId === "room").length, 1);
  // And the tomorrow plan built the evening before already contains it.
  const evening = buildDayPath({ tasks: moved, timings: fixtureTimings, date: tomorrow, today, language: "ar" });
  assert.equal(taskBlocks(evening).length, 1);
});

test("habit and cancelled tasks are never offered for tomorrow", () => {
  const tasks = [task("h", 20, { is_habit: true }), task("x", 20, { status: "cancelled" })];
  assert.deepEqual(unfinishedBefore(tasks, tomorrow), []);
  assert.deepEqual(buildTaskSuggestions(tasks, tomorrow), []);
});

// ---- 2 and 3. Habit duplicates: strict matching, notice in every plan ----

test("one-word habits match only the same word, so real tasks stay", () => {
  assert.equal(taskDuplicatesHabit("قراءة العقد", "قراءة"), false);
  assert.equal(taskDuplicatesHabit("مذاكرة الفيزياء", "مذاكرة"), false);
  assert.equal(taskDuplicatesHabit("رياضة مع أحمد اليوم", "رياضة"), false);
  assert.equal(taskDuplicatesHabit("قراءة", "قراءة"), true);
  assert.equal(taskDuplicatesHabit("رياضة 30 دقيقة", "رياضة"), true);
});

test("numbers, units and small words are ignored when matching", () => {
  assert.equal(taskDuplicatesHabit("قراءة 10 صفحات من كتاب العادات", "قراءة كتاب"), true);
  assert.equal(taskDuplicatesHabit("قراءة الورد القرآني", "ورد قرآني"), true);
  assert.equal(taskDuplicatesHabit("قراءة ٢ حزب من الورد القرآني", "ورد قرآني"), true);
  assert.equal(taskDuplicatesHabit("Read 20 pages of a book", "Read book"), true);
  assert.equal(taskDuplicatesHabit("قراءة كتاب الفيزياء للامتحان", "قراءة كتاب"), false);
});

test("the duplicate notice appears in the full, balanced and minimum plans", () => {
  const wird = { id: "wird", title: "ورد قرآني", amount: 1, minimum_amount: 1, unit: "hizb", duration_minutes: 20, active: true };
  const tasks = [...buildHabitTasks([wird], [], today, "ar"), task("w", 30, { title: "قراءة الورد القرآني", priority: "essential" }), task("contract", 30, { title: "قراءة العقد" })];
  const variants = buildDayPathVariants({ tasks, timings: fixtureTimings, date: today, today, language: "ar" });
  ["full", "balanced", "minimum"].forEach((id) => {
    assert.deepEqual(variants[id].duplicates.map((item) => item.taskId), ["w"], `${id} plan`);
    assert.ok(taskBlocks(variants[id]).some((block) => block.sourceId === "contract"), `${id} keeps "قراءة العقد"`);
  });
});

// ---- 4. Deep-work sessions stay in order and out of the night ----

test("deep-work sessions come in order, before Isha, 15 minutes apart", () => {
  const deep = task("deep", 300, { is_deep_work: true, energy_required: "high" });
  const path = buildDayPath({ tasks: [deep], timings: fixtureTimings, date: today, today, notBefore: 7 * 60, language: "en", profile: { deep_work_session_minutes: 90 } });
  const sessions = taskBlocks(path);
  const bySegment = [...sessions].sort((a, b) => a.segment - b.segment);
  const byTime = [...sessions].sort((a, b) => a.start - b.start);
  assert.deepEqual(bySegment.map((block) => block.id), byTime.map((block) => block.id), "session n+1 is never before session n");
  byTime.slice(1).forEach((block, index) => assert.ok(block.start - byTime[index].end >= 15));
  const ishaStart = 19 * 60;
  sessions.forEach((block) => assert.ok(block.end <= ishaStart, `${block.id} ends ${block.end}, after Isha`));
});

test("a deep session that does not fit before Isha is listed, not put at night", () => {
  const deep = task("late", 240, { is_deep_work: true, energy_required: "high" });
  const path = buildDayPath({ tasks: [deep], timings: fixtureTimings, date: today, today, notBefore: 16 * 60, language: "en", profile: { deep_work_session_minutes: 90 } });
  taskBlocks(path).forEach((block) => assert.ok(block.end <= 19 * 60));
  assert.ok(path.unscheduled.some((item) => item.taskId === "late"));
});

test("two deep tasks in a row keep a 15-minute break", () => {
  const a = task("a", 90, { is_deep_work: true, energy_required: "high" });
  const b = task("b", 90, { is_deep_work: true, energy_required: "high" });
  const path = buildDayPath({ tasks: [a, b], timings: fixtureTimings, date: today, today, notBefore: 5 * 60 + 50, language: "en" });
  const [first, second] = taskBlocks(path).sort((x, y) => x.start - y.start);
  assert.ok(second.start - first.end >= 15, `gap ${second.start - first.end}`);
});

// ---- 5. Weekly continuity counts only expected days ----

const dates = weekDatesEndingOn(today);
const log = (habit_id, log_date) => ({ habit_id, log_date, actual_amount: 1 });

test("a Tuesday habit logged every day reads 1/1, not 7/1", () => {
  const tuesday = { id: "tue", title: "Tuesday", amount: 1, minimum_amount: 1, repeat_days: [2], active: true };
  const stats = weeklyStats([tuesday], dates.map((date) => log("tue", date)), today);
  assert.equal(stats.expected, 1);
  assert.equal(stats.completed, 1);
  assert.equal(stats.rate, 100);
});

test("a paused habit's logs do not inflate the week", () => {
  const paused = { id: "p", title: "Paused", amount: 1, minimum_amount: 1, active: false };
  const active = { id: "a", title: "Active", amount: 1, minimum_amount: 1, active: true };
  const stats = weeklyStats([paused, active], [...dates.map((date) => log("p", date)), log("a", today)], today);
  assert.deepEqual([stats.completed, stats.expected], [1, 7]);
  assert.ok(stats.rate <= 100);
});

test("a card's rate never passes 100%", () => {
  const tuesday = { id: "tue", amount: 1, minimum_amount: 1, repeat_days: [2], active: true };
  assert.equal(habitWeekResult(tuesday, dates.map((date) => log("tue", date)), dates).rate, 100);
});

test("created_date is read as a local day, not cut from a UTC timestamp", () => {
  assert.equal(localCreatedDate("2026-11-18"), "2026-11-18");
  const created = new Date(2026, 10, 18, 1, 0);
  assert.equal(localCreatedDate(created.toISOString()), "2026-11-18");
  assert.equal(localCreatedDate(""), "");
});

// ---- 6. Sleep: readable hours, no past bedtime, day ends after Isha ----

test("sleep hours are shown rounded", () => {
  assert.equal(formatSleepHours(170), "2.8");
  assert.equal(formatSleepHours(480), "8");
  assert.equal(formatSleepHours(450), "7.5");
});

test("at 04:40 with Fajr at 05:00 no bedtime in the past is proposed", () => {
  const plan = beforeFajrPlan({ nowMinute: 4 * 60 + 40, fajr: "05:00", duration: 480, latency: 15 });
  assert.equal(plan.fitsTonight, false);
  assert.equal(plan.tooLate, true);
  assert.equal(plan.bedtime, null);
  assert.equal(plan.sleepMinutes, 0);
  assert.equal(plan.napMinutes, 90);
});

test("an early bedtime never ends the day before Isha is over", () => {
  assert.equal(dayEndForBedtime("18:30", "19:00"), "19:40");
  assert.equal(dayEndForBedtime("22:30", "19:00"), "22:30");
  assert.equal(dayEndForBedtime("22:30"), "22:30");
  assert.equal(dayEndForBedtime("00:30", "19:00"), null);
});

// ---- 7. "Keep only what matters" keeps the essential task ----

test("an essential task longer than the free time is kept in its short version", () => {
  const big = task("big", 240, { scheduled_date: "2026-11-16", priority: "essential", minimum_duration_minutes: 60 });
  const small = task("small", 30, { scheduled_date: "2026-11-16" });
  const { keep, keepMinimum, release } = pickOverdueToKeep([big, small], 180);
  assert.ok(keep.some((item) => item.id === "big"));
  assert.deepEqual(keepMinimum.map((item) => item.id), ["big"]);
  assert.ok(!release.some((item) => item.id === "big"));
});

// ---- 8. A finished short version carries only the remaining time ----

const longTask = { id: "essay", title: "Essay", status: "planned", duration_minutes: 120, scheduled_date: today };
const minimumBlock = { id: "m", sourceId: "essay", title: "Essay", kind: "task", start: 600, end: 620, duration: 20, isMinimum: true };
const planWith = (overrides = {}) => buildPlanSnapshot({ schedule: [minimumBlock], completedIds: new Set(), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "minimum", energy: "medium", language: "en", timezone: "Africa/Cairo", tasks: [longTask], ...overrides });

test("after a short version the rest returns with only the remaining minutes", () => {
  const state = planWith({ completedIds: new Set(["m"]), actualByBlock: { m: 20 } });
  assert.deepEqual(taskProgress(state, [longTask], today)[0].changes, { actual_minutes: 20, status: "in_progress", duration_minutes: 100 });
});

test("\"all finished\" after a short version completes the task", () => {
  const state = planWith({ completedIds: new Set(["m"]), actualByBlock: { m: 20 }, taskOverrides: { essay: { status: "completed" } } });
  assert.deepEqual(taskProgress(state, [longTask], today)[0].changes, { status: "completed", actual_minutes: 20 });
});

test("reopening the short version gives the full duration back", () => {
  const shortened = { ...longTask, status: "in_progress", duration_minutes: 100 };
  const previous = planWith();
  const state = planWith({ previous, tasks: [shortened] });
  assert.deepEqual(taskProgress(state, [shortened], today)[0].changes, { actual_minutes: 0, status: "planned", duration_minutes: 120 });
});

// ---- 9 and 10. Evening anchors and missing prayer times ----

test("an after-Maghrib task planned at 21:00 is flagged as past its window", () => {
  const path = buildDayPath({ tasks: [task("m", 30, { preferred_anchor: "after_maghrib" })], timings: fixtureTimings, date: today, today, notBefore: 21 * 60, language: "en" });
  const block = taskBlocks(path)[0];
  assert.equal(block.anchorMissed, true);
  assert.match(block.placementReason, /had passed/);
});

test("missing prayer times leave prayers out instead of drawing them at 00:00", () => {
  assert.deepEqual(buildSacredBlocks({}, "en"), []);
  const partial = buildSacredBlocks({ ...fixtureTimings, Isha: "" }, "en");
  assert.ok(!partial.some((block) => block.id === "prayer-Isha"));
  assert.ok(partial.every((block) => block.start > 0));
});

// ---- Batch 2: habit corrections and demo data ----

test("a habit result logged by mistake can be cleared", () => {
  const habit = { id: "walk", amount: 30, minimum_amount: 10, unit: "minutes" };
  const cleared = clearedHabitResult(habit, today);
  assert.equal(cleared.actual_amount, 0);
  assert.equal(cleared.log_date, today);
  assert.equal(habitLogCountsAsDone(cleared, habit), false);
  assert.equal(canUpdateHabitResult(cleared), false);
});

test("a habit missed yesterday can still be logged for yesterday", () => {
  const daily = { id: "d", amount: 1, minimum_amount: 1, active: true };
  assert.equal(missedYesterday(daily, [], today), "2026-11-17");
  assert.equal(missedYesterday(daily, [log("d", "2026-11-17")], today), null);
  const tuesdayOnly = { id: "t", amount: 1, minimum_amount: 1, repeat_days: [2], active: true };
  assert.equal(missedYesterday(tuesdayOnly, [], today), "2026-11-17", "17 Nov 2026 is a Tuesday");
  const sundayOnly = { ...tuesdayOnly, repeat_days: [0] };
  assert.equal(missedYesterday(sundayOnly, [], today), null);
  assert.equal(missedYesterday({ ...daily, created_date: today }, [], today), null, "not expected before it existed");
});

test("demo habits show a real week instead of 1/21", () => {
  const demoToday = demoHabitLogs.at(-1).log_date;
  const stats = weeklyStats(demoHabits, demoHabitLogs, demoToday);
  assert.equal(stats.expected, 21);
  assert.ok(stats.rate >= 50 && stats.rate < 100, `rate ${stats.rate}`);
});

test("demo prayer times are late-autumn times in order", () => {
  const order = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"].map((key) => fallbackPrayerTimes[key]);
  assert.deepEqual([...order].sort(), order);
  assert.ok(fallbackPrayerTimes.Isha < "19:00");
});
