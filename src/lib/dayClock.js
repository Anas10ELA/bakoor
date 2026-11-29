// One planning day on a single minute axis. Minute 0 is midnight at the
// start of the plan date. A day may end after midnight (a late sleeper or a
// night shift): its end then reads as 1440 + the clock time, up to 06:00 the
// next morning (minute 1800). Only pure imports, so every module can share it.
// "now" may be a plain Date (device clock) or a zoned clock view from
// zonedTime.js (the selected city's clock); both have the same getters.

import { clockMinuteOf, isValidTimeZone, zonedInstant, zoneOffsetMinutes } from "./zonedTime.js";

export const DAY_MINUTES = 1440;
export const MAX_OVERNIGHT_MINUTES = 360;
export const MAX_DAY_MINUTE = DAY_MINUTES + MAX_OVERNIGHT_MINUTES;

export function clockToMinutes(value) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(value ?? "").trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

// The end of the day on the plan date's axis. An end at or before the start
// is the next morning when it is no later than 06:00 (02:00 -> 1560);
// otherwise the bounds are invalid and the end is returned as is (<= start).
export function dayEndMinutes(dayStart, dayEnd) {
  const start = typeof dayStart === "number" ? dayStart : clockToMinutes(dayStart);
  const end = typeof dayEnd === "number" ? dayEnd : clockToMinutes(dayEnd);
  if (start === null || end === null) return end ?? 0;
  if (end > start || end >= DAY_MINUTES) return end;
  return end <= MAX_OVERNIGHT_MINUTES ? end + DAY_MINUTES : end;
}

export function crossesMidnight(dayStart, dayEnd) {
  return dayEndMinutes(dayStart, dayEnd) > DAY_MINUTES;
}

// Day bounds a plan can use: the end comes after the start (possibly the
// next morning) and the day is at least `minimum` minutes long.
export function validDayBounds(dayStart, dayEnd, minimum = 1) {
  const start = clockToMinutes(dayStart);
  if (start === null || clockToMinutes(dayEnd) === null) return false;
  return dayEndMinutes(start, dayEnd) - start >= minimum;
}

export function dayLengthMinutes(dayStart, dayEnd) {
  const start = clockToMinutes(dayStart);
  if (start === null || clockToMinutes(dayEnd) === null) return 0;
  return Math.max(0, dayEndMinutes(start, dayEnd) - start);
}

function localDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

// Which plan date the clock is in, and the minute on that date's axis. While
// a day that crosses midnight is still running (01:30 with a day ending at
// 02:00), the active day is yesterday and the minute is 1440 + 90.
export function activeDay(now = new Date(), dayStart = "04:00", dayEnd = "23:00") {
  const minute = clockMinuteOf(now);
  const end = dayEndMinutes(dayStart, dayEnd);
  if (end > DAY_MINUTES && minute < end - DAY_MINUTES) {
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
    return { date: localDate(yesterday), minute: minute + DAY_MINUTES, overnight: true };
  }
  return { date: localDate(now), minute, overnight: false };
}

// The minute of `now` on the axis of `planDate`: the plan date itself, the
// night after it (yesterday's plan, +1440), or outside it (-1 before,
// Infinity after).
export function minuteOnPlanDate(planDate, now = new Date()) {
  const today = localDate(now);
  const minute = clockMinuteOf(now);
  if (planDate === today) return minute;
  const yesterday = localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12));
  if (planDate === yesterday) return minute + DAY_MINUTES;
  return planDate > today ? -1 : Number.POSITIVE_INFINITY;
}

const PRAYER_ORDER = ["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"];
const timingsCache = new WeakMap();

// Prayer times as minutes on the plan date's axis. In high-latitude summers
// Isha (rarely Maghrib) comes after midnight: a time that would break the
// order is read as the next morning (00:40 -> 1480). Missing or unusable
// times are null.
export function prayerMinutes(timings) {
  if (timings && typeof timings === "object" && timingsCache.has(timings)) return timingsCache.get(timings);
  const result = {};
  let previous = -1;
  PRAYER_ORDER.forEach((key) => {
    let minute = clockToMinutes(timings?.[key]);
    if (minute !== null && minute <= previous && ["Maghrib", "Isha"].includes(key) && minute <= MAX_OVERNIGHT_MINUTES) minute += DAY_MINUTES;
    if (minute !== null && minute <= previous) minute = null;
    result[key] = minute;
    if (minute !== null) previous = minute;
  });
  if (timings && typeof timings === "object") timingsCache.set(timings, result);
  return result;
}

// Minutes after midnight shown as a clock, also for the next morning
// (1560 -> "02:00").
export function minuteToClock(value) {
  const safe = Math.max(0, Math.round(Number(value) || 0)) % DAY_MINUTES;
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(safe % 60).padStart(2, "0")}`;
}

// The zone an approved plan runs in. A plan keeps the zone it was made in, so
// travelling (or changing the city) never moves its reservations: a 09:00
// block made in Cairo stays at that instant and is shown on Cairo's clock.
// A saved zone whose clock matches the city's all day is the same clock.
// (Plans saved before 2026-11-19 recorded the profile or device zone, which
// the old guard required to show the city's clock at approval time.)
export function savedPlanZone({ savedZone, planZone, date }) {
  if (!isValidTimeZone(planZone)) return isValidTimeZone(savedZone) ? savedZone : planZone;
  if (!isValidTimeZone(savedZone) || savedZone === planZone) return planZone;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) {
    const sameClock = [0, 720, 1439].every((minute) => {
      const at = zonedInstant(date, minute, planZone);
      return zoneOffsetMinutes(at, savedZone) === zoneOffsetMinutes(at, planZone);
    });
    if (sameClock) return planZone;
  }
  return savedZone;
}
