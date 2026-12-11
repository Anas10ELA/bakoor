// Post-beta batch 5 (2026-12-11): habits to build, after «العادات الذرية»
// and «قوة العادات». What batches 1–3 had stays: the prayer as the cue, the
// minimum (the two-minute rule), the week's dots, «أحسنت», the streak. Added:
// - identity: «من تريد أن تكون؟», each day done a vote for it;
// - setup: one thing made ready before the cue (make it obvious), told with
//   the prayer's reminder; and what the habit is paired with (attractive);
// - «لا تفوّت مرتين»: after a missed due day, the minimum is enough today;
// - the Goldilocks rule: Zayd offers a little more after two weeks done in
//   full, a little less after three misses in a week. One tap; offline.
// No browser APIs: shared with the phone app.
import { getLocalDate, habitBelongsToDate } from "./dayPath.js";
import { habitLogCountsAsDone, habitOutcome } from "./habitOutcome.js";
import { localCreatedDate } from "./habitStats.js";

export const IDENTITY_MAX = 150;
export const SETUP_TEXT_MAX = 100;
export const SNOOZE_DAYS = 14;
// The column's size; JSON escaping can make text longer than it looks.
export const SETUP_MAX = 300;

const DAY = 86400000;
const toDate = (iso) => {
  const [year, month, day] = String(iso).slice(0, 10).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
};
const shift = (iso, days) => new Date(toDate(iso).getTime() + days * DAY).toISOString().slice(0, 10);
const clean = (text, max) => String(text || "").replace(/\s+/g, " ").trim().slice(0, max);
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value || ""));

// The Habit's \`habit_setup\` column: {"prep":"…","pair":"…","snooze":"YYYY-MM-DD"}.
export function readSetup(habit) {
  let parsed = {};
  try { parsed = JSON.parse(habit?.habit_setup || "{}") || {}; } catch { parsed = {}; }
  return {
    prep: clean(parsed.prep, SETUP_TEXT_MAX),
    pair: clean(parsed.pair, SETUP_TEXT_MAX),
    snooze: isDate(parsed.snooze) ? parsed.snooze : null,
  };
}
export function setupText({ prep = "", pair = "", snooze = null } = {}) {
  for (let max = SETUP_TEXT_MAX; max >= 0; max -= 10) {
    const value = Object.fromEntries(Object.entries({ prep: clean(prep, max).trim(), pair: clean(pair, max).trim(), snooze: isDate(snooze) ? snooze : "" }).filter(([, text]) => text));
    const text = Object.keys(value).length ? JSON.stringify(value) : "";
    if (text.length <= SETUP_MAX) return text;
  }
  return "";
}

// The two columns the build form adds; Zayd's snooze is kept.
export function buildExtras({ identity = "", prep = "", pair = "" } = {}, habit = null) {
  return {
    habit_identity: clean(identity, IDENTITY_MAX),
    habit_setup: setupText({ prep, pair, snooze: readSetup(habit).snooze }),
  };
}

// Ready-made setup steps by category (tap to fill, then edit).
export const PREP_IDEAS = Object.freeze({
  worship: ["prep_mushaf", "prep_mat"],
  health: ["prep_shoes", "prep_bottle"],
  knowledge: ["prep_book", "prep_desk"],
  family: ["prep_phone", "prep_table"],
  personal: ["prep_notebook", "prep_alarm"],
});
export const prepIdeas = (category) => PREP_IDEAS[category] || PREP_IDEAS.personal;

// «صوتاً» in words: صوت واحد، صوتان، 3 أصوات، 11 صوتاً.
export function votesLabel(count, language = "ar") {
  const n = Math.max(0, Math.round(Number(count) || 0));
  if (language === "en") return n === 1 ? "1 vote" : `${n} votes`;
  if (n === 1) return "صوت واحد";
  if (n === 2) return "صوتان";
  if (n >= 3 && n <= 10) return `${n} أصوات`;
  return `${n} صوتاً`;
}
// Each day done (minimum or full) is a vote for the person they want to be.
export function identityVotes(habit, logs = []) {
  const days = new Set(logs.filter((log) => log.habit_id === habit.id && habitLogCountsAsDone(log, habit)).map((log) => log.log_date));
  return days.size;
}

const doneOn = (habit, logs, date) => logs.some((log) => log.habit_id === habit.id && log.log_date === date && habitLogCountsAsDone(log, habit));
// The due days before today, newest first, since the habit began.
function dueBefore(habit, today, back) {
  const began = localCreatedDate(habit.created_date) || "0000-00-00";
  const dates = [];
  for (let step = 1; step <= back; step += 1) {
    const date = shift(today, -step);
    if (date < began) break;
    if (habitBelongsToDate(habit, date)) dates.push(date);
  }
  return dates;
}

// «لا تفوّت مرتين»: due today, not done yet, and the last due day was missed.
// "yesterday" / "last" (an earlier due day) / "twice" (the last two), or null.
export function comeback(habit, logs = [], today = getLocalDate()) {
  if (habit?.active === false || !habitBelongsToDate(habit, today) || doneOn(habit, logs, today)) return null;
  const [last, before] = dueBefore(habit, today, 14);
  if (!last || doneOn(habit, logs, last)) return null;
  if (before && !doneOn(habit, logs, before)) return "twice";
  return last === shift(today, -1) ? "yesterday" : "last";
}

// The Goldilocks rule. «raise»: at least 6 due days in the last 14, every one
// done in full → about 10% more. «ease»: 3 or more due days missed in the
// last 7 → about 30% less, never under the minimum. Not while paused, nor
// within 14 days of the last change or «ليس الآن».
export function difficultyAdvice(habit, logs = [], today = getLocalDate()) {
  if (!habit || habit.active === false || habit.habit_type === "break") return null;
  const snooze = readSetup(habit).snooze;
  if (snooze && snooze > today) return null;
  const amount = Number(habit.amount || 0);
  const minimum = Math.min(amount, Number(habit.minimum_amount || 1));
  const cap = habit.unit === "minutes" ? 240 : 1000;
  const fullOn = (date) => logs.some((log) => log.habit_id === habit.id && log.log_date === date && habitOutcome(log, habit) === "full");
  const week = dueBefore(habit, today, 7);
  const missed = week.filter((date) => !doneOn(habit, logs, date)).length;
  // A habit under a week old is still finding its place: no «ease» yet.
  const settled = (localCreatedDate(habit.created_date) || "0000-00-00") <= shift(today, -7);
  if (settled && week.length >= 3 && missed >= 3) {
    const next = Math.max(minimum, Math.round(amount * 0.7));
    return next < amount ? { kind: "ease", amount: next, missed } : null;
  }
  const fortnight = dueBefore(habit, today, 14);
  if (fortnight.length >= 6 && fortnight.every(fullOn)) {
    const next = Math.min(cap, amount + Math.max(1, Math.round(amount * 0.1)));
    return next > amount ? { kind: "raise", amount: next, days: fortnight.length } : null;
  }
  return null;
}

// What «نعم، عدّلها» writes: the new target (a habit in minutes keeps its
// booked time equal to it), and Zayd waits 14 days before asking again.
export function adviceChanges(habit, advice, today = getLocalDate()) {
  const amount = advice.amount;
  const minutes = habit.unit === "minutes" ? Math.min(240, Math.max(5, amount)) : null;
  return {
    amount,
    minimum_amount: Math.min(amount, Number(habit.minimum_amount || 1)),
    ...(minutes ? { duration_minutes: minutes, minimum_duration_minutes: Math.min(minutes, Number(habit.minimum_duration_minutes || 5)) } : {}),
    habit_setup: setupText({ ...readSetup(habit), snooze: shift(today, SNOOZE_DAYS) }),
  };
}
// «ليس الآن»: only the wait.
export const snoozeChanges = (habit, today = getLocalDate()) => ({ habit_setup: setupText({ ...readSetup(habit), snooze: shift(today, SNOOZE_DAYS) }) });

// The setup steps to tell with each prayer's reminder: active build habits
// with a step and a prayer as their cue (at most two a prayer).
const ANCHOR_PRAYER = { after_fajr: "Fajr", after_dhuhr: "Dhuhr", after_asr: "Asr", after_maghrib: "Maghrib", after_isha: "Isha" };
export function prepsByPrayer(habits = []) {
  const out = {};
  for (const habit of habits) {
    if (habit.active === false || habit.habit_type === "break") continue;
    const prayer = ANCHOR_PRAYER[habit.preferred_anchor];
    const { prep } = readSetup(habit);
    if (!prayer || !prep) continue;
    out[prayer] = [...(out[prayer] || []), prep].slice(0, 2);
  }
  return out;
}
