// The home-screen widget (letter X, phone app): the next prayer with a
// countdown, what the day holds now, and today's five prayer dots. Like the
// live block (liveBlock.js), the phone gets the whole list of states ahead
// and swaps them at their boundaries by itself, so the widget stays right
// for a week of prayer times without Bakoor being opened. Free time is a
// state of its own («فسحة في يومك»), never a blank. No browser APIs.
import { prayerMinutes } from "./dayClock.js";
import { addDays } from "./blueprint.js";
import { t } from "./i18n.js";
import { liveSegments } from "./liveBlock.js";
import { applyOffsets, jumuahDay, normalizeRules } from "./prayerRules.js";
import { dateAtMinute } from "./reminders.js";
import { clockIn } from "./timeWheel.js";
import { PRAYER_KEYS, donePrayers } from "./weekStrip.js";

const PRAYER_NAMES = { Fajr: "prayerFajr", Dhuhr: "prayerDhuhr", Asr: "prayerAsr", Maghrib: "prayerMaghrib", Isha: "prayerIsha" };

// The adhans of the days given ({ date, timings, timezone }, the provider's
// times as the reminders read them), with the mosque's minutes and Friday.
export function widgetPrayers({ days = [], rules = null, language = "ar" }) {
  const prayerRules = normalizeRules(rules);
  const prayers = [];
  for (const day of days) {
    if (!day?.date || !day?.timings) continue;
    const minutes = prayerMinutes(applyOffsets(day.timings, prayerRules.offsets));
    const friday = jumuahDay(day.date, prayerRules);
    for (const key of PRAYER_KEYS) {
      if (!Number.isFinite(minutes[key])) continue;
      prayers.push({
        key,
        date: day.date,
        at: dateAtMinute(day.date, minutes[key], day.timezone || null).getTime(),
        name: t(language, friday && key === "Dhuhr" ? "prayerJumuahName" : PRAYER_NAMES[key]),
        time: clockIn(minutes[key], language),
      });
    }
  }
  return prayers.sort((a, b) => a.at - b.at);
}

// Everything the widget shows from `now` to the last adhan known:
// { language, countdown, fallback, states }. Each state: { start, end,
// prayer: { name, time, at } | null, title, text, dots (five booleans),
// dotsLabel, row, tasks }. Today's path only when it is approved (as the
// live block); after today's midnight the line asks to open Bakoor and the
// dots are empty. Post-beta batch 2: `row` is the five prayers of the next
// prayer's day, each "done", "next", "past" or "later" (the widget's strip),
// and `tasks` the day's tasks left ("" when there is no approved path).
export function widgetStates({ days = [], rules = null, schedule = null, completedIds = new Set(), planDate, zone = null, approved = false, now = Date.now(), language = "ar" }) {
  const nowMs = now instanceof Date ? now.getTime() : now;
  const prayers = widgetPrayers({ days, rules, language });
  const segments = approved && Array.isArray(schedule) ? liveSegments({ schedule, completedIds, planDate, zone, now: nowMs, language }) : [];
  const midnight = dateAtMinute(addDays(planDate, 1), 0, zone).getTime();
  const done = new Set(donePrayers(completedIds));
  const planned = approved && Array.isArray(schedule) ? schedule.filter((block) => ["task", "fixed"].includes(block?.kind)) : [];
  const left = planned.filter((block) => !completedIds.has(block.id)).length;
  const tasksText = planned.length ? (left ? t(language, "widgetTasksLeft", { count: left }) : t(language, "widgetTasksDone")) : "";
  const last = prayers.length ? prayers[prayers.length - 1].at : nowMs;
  const points = [...new Set([nowMs, midnight, ...prayers.map((prayer) => prayer.at), ...segments.flatMap((segment) => [segment.start, segment.end])])]
    .filter((point) => point >= nowMs && point < last)
    .sort((a, b) => a - b);

  const states = points.map((start, index) => {
    const end = points[index + 1] ?? last;
    const next = prayers.find((prayer) => prayer.at > start) || null;
    const today = start < midnight;
    const segment = today ? segments.find((item) => item.start <= start && start < item.end) : null;
    const [title, text] = segment
      ? [segment.title, segment.text]
      : today && approved
        ? [t(language, "widgetDayDoneTitle"), t(language, "widgetDayDoneText")]
        : [t(language, "widgetPlanTitle"), t(language, "widgetPlanText")];
    const dots = PRAYER_KEYS.map((key) => today && done.has(key));
    const sameDay = next ? prayers.filter((prayer) => prayer.date === next.date) : [];
    const row = sameDay.map((prayer) => ({
      name: prayer.name,
      state: next.date === planDate && done.has(prayer.key) ? "done" : prayer.at === next.at ? "next" : prayer.at <= start ? "past" : "later",
    }));
    return {
      start,
      end,
      prayer: next ? { name: next.name, time: next.time, at: next.at } : null,
      title,
      text,
      dots,
      dotsLabel: t(language, "widgetDotsLabel", { done: dots.filter(Boolean).length }),
      row,
      tasks: today ? tasksText : "",
    };
  });

  return {
    language,
    countdown: t(language, "widgetCountdown"),
    nextLabel: t(language, "widgetNextPrayer"),
    fallback: { title: t(language, "widgetOpenTitle"), text: t(language, "widgetOpenText") },
    states,
  };
}

// The state shown at `now` (what the phone does), or null: then the fallback.
export function widgetStateAt(data, now = Date.now()) {
  const nowMs = now instanceof Date ? now.getTime() : now;
  return data?.states?.find((state) => state.start <= nowMs && nowMs < state.end) || null;
}
