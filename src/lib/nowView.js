import { DAY_MINUTES, MAX_DAY_MINUTE, clockToMinutes, dayEndMinutes, prayerMinutes } from "./dayClock.js";
import { mergeIntervals } from "./dayGaps.js";

const PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

// Prayer windows on the plan date's axis. Minutes past midnight (an Isha at
// 00:40, or 01:30 in a day that ends at 02:00) are 1440 and more.
export function getPrayerWindow(timings, minute, schedule = []) {
  const fromTimings = prayerMinutes(timings || {});
  // A prayer the provider could not calculate (null, as Isha on a high-
  // latitude summer day) is left out; the window runs between the prayers
  // that have one. A time that is present but invalid or out of order still
  // makes the whole window unusable.
  const prayers = PRAYERS.map((key) => {
    const saved = schedule.find((block) => block.id === `prayer-${key}`);
    return { key, minute: saved?.start ?? fromTimings[key], missing: !saved && (timings?.[key] === null || timings?.[key] === undefined) };
  }).filter((prayer) => !prayer.missing);
  if (!prayers.length || prayers.some((prayer, index) => prayer.minute === null || !Number.isFinite(prayer.minute)
    || prayer.minute < 0 || prayer.minute >= MAX_DAY_MINUTE || (index && prayer.minute <= prayers[index - 1].minute))) return null;
  const next = prayers.find((prayer) => prayer.minute > minute) || null;
  const previous = prayers.filter((prayer) => prayer.minute <= minute).at(-1) || null;
  const start = previous?.minute ?? 0;
  const end = next?.minute ?? Math.max(DAY_MINUTES, start + 60, Math.ceil(minute) + 1);
  return { previous, next, start, end, progress: Math.max(0, Math.min(1, (minute - start) / (end - start))) };
}

// AUDIT.md A-20: «كم عندي حتى المغرب؟» — the minutes from now to the next
// prayer that nothing in the approved day takes (overlapping blocks count once).
export function freeUntilNextPrayer(schedule = [], minute, window) {
  if (!window?.next || !Number.isFinite(minute)) return null;
  const from = Math.max(minute, window.start);
  const to = window.next.minute;
  if (!(to > from)) return null;
  let busy = 0;
  for (const [start, end] of mergeIntervals(schedule)) busy += Math.max(0, Math.min(end, to) - Math.max(start, from));
  return { prayer: window.next.key, minutes: Math.max(0, Math.round(to - from - busy)) };
}

// Launch L2, «احصد يومك» (after Isha): today's planned tasks — done, and the
// ones still open that can move to tomorrow. A task split into sessions is
// done when all its sessions are. Habits are not tasks here.
export function dayHarvest(schedule = [], completedIds = new Set(), tasks = [], planDate = null) {
  const sessions = new Map();
  for (const block of schedule) {
    if (block?.kind !== "task" || !block.sourceId || block.sourceHabitId) continue;
    sessions.set(block.sourceId, (sessions.get(block.sourceId) ?? true) && completedIds.has(block.id));
  }
  // A task already moved to another day leaves today's harvest.
  const ids = [...sessions.keys()].filter((id) => { const task = tasks.find((item) => item.id === id); return !(planDate && task?.scheduled_date && task.scheduled_date !== planDate); });
  const done = ids.filter((id) => sessions.get(id)).length;
  const open = ids.filter((id) => !sessions.get(id))
    .map((id) => tasks.find((task) => task.id === id))
    .filter((task) => task && !task.is_habit && !["completed", "cancelled"].includes(task.status) && (!planDate || !task.scheduled_date || task.scheduled_date === planDate));
  return { total: ids.length, done, open };
}

// After Isha (or at the end of the planned day): the time to harvest it.
export const harvestTime = (state) => Boolean(state && (["closing", "rest"].includes(state.mode) || state.window?.previous?.key === "Isha"));

export function getNowState({ schedule = [], completedIds = new Set(), minute, dayStart, dayEnd, timings, approved = false }) {
  const sorted = [...schedule].sort((a, b) => a.start - b.start);
  const window = getPrayerWindow(timings, minute, approved ? sorted : []);
  if (!approved) return { window, mode: "unplanned", current: null, next: null, pendingCount: 0 };
  const pending = sorted.filter((block) => !completedIds.has(block.id));
  // A completed prayer reservation remains protected until its scheduled end.
  const active = sorted.filter((block) => block.start <= minute && minute < block.end);
  const current = active.find((block) => block.kind === "prayer") || active[0] || null;
  const next = pending.find((block) => block.start > minute) || null;
  const pendingCount = pending.filter((block) => block.kind === "task" && block.end <= minute).length;
  const startMinute = clockToMinutes(dayStart) ?? 0;
  const endMinute = clockToMinutes(dayEnd) === null ? DAY_MINUTES : dayEndMinutes(startMinute, dayEnd);
  const beforeDay = minute < startMinute;
  const afterDay = minute >= endMinute;
  const closing = minute >= endMinute - 45;
  const mode = current ? "current" : beforeDay || afterDay ? "rest" : closing ? "closing" : "space";
  return { window, mode, current, next, pendingCount };
}
