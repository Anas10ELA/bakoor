// The habits tab in the phone app (letter M): the website's HabitComposer
// and habit list (HabitsView.jsx) steps, gathered so the phone draws the
// same list and writes the same Habit fields. No browser APIs.
import { habitBelongsToDate } from "./dayPath.js";
import { canUpdateHabitResult, habitLogCountsAsDone, habitOutcome } from "./habitOutcome.js";
import { habitWeekDots, habitWeekResult, missedYesterday } from "./habitStats.js";
import { localizeTitle, t } from "./i18n.js";
import { amountWithUnit } from "./unitCount.js";

export const HABIT_CATEGORIES = ["worship", "health", "knowledge", "family", "personal"];
export const HABIT_UNITS = ["minutes", "pages", "hizb", "repetitions", "rakahs", "kilometers"];
export const HABIT_ANCHORS = ["flexible", "after_fajr", "morning", "after_dhuhr", "after_asr", "after_maghrib", "after_isha"];
export const HABIT_ENERGIES = ["low", "medium", "high"];
export const HABIT_DURATIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120];
export const HABIT_MINIMUM_DURATIONS = [5, 10, 15, 20, 30];
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6];

// A unit's name; a unit saved as a word (older records) is shown as it is,
// never as a key.
export function habitUnitLabel(unit, language = "ar") {
  return HABIT_UNITS.includes(unit) ? t(language, `habitUnit_${unit}`) : String(unit || "");
}

const repeatDays = (habit) => (Array.isArray(habit?.repeat_days) && habit.repeat_days.length ? habit.repeat_days.map(Number) : null);

// What the form opens with: the habit being edited, else 30 minutes a day.
export function habitFormStart(habit = null, presetDays = null) {
  return {
    title: habit?.title || "",
    category: habit?.category || "personal",
    amount: String(habit?.amount ?? 30),
    unit: habit?.unit || "minutes",
    duration: Number(habit?.duration_minutes ?? 30),
    minimumAmount: String(habit?.minimum_amount ?? 5),
    minimumDuration: Number(habit?.minimum_duration_minutes ?? 5),
    energy: habit?.energy_required || "low",
    anchor: habit?.preferred_anchor || "flexible",
    days: repeatDays(habit) || presetDays || WEEKDAYS,
  };
}

export const toggleWeekday = (days, day) => (days.includes(day) ? days.filter((value) => value !== day) : [...days, day].sort((a, b) => a - b));

// The Habit fields the form writes, or { error } (a name, a target above 0
// and at least one day). For a habit measured in minutes the target is the
// time, so the duration is not asked a second time; 240 is the most a
// habit's duration may be.
export function habitFormFields(form, { editing = false } = {}) {
  const title = String(form.title || "").trim();
  const target = Number(form.amount);
  if (!title || !(target > 0) || !form.days?.length) return { error: "habitFormError" };
  const timeIsTarget = form.unit === "minutes";
  const minimum = Math.min(target, Math.max(1, Number(form.minimumAmount) || 1));
  const minutes = timeIsTarget ? Math.min(240, Math.max(5, Math.round(target))) : Number(form.duration);
  const fields = {
    title,
    category: form.category,
    amount: target,
    unit: form.unit,
    duration_minutes: minutes,
    energy_required: form.energy,
    minimum_amount: minimum,
    minimum_unit: form.unit,
    minimum_duration_minutes: Math.min(minutes, Math.max(5, timeIsTarget ? Math.round(minimum) : Number(form.minimumDuration))),
    preferred_anchor: form.anchor,
    repeat_days: [...form.days].sort((a, b) => a - b),
    frequency_per_week: form.days.length,
  };
  // Editing keeps the habit's history fields (active, counts) as they are.
  return { fields: editing ? fields : { ...fields, completed_today: false, completion_count: 0, active: true } };
}

// Today's saved result of a habit (the last one, as on the website).
export function todayLog(habit, logs = [], today) {
  return logs.filter((log) => log.habit_id === habit.id && log.log_date === today && Number(log.actual_amount) > 0).at(-1) || null;
}

// One row of the list: the result circle, the name, one line of detail, the
// week's dots, and whether yesterday can still be recorded.
export function habitRow(habit, { logs = [], today, dates, language = "ar" }) {
  const log = todayLog(habit, logs, today);
  const paused = habit.active === false;
  const due = habitBelongsToDate(habit, today);
  const unit = habitUnitLabel(habit.unit, language);
  const done = habitLogCountsAsDone(log, habit);
  const meta = paused
    ? t(language, "habitPaused")
    : log
      ? t(language, "habitLoggedAmount", { amount: amountWithUnit(log.actual_amount, log.actual_unit || habit.unit, language), result: t(language, `habitResult_${habitOutcome(log, habit)}`) })
      : [amountWithUnit(habit.amount, habit.unit, language), t(language, `habitAnchor_${habit.preferred_anchor || "flexible"}`), ...(due ? [] : [t(language, "notScheduledToday")])].join(" · ");
  return {
    id: habit.id,
    title: localizeTitle(habit.title, language),
    meta,
    log,
    done,
    partial: Boolean(log) && !done,
    paused,
    due,
    canCheck: !paused && (due || canUpdateHabitResult(log)),
    week: habitWeekResult(habit, logs, dates),
    dots: habitWeekDots(habit, logs, dates),
    lateDate: paused ? null : missedYesterday(habit, logs, today),
  };
}
