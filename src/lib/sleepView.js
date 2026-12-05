// What the sleep helper shows for a moment (letter K): the website's
// SleepCalculator steps, gathered so the phone app draws the same answer.
// All on the city's clock (the zone the prayer times are given in), so a
// phone set to another zone still sees the city's Fajr and bedtime.
import { beforeFajrPlan, calculateSleep, nextClockDate, nextFajrDate, parseClock, sleepContainsTime } from "./sleep.js";
import { getLocalDate, getTomorrowDate, minuteOfDay } from "./dayPath.js";
import { deviceTimeZone, isValidTimeZone, zonedClock } from "./zonedTime.js";

export const SLEEP_LATENCIES = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120];
export const SLEEP_PRESETS = [420, 480, 540];
export const SLEEP_MIN = 60;
export const SLEEP_MAX = 720;
export const SLEEP_STEP = 15;
// The nap after a short night starts when the Dhuhr prayer block ends.
export const NAP_AFTER_DHUHR = 40;

// The settings the helper opens with: the account's, else 22:30 / 06:00, 8 h.
export function sleepDefaults(preference) {
  return {
    bedtime: preference?.sleep_start_time || "22:30",
    wakeTime: preference?.sleep_wake_time || "06:00",
    duration: Number(preference?.sleep_duration_minutes) || 480,
    latency: Number(preference?.sleep_latency_minutes ?? 15),
  };
}

export const stepDuration = (duration, by) => Math.max(SLEEP_MIN, Math.min(SLEEP_MAX, Number(duration) + by));

// `timingsFor(date)`: that day's prayer times (with the mosque's minutes),
// or null when not known. Returns everything the screen needs.
export function sleepView({ mode, bedtime, wakeTime, duration, latency, deviceNow = new Date(), zone = null, timingsFor = () => null }) {
  const sleepZone = isValidTimeZone(zone) ? zone : deviceTimeZone();
  const now = zonedClock(deviceNow, sleepZone);
  const nowMinute = minuteOfDay(now);
  const today = getLocalDate(now);
  const tomorrow = getTomorrowDate(now);
  const todayTimings = timingsFor(today);
  const fajrDate = nextFajrDate({ nowMinute, todayFajr: todayTimings?.Fajr || null, today, tomorrow });
  const timings = fajrDate === today ? todayTimings : timingsFor(tomorrow);
  // The entered time is the next time the clock reads it, so a clock change
  // that night is counted.
  const entered = mode === "wake" ? bedtime : wakeTime;
  const enteredDate = nextClockDate({ nowMinute, minute: parseClock(entered), today, tomorrow });
  const result = calculateSleep({ mode, time: entered, duration, latency, date: enteredDate, zone: sleepZone });
  const fajr = timings && parseClock(timings.Fajr) !== null ? timings.Fajr : null;
  const fajrPlan = fajr ? beforeFajrPlan({ nowMinute, fajr, duration, latency, now: Number(deviceNow), fajrDate, zone: sleepZone }) : null;
  const dhuhr = timings ? parseClock(timings.Dhuhr) : null;
  return {
    zone: sleepZone,
    today,
    tomorrow,
    result,
    fajr,
    fajrDate,
    fajrToday: fajrDate === today,
    overlapsFajr: Boolean(fajr && sleepContainsTime(result, fajr)),
    fajrPlan,
    // Opened after midnight, «نم الآن حتى الفجر» comes first.
    afterMidnight: fajrDate === today && Boolean(fajrPlan) && !fajrPlan.fitsTonight,
    // The nap belongs to the day that Fajr opens, right after its Dhuhr.
    napDate: fajrDate,
    napStart: dhuhr === null ? null : dhuhr + NAP_AFTER_DHUHR,
    todayIsha: todayTimings?.Isha || null,
  };
}
