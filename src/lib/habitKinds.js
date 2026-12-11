// Post-beta batch 3 (2026-12-11): two kinds of habit, after Atomic Habits.
// BUILD (the habits Bakoor always had): the cue is a prayer
// (preferred_anchor), the result a HabitLog, and the streak counts the due
// days done in a row. BREAK (new): nothing is booked in the day; the person
// counts the days free, and a slip is one tap that logs the day, asks when
// the urge came (a prayer period, one tap) and has «زيد» suggest something
// to do instead next time. Zayd here is offline: fixed, reviewed ideas, no
// AI call (the AI coach stays off, docs/next-update-zaid.md). No browser APIs.
import { getLocalDate, habitBelongsToDate } from "./dayPath.js";
import { habitLogCountsAsDone } from "./habitOutcome.js";

export const HABIT_TYPES = Object.freeze(["build", "break"]);
export const habitType = (habit) => (habit?.habit_type === "break" ? "break" : "build");
export const isBreakHabit = (habit) => habitType(habit) === "break";
// What the day, the week and the shared routines use: build habits only.
export const buildHabits = (habits = []) => habits.filter((habit) => !isBreakHabit(habit));

const DAY = 86400000;
const toDate = (iso) => {
  const [year, month, day] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
};
const shift = (iso, days) => new Date(toDate(iso).getTime() + days * DAY).toISOString().slice(0, 10);
const between = (from, to) => Math.round((toDate(to) - toDate(from)) / DAY);

// The dates `count` days back, ending today (oldest first): the history the
// habits screen reads for streaks and days free.
export function historyDates(today, count = 60) {
  return Array.from({ length: count }, (_, index) => shift(today, index - count + 1));
}

// BUILD: due days done in a row, back from today. Today not done yet does not
// break it (the day is not over); days the habit is not due are skipped.
export function buildStreak(habit, logs = [], today = getLocalDate(), limit = 60) {
  const mine = logs.filter((log) => log.habit_id === habit.id);
  const doneOn = (date) => mine.some((log) => log.log_date === date && habitLogCountsAsDone(log, habit));
  let streak = 0;
  for (let back = 0; back < limit; back += 1) {
    const date = shift(today, -back);
    if (!habitBelongsToDate(habit, date)) continue;
    if (doneOn(date)) streak += 1;
    else if (back > 0) break;
  }
  return streak;
}

// BREAK: a slip is one HabitLog of the day, unit "slip"; its note keeps when
// the urge came and the idea chosen ("when:after_isha|instead:walk").
export const SLIP_UNIT = "slip";
export const isSlip = (log) => log?.actual_unit === SLIP_UNIT;
export const URGE_TIMES = Object.freeze(["after_fajr", "morning", "after_dhuhr", "after_asr", "after_maghrib", "after_isha"]);
export function slipNote({ when = null, instead = null } = {}) {
  return [when && URGE_TIMES.includes(when) ? `when:${when}` : null, instead && INSTEAD_IDEAS.includes(instead) ? `instead:${instead}` : null].filter(Boolean).join("|");
}
export function readSlipNote(note = "") {
  const parts = Object.fromEntries(String(note || "").split("|").map((part) => part.split(":")).filter((pair) => pair.length === 2));
  return { when: URGE_TIMES.includes(parts.when) ? parts.when : null, instead: INSTEAD_IDEAS.includes(parts.instead) ? parts.instead : null };
}
export function slipPayload(habit, date, details = {}) {
  return { habit_id: habit.id, log_date: date, actual_amount: 1, actual_unit: SLIP_UNIT, actual_duration_minutes: 0, completed_target: false, used_minimum: false, note: slipNote(details) };
}

// Days free: from the last slip (or the day the habit began) to today.
// A slip today: 0. `best`: the longest run in the history read.
export function daysFree(habit, logs = [], today = getLocalDate()) {
  const slips = logs.filter((log) => log.habit_id === habit.id && isSlip(log) && log.log_date <= today).map((log) => log.log_date).sort();
  const began = String(habit.created_date || today).slice(0, 10);
  const start = began > today ? today : began;
  const last = slips.at(-1) || null;
  const current = Math.max(0, between(last && last > start ? last : start, today));
  let best = current;
  let previous = start;
  for (const slip of slips) {
    if (slip < start) continue;
    best = Math.max(best, between(previous, slip));
    previous = slip;
  }
  return { current, best, slippedToday: last === today, slips: slips.length };
}

// The urge's usual time, once it came at the same time twice: a cue to plan for.
export function usualUrgeTime(habit, logs = []) {
  const counts = new Map();
  for (const log of logs) {
    if (log.habit_id !== habit.id || !isSlip(log)) continue;
    const { when } = readSlipNote(log.note);
    if (when) counts.set(when, (counts.get(when) || 0) + 1);
  }
  const [top] = [...counts].sort((a, b) => b[1] - a[1]);
  return top && top[1] >= 2 ? top[0] : null;
}

// «زيد» after a slip: three things to do instead when the urge comes, the
// one that helped last time first, then by the habit's kind and the time of
// the urge. Ideas are actions, short and halal-neutral; no medical advice.
export const INSTEAD_IDEAS = Object.freeze(["wudu", "walk", "water", "call", "quran", "breathe", "write", "leave"]);
const BY_CATEGORY = {
  worship: ["wudu", "quran", "breathe"],
  health: ["water", "walk", "breathe"],
  knowledge: ["write", "walk", "leave"],
  family: ["call", "walk", "write"],
  personal: ["leave", "walk", "wudu"],
};
const BY_TIME = { after_fajr: "quran", morning: "walk", after_dhuhr: "water", after_asr: "walk", after_maghrib: "call", after_isha: "wudu" };
export function insteadIdeas(habit, logs = [], when = null) {
  const lastChosen = logs
    .filter((log) => log.habit_id === habit.id && isSlip(log))
    .sort((a, b) => String(b.log_date).localeCompare(String(a.log_date)))
    .map((log) => readSlipNote(log.note).instead)
    .find(Boolean);
  const order = [lastChosen, BY_TIME[when || usualUrgeTime(habit, logs)], ...(BY_CATEGORY[habit.category] || BY_CATEGORY.personal), ...INSTEAD_IDEAS];
  return [...new Set(order.filter(Boolean))].slice(0, 3);
}

// «3 أيام» in words: Arabic has four forms (يوم، يومان، أيام، يوماً).
export function daysLabel(count, language = "ar") {
  const n = Math.max(0, Math.round(Number(count) || 0));
  if (language === "en") return n === 1 ? "1 day" : `${n} days`;
  if (n === 1) return "يوم واحد";
  if (n === 2) return "يومان";
  if (n >= 3 && n <= 10) return `${n} أيام`;
  return `${n} يوماً`;
}

// A break habit's record: nothing to book (no duration in the day), the
// fields the Habit table requires filled with neutral values.
export function breakHabitFields({ title, category = "personal" }, { editing = false } = {}) {
  const name = String(title || "").trim();
  if (!name) return { error: "habitFormError" };
  const fields = { title: name, category, habit_type: "break", amount: 1, unit: "days", minimum_amount: 1, minimum_unit: "days", duration_minutes: 5, minimum_duration_minutes: 5, energy_required: "low", preferred_anchor: "flexible", repeat_days: [0, 1, 2, 3, 4, 5, 6], frequency_per_week: 7 };
  return { fields: editing ? fields : { ...fields, completed_today: false, completion_count: 0, active: true } };
}
