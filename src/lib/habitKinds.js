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
export const INSTEAD_IDEAS = Object.freeze(["wudu", "walk", "water", "call", "quran", "breathe", "write", "leave", "rest", "start", "read"]);
const BY_CATEGORY = {
  worship: ["wudu", "quran", "breathe"],
  health: ["water", "walk", "breathe"],
  knowledge: ["write", "walk", "leave"],
  family: ["call", "walk", "write"],
  personal: ["leave", "walk", "wudu"],
};
const BY_TIME = { after_fajr: "quran", morning: "walk", after_dhuhr: "water", after_asr: "walk", after_maghrib: "call", after_isha: "wudu" };
// Post-beta batch 4: what the habit gives (Duhigg's reward, Clear's
// craving) decides the alternative: keep the cue and the reward, change the
// routine. Then what worked for this person: an idea after which the urge
// passed climbs, one after which they slipped falls.
const BY_REWARD = {
  boredom: ["walk", "read", "write"],
  stress: ["wudu", "breathe", "walk"],
  company: ["call", "leave", "walk"],
  rest: ["rest", "water", "breathe"],
  escape: ["start", "write", "leave"],
  curiosity: ["read", "quran", "write"],
};
const BY_FEELING = { bored: "boredom", stressed: "stress", tired: "rest", lonely: "company" };
export function insteadIdeas(habit, logs = [], cue = null, count = 3) {
  const { when = null, feel = null } = typeof cue === "string" || cue === null ? { when: cue } : cue;
  const mine = logs.filter((log) => log.habit_id === habit.id && (isSlip(log) || isUrgeDay(log)));
  const lastChosen = mine
    .filter(isSlip)
    .sort((a, b) => String(b.log_date).localeCompare(String(a.log_date)))
    .map((log) => readSlipNote(log.note).instead)
    .find(Boolean);
  const plan = readBreakPlan(habit);
  const reward = BY_FEELING[feel] || plan.reward;
  const order = [...new Set([
    plan.instead, lastChosen, ...(BY_REWARD[reward] || []), BY_TIME[when || usualUrgeTime(habit, logs)],
    ...(plan.reward ? [] : BY_CATEGORY[habit.category] || BY_CATEGORY.personal), ...INSTEAD_IDEAS,
  ].filter(Boolean))];
  const score = ideaScores(habit, logs);
  // Stable: ties keep the order above.
  return order.map((idea, index) => ({ idea, index, score: score[idea] || 0 }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, count)
    .map(({ idea }) => idea);
}

// +2 each time the urge passed after an idea, -2 each time a slip followed it.
export function ideaScores(habit, logs = []) {
  const score = {};
  for (const log of logs) {
    if (log.habit_id !== habit.id) continue;
    const { won, lost } = readDayNote(log.note);
    for (const idea of won) score[idea] = (score[idea] || 0) + 2;
    for (const idea of lost) score[idea] = (score[idea] || 0) - 2;
  }
  return score;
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

// «مرتين» in words, as daysLabel: مرة واحدة، مرتين، 3 مرات، 11 مرة.
export function timesLabel(count, language = "ar") {
  const n = Math.max(0, Math.round(Number(count) || 0));
  if (language === "en") return n === 1 ? "once" : n === 2 ? "twice" : `${n} times`;
  if (n === 1) return "مرة واحدة";
  if (n === 2) return "مرتين";
  if (n >= 3 && n <= 10) return `${n} مرات`;
  return `${n} مرة`;
}

// A break habit's record: nothing to book (no duration in the day), the
// fields the Habit table requires filled with neutral values.
export function breakHabitFields({ title, category = "personal", reward = null, when = null, instead = null, friction = null, why = "" }, { editing = false, requireReward = false } = {}) {
  const name = String(title || "").trim();
  if (!name) return { error: "habitFormError" };
  if (requireReward && !BREAK_REWARDS.includes(reward)) return { error: "breakRewardError" };
  const plan = breakPlanText({ reward, when, instead, friction });
  const fields = { title: name, category, habit_type: "break", break_plan: plan, break_why: String(why || "").trim().slice(0, 200), amount: 1, unit: "days", minimum_amount: 1, minimum_unit: "days", duration_minutes: 5, minimum_duration_minutes: 5, energy_required: "low", preferred_anchor: "flexible", repeat_days: [0, 1, 2, 3, 4, 5, 6], frequency_per_week: 7 };
  return { fields: editing ? fields : { ...fields, completed_today: false, completion_count: 0, active: true } };
}

// ---- Post-beta batch 4: the habit loop for a habit to break ----
// After «العادات الذرية» (make it invisible, unattractive, difficult,
// unsatisfying; never miss twice; identity) and «قوة العادات» (cue: time,
// place, feeling; reward; keep cue and reward, change the routine). Still
// offline: fixed lists and counting, no AI.
export const BREAK_REWARDS = Object.freeze(["boredom", "stress", "company", "rest", "escape", "curiosity"]);
export const URGE_PLACES = Object.freeze(["bed", "home", "work", "outside"]);
export const URGE_FEELINGS = Object.freeze(["bored", "stressed", "tired", "lonely"]);
export const FRICTION_STEPS = Object.freeze(["phone_away", "log_out", "keep_away", "screens_off", "tell_someone"]);
// A day with urges resisted and no slip.
export const URGE_UNIT = "urge";
export const isUrgeDay = (log) => log?.actual_unit === URGE_UNIT;

// The plan in the Habit's `break_plan` column: "reward:x|when:y|instead:z|friction:w".
const PLAN_KEYS = { reward: BREAK_REWARDS, when: URGE_TIMES, instead: INSTEAD_IDEAS, friction: FRICTION_STEPS };
export function breakPlanText(plan = {}) {
  return Object.entries(PLAN_KEYS).map(([key, allowed]) => (allowed.includes(plan[key]) ? `${key}:${plan[key]}` : null)).filter(Boolean).join("|");
}
const pairs = (text) => Object.fromEntries(String(text || "").split("|").map((part) => part.split(":")).filter((pair) => pair.length === 2));
export function readBreakPlan(habit) {
  const parts = pairs(habit?.break_plan);
  return Object.fromEntries(Object.entries(PLAN_KEYS).map(([key, allowed]) => [key, allowed.includes(parts[key]) ? parts[key] : null]));
}

// One HabitLog a day (saveHabitLog keeps one per habit and date): whether
// the person slipped, the day's cue, the idea picked for next time, and the
// ideas that worked (won) or did not (lost), e.g.
// "when:after_isha|where:bed|feel:tired|instead:wudu|won:wudu.walk|lost:breathe".
const LIST_MAX = 20;
export function readDayNote(note = "") {
  const parts = pairs(note);
  const list = (value) => String(value || "").split(".").filter((idea) => INSTEAD_IDEAS.includes(idea)).slice(0, LIST_MAX);
  return {
    when: URGE_TIMES.includes(parts.when) ? parts.when : null,
    where: URGE_PLACES.includes(parts.where) ? parts.where : null,
    feel: URGE_FEELINGS.includes(parts.feel) ? parts.feel : null,
    instead: INSTEAD_IDEAS.includes(parts.instead) ? parts.instead : null,
    won: list(parts.won),
    lost: list(parts.lost),
  };
}
export function dayNote(day = {}) {
  const one = (key, allowed) => (allowed.includes(day[key]) ? `${key}:${day[key]}` : null);
  const many = (key) => {
    const ideas = (day[key] || []).filter((idea) => INSTEAD_IDEAS.includes(idea)).slice(-LIST_MAX);
    return ideas.length ? `${key}:${ideas.join(".")}` : null;
  };
  return [one("when", URGE_TIMES), one("where", URGE_PLACES), one("feel", URGE_FEELINGS), one("instead", INSTEAD_IDEAS), many("won"), many("lost")].filter(Boolean).join("|");
}

// Today's record after one change. `existing` is today's log (or null).
// change: { slip: true } a slip; { unslip: true } undo it; { won: idea } an
// urge that passed; { lost: idea } a slip after trying an idea; and the
// cue/pick { when, where, feel, instead } from the slip sheet.
// Returns the payload to save, or null when nothing is left (delete).
export function breakDayLog(habit, date, existing = null, change = {}) {
  const day = readDayNote(existing?.note);
  let slipped = isSlip(existing);
  if (change.slip || change.lost) slipped = true;
  if (change.unslip) slipped = false;
  if (change.won) day.won = [...day.won, change.won];
  if (change.lost) day.lost = [...day.lost, change.lost];
  for (const key of ["when", "where", "feel", "instead"]) if (key in change) day[key] = change[key] || null;
  if (!slipped && !day.won.length) return null;
  return {
    ...(existing?.id ? { id: existing.id } : {}),
    habit_id: habit.id,
    log_date: date,
    actual_amount: day.won.length,
    actual_unit: slipped ? SLIP_UNIT : URGE_UNIT,
    actual_duration_minutes: 0,
    completed_target: !slipped,
    used_minimum: false,
    note: dayNote(day),
  };
}

// The cue that keeps coming (twice or more): time, place and feeling.
export function usualCue(habit, logs = []) {
  const counts = { when: new Map(), where: new Map(), feel: new Map() };
  for (const log of logs) {
    if (log.habit_id !== habit.id || !(isSlip(log) || isUrgeDay(log))) continue;
    const day = readDayNote(log.note);
    for (const key of Object.keys(counts)) if (day[key]) counts[key].set(day[key], (counts[key].get(day[key]) || 0) + 1);
  }
  const top = (map) => {
    const [first] = [...map].sort((a, b) => b[1] - a[1]);
    return first && first[1] >= 2 ? first[0] : null;
  };
  return { when: top(counts.when), where: top(counts.where), feel: top(counts.feel) };
}

// The card's numbers: urges resisted, the free days of the last 30 (or since
// the start), and «لا تتعثّر مرتين»: "today" (slipped today), "yesterday"
// (slipped yesterday, not today), "twice" (both), or null.
export function breakStats(habit, logs = [], today = getLocalDate()) {
  const mine = logs.filter((log) => log.habit_id === habit.id && log.log_date <= today);
  const slipDays = new Set(mine.filter(isSlip).map((log) => log.log_date));
  const began = String(habit.created_date || today).slice(0, 10);
  const window = Math.max(1, Math.min(30, between(began > today ? today : began, today) + 1));
  const from = shift(today, -(window - 1));
  const slipsInWindow = [...slipDays].filter((date) => date >= from).length;
  const resisted = mine.reduce((sum, log) => sum + readDayNote(log.note).won.length, 0);
  const todaySlip = slipDays.has(today);
  const yesterdaySlip = slipDays.has(shift(today, -1));
  const missTwice = todaySlip && yesterdaySlip ? "twice" : todaySlip ? "today" : yesterdaySlip ? "yesterday" : null;
  return { resisted, freeDays: window - slipsInWindow, window, missTwice };
}
