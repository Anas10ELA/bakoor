import { getLocalDate, habitBelongsToDate } from "@/lib/dayPath";
import { habitLogCountsAsDone } from "@/lib/habitOutcome";

// The seven days ending on (and including) the given date.
export function weekDatesEndingOn(today = getLocalDate()) {
  const [year, month, day] = String(today).split("-").map(Number);
  return Array.from({ length: 7 }, (_, index) => getLocalDate(new Date(year, month - 1, day - 6 + index, 12)));
}

// The local calendar day a record was created on. A plain YYYY-MM-DD is kept
// as is; a timestamp (often UTC from the server) is read in the device's time
// zone, so a habit created at 01:00 local time is not dated the day before.
export function localCreatedDate(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? text.slice(0, 10) : getLocalDate(parsed);
}

// A habit is only expected on days since it was created, so a new habit is
// not marked down for the days before it existed.
export function expectedHabitDates(habit, dates) {
  const created = localCreatedDate(habit?.created_date);
  return dates.filter((date) => habitBelongsToDate(habit, date) && (!created || date >= created));
}

// One habit's week: only results on days the habit was expected count, so a
// habit for Tuesdays logged every day reads 1/1, never 7/1.
export function habitWeekResult(habit, logs = [], dates = weekDatesEndingOn()) {
  const expectedDates = expectedHabitDates(habit, dates);
  const expectedSet = new Set(expectedDates);
  const completed = new Set(
    logs
      .filter((log) => log.habit_id === habit?.id && expectedSet.has(log.log_date) && habitLogCountsAsDone(log, habit))
      .map((log) => log.log_date)
  ).size;
  const expected = expectedDates.length;
  return { completed, expected, rate: expected ? Math.min(100, Math.round(completed / expected * 100)) : 0 };
}

// Yesterday's date when the habit was expected yesterday and nothing that
// counts was logged for it, so it can still be recorded late; otherwise null.
export function missedYesterday(habit, logs = [], today = getLocalDate()) {
  const [year, month, day] = String(today).split("-").map(Number);
  const yesterday = getLocalDate(new Date(year, month - 1, day - 1, 12));
  if (!expectedHabitDates(habit, [yesterday]).length) return null;
  const done = logs.some((log) => log.habit_id === habit?.id && log.log_date === yesterday && habitLogCountsAsDone(log, habit));
  return done ? null : yesterday;
}

// The week across active habits. Paused habits count neither as expected nor
// as done.
export function weeklyStats(habits = [], logs = [], today = getLocalDate()) {
  const dates = weekDatesEndingOn(today);
  const logsByHabit = new Map();
  logs.forEach((log) => {
    if (!logsByHabit.has(log.habit_id)) logsByHabit.set(log.habit_id, []);
    logsByHabit.get(log.habit_id).push(log);
  });
  let expected = 0;
  let completed = 0;
  habits.filter((habit) => habit.active !== false).forEach((habit) => {
    const result = habitWeekResult(habit, logsByHabit.get(habit.id) || [], dates);
    expected += result.expected;
    completed += result.completed;
  });
  return { completed, expected, rate: expected ? Math.min(100, Math.round(completed / expected * 100)) : 0, dates };
}

// One dot per day of the week ending today, for the habit list (Fabulous /
// Things 3 style): "done" (target or minimum met), "partial" (something
// logged, not enough), "missed" (expected and nothing counted, a past day),
// "today" (expected today, not yet done), "rest" (not expected that day,
// or before the habit existed).
export function habitWeekDots(habit, logs = [], dates = weekDatesEndingOn()) {
  const today = dates[dates.length - 1];
  const expected = new Set(expectedHabitDates(habit, dates));
  return dates.map((date) => {
    const dayLogs = logs.filter((log) => log.habit_id === habit?.id && log.log_date === date && Number(log.actual_amount) > 0);
    if (dayLogs.some((log) => habitLogCountsAsDone(log, habit))) return { date, state: "done" };
    if (!expected.has(date)) return { date, state: dayLogs.length ? "partial" : "rest" };
    if (dayLogs.length) return { date, state: "partial" };
    return { date, state: date === today ? "today" : "missed" };
  });
}
