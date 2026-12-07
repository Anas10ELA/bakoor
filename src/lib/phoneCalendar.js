// «مواعيد تقويم الهاتف» (letter Y, phone app): the busy times of the day in
// the phone's own calendar become fixed blocks before the day is planned, so
// Bakoor never puts a task over a meeting. Only times are read (no titles,
// places or guests), every block carries the same generic title, and the
// planner still splits them around prayers (prayers never move). A setting
// of this phone, off until turned on. No browser APIs.
import { DAY_MINUTES, minuteToClock } from "./dayClock.js";
import { t } from "./i18n.js";
import { dateAtMinute } from "./reminders.js";

export const PHONE_CALENDAR_KEY = "bakoor-phone-calendar";
export const CALENDAR_MAX_BLOCKS = 12;
const MINUTE = 60 * 1000;
const SHORTEST = 5;
// A block ending at midnight would read "00:00" (the start of the day): the
// last minute before it is used instead.
const LAST_MINUTE = DAY_MINUTES - 1;

export function readPhoneCalendar(storage) {
  try { return storage?.getItem(PHONE_CALENDAR_KEY) === "on"; } catch { return false; }
}
export function writePhoneCalendar(storage, on) {
  try { storage?.setItem(PHONE_CALENDAR_KEY, on ? "on" : "off"); } catch { /* this visit only */ }
}

// The plan date's span in ms, on the plan zone's clock when one is given.
export function calendarDayRange(date, zone = null) {
  return { from: dateAtMinute(date, 0, zone).getTime(), to: dateAtMinute(date, DAY_MINUTES, zone).getTime() };
}

// The phone's events (from the native module: { begin, end, allDay, busy,
// cancelled }) as fixed blocks of the plan date: busy, timed, not cancelled,
// cut to the day, overlapping ones joined, at most 12.
export function calendarBlocks({ events = [], date, zone = null, language = "ar" }) {
  if (!date || !Array.isArray(events)) return [];
  const { from } = calendarDayRange(date, zone);
  const spans = events
    .filter((event) => event && !event.allDay && event.busy !== false && !event.cancelled)
    .map((event) => ({ begin: Number(event.begin), end: Number(event.end) }))
    .filter((event) => Number.isFinite(event.begin) && Number.isFinite(event.end) && event.end > event.begin)
    .map((event) => ({
      start: Math.max(0, Math.floor((event.begin - from) / MINUTE)),
      end: Math.min(LAST_MINUTE, Math.ceil((event.end - from) / MINUTE)),
    }))
    .filter((span) => span.end - span.start >= SHORTEST)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const joined = [];
  spans.forEach((span) => {
    const last = joined[joined.length - 1];
    if (last && span.start <= last.end) last.end = Math.max(last.end, span.end);
    else joined.push({ ...span });
  });
  return joined.slice(0, CALENDAR_MAX_BLOCKS).map((span, index) => ({
    id: `calendar-${index + 1}-${date}`,
    title: t(language, "calendarBlockTitle"),
    subtitle: t(language, "calendarBlockSubtitle"),
    block_type: "fixed",
    scheduled_date: date,
    start_time: minuteToClock(span.start),
    end_time: minuteToClock(span.end),
    duration_minutes: span.end - span.start,
    is_locked: true,
    generated_by: "calendar",
    color_key: "profile",
  }));
}
