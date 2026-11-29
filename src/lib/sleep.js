import { isValidTimeZone, wallMinuteOnAxis, zonedInstant } from "./zonedTime.js";

const DAY = 1440;
const MINUTE_MS = 60000;

export function parseClock(value) {
  if (!/^\d{2}:\d{2}$/.test(value || "")) return null;
  const [hours, minutes] = value.split(":").map(Number);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

export function clockTime(minutes) {
  const wrapped = ((minutes % DAY) + DAY) % DAY;
  return `${String(Math.floor(wrapped / 60)).padStart(2, "0")}:${String(wrapped % 60).padStart(2, "0")}`;
}

// The calendar date of the next time a clock reads `minute`: today while it
// is still ahead, otherwise tomorrow.
export function nextClockDate({ nowMinute, minute, today, tomorrow }) {
  return Number.isFinite(minute) && Number.isFinite(nowMinute) && minute > nowMinute ? today : tomorrow;
}

// Bedtime and wake time for a sleep length. Given `date` (the calendar date
// of the entered time) and `zone`, the arithmetic is done between real
// instants: on the night the clocks go back, 8 hours of sleep from 23:00
// ends at 06:00, not 07:00, and the shift is reported in `clockShift`.
// Without them it is plain wall-clock arithmetic, as before.
export function calculateSleep({ mode, time, duration, latency, date = null, zone = null }) {
  const anchor = parseClock(time);
  const sleep = Number(duration);
  const settling = Number(latency);
  if (anchor === null || !["wake", "bed"].includes(mode) || !Number.isInteger(sleep) || sleep < 60 || sleep > 720 || !Number.isInteger(settling) || settling < 0 || settling > 120) return null;
  let bed = mode === "wake" ? anchor : anchor - sleep - settling;
  let wake = mode === "wake" ? anchor + sleep + settling : anchor;
  let asleep = bed + settling;
  const zoned = /^\d{4}-\d{2}-\d{2}$/.test(String(date || "")) && isValidTimeZone(zone);
  if (zoned) {
    const anchorAt = zonedInstant(date, anchor, zone);
    const bedAt = mode === "wake" ? anchorAt : anchorAt - (sleep + settling) * MINUTE_MS;
    const wakeAt = mode === "wake" ? anchorAt + (sleep + settling) * MINUTE_MS : anchorAt;
    // A bedtime the clock skips (02:30 the night clocks go forward) reads
    // as the real time it becomes (03:30).
    bed = wallMinuteOnAxis(bedAt, date, zone);
    wake = wallMinuteOnAxis(wakeAt, date, zone);
    asleep = wallMinuteOnAxis(bedAt + settling * MINUTE_MS, date, zone);
  }
  return {
    bed, wake, asleep,
    bedtime: clockTime(bed), wakeTime: clockTime(wake),
    resultTime: clockTime(mode === "wake" ? wake : bed),
    dayOffset: Math.floor((mode === "wake" ? wake : bed) / DAY),
    duration: sleep, latency: settling, inBed: sleep + settling,
    // Wall-clock minutes minus real minutes in bed: +60 when the clocks go
    // back during the night, -60 when they go forward.
    clockShift: (wake - bed) - (sleep + settling),
  };
}

export function sleepContainsTime(result, time) {
  const minute = parseClock(time);
  if (!result || minute === null) return false;
  return [-1, 0, 1].some((offset) => minute + offset * DAY > result.bed && minute + offset * DAY < result.wake);
}

// Which day's Fajr is the next one: today's while it is still ahead (for
// example at 01:30), otherwise tomorrow's.
export function nextFajrDate({ nowMinute, todayFajr, today, tomorrow }) {
  const fajr = parseClock(todayFajr);
  return fajr !== null && nowMinute < fajr ? today : tomorrow;
}

// "Wake before Fajr": the bedtime that gives the chosen sleep and wakes 15
// minutes before Fajr. When that bedtime has already passed, the realistic
// plan is to sleep now until Fajr and make up the rest with a nap after Dhuhr.
// With `now` (an instant), `fajrDate` and `zone`, the time left before waking
// is measured between real instants, so a DST change in the night is counted.
export function beforeFajrPlan({ nowMinute, fajr, duration, latency = 15, wakeLead = 15, now = null, fajrDate = null, zone = null }) {
  const fajrMinute = parseClock(fajr);
  const sleep = Number(duration);
  const settling = Number(latency) || 0;
  if (fajrMinute === null || !Number.isFinite(nowMinute) || !(sleep > 0)) return null;
  const wake = fajrMinute - wakeLead;
  const zoned = now !== null && Number.isFinite(Number(now)) && /^\d{4}-\d{2}-\d{2}$/.test(String(fajrDate || "")) && isValidTimeZone(zone);
  const wakeAt = zoned ? zonedInstant(fajrDate, wake, zone) : null;
  const realUntilWake = zoned ? Math.floor((wakeAt - Number(now)) / MINUTE_MS) : null;
  const untilWake = zoned && realUntilWake >= 0 && realUntilWake < DAY + 60 ? realUntilWake : ((wake - nowMinute) % DAY + DAY) % DAY;
  if (untilWake >= sleep + settling) {
    const bed = zoned ? wallMinuteOnAxis(wakeAt - (sleep + settling) * MINUTE_MS, fajrDate, zone) : wake - sleep - settling;
    return { fitsTonight: true, bedtime: clockTime(bed), wakeTime: clockTime(wake), sleepMinutes: sleep, napMinutes: 0 };
  }
  const sleepMinutes = Math.max(0, Math.floor((untilWake - settling) / 5) * 5);
  const napMinutes = Math.min(90, Math.max(20, Math.ceil((sleep - sleepMinutes) / 5) * 5));
  // Under 20 minutes before waking is no sleep at all: pray Fajr first, then
  // rest. No bedtime is proposed, so none can land in the past.
  if (sleepMinutes < 20) {
    return { fitsTonight: false, tooLate: true, bedtime: null, wakeTime: clockTime(wake), sleepMinutes: 0, napMinutes: Math.min(90, Math.max(20, Math.ceil(sleep / 5) * 5)) };
  }
  return { fitsTonight: false, tooLate: false, bedtime: clockTime(nowMinute), wakeTime: clockTime(wake), sleepMinutes, napMinutes };
}

// Sleep length as hours for display: whole hours as "8", otherwise one
// decimal ("2.8"), never "2.8333333333333335".
export function formatSleepHours(minutes) {
  const hours = Number(minutes) / 60;
  if (!Number.isFinite(hours)) return "0";
  const rounded = Math.round(hours * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

// The day plan ends at bedtime when bedtime falls in the evening; a bedtime
// after midnight leaves the day's end as it is (the plan cannot cross midnight).
// The day never ends before Isha is over: an early bedtime (18:30 in summer)
// ends the day when Isha ends, so Maghrib and Isha stay in the plan.
// With the day's start given, a bedtime after midnight (up to 06:00, and at
// least an hour before the day starts) also becomes the day's end: the plan
// then runs past midnight until bedtime.
export function dayEndForBedtime(bedtime, isha = null, dayStart = null) {
  const minute = parseClock(bedtime);
  if (minute === null) return null;
  const start = parseClock(dayStart);
  if (start !== null && minute <= 360 && minute <= start - 60) return bedtime;
  if (minute < 18 * 60) return null;
  const ishaStart = parseClock(isha);
  const ishaEnd = ishaStart !== null ? ishaStart + 40 : null;
  if (ishaEnd !== null && ishaEnd < DAY && minute < ishaEnd) return clockTime(ishaEnd);
  return bedtime;
}
