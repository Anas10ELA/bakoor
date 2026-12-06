import { clockTime, dayEndForBedtime, parseClock } from "@/lib/sleep";
import { dayLengthMinutes } from "@/lib/dayClock";

// Quick start (3 screens): place, wake/sleep, one intention. These helpers
// turn the person's taps into the same UserPreference fields the full
// fingerprint writes; everything not asked keeps its usual default.

export const WAKE_CHOICES = ["before_fajr", "at_fajr", "after_sunrise"];
export const INTENTION_KEYS = ["quran", "hifz", "duha", "reading", "walk", "family"];

const FALLBACK = { day_start_time: "04:00", day_end_time: "23:00" };
const DAY = 24 * 60;

function wrap(minutes) {
  return ((minutes % DAY) + DAY) % DAY;
}

// Day limits from the wake choice and sleep length. Needs today's Fajr (and
// Sunrise for "after_sunrise"); without verified times the usual 04:00–23:00
// day is kept and `fromPrayers` is false so the screen can say so.
export function quickStartDay({ wake = "before_fajr", sleepMinutes = 480, timings = {} } = {}) {
  const fajr = parseClock(timings.Fajr);
  const sunrise = parseClock(timings.Sunrise);
  const offset = wake === "before_fajr" ? 30 : 0;
  let wakeMinute = null;
  if (wake === "after_sunrise") wakeMinute = sunrise === null ? null : sunrise + 30;
  else wakeMinute = fajr === null ? null : fajr - offset;
  if (wakeMinute === null) {
    return { ...FALLBACK, sleep_duration_minutes: sleepMinutes, wake_offset_before_fajr: offset, fromPrayers: false };
  }
  const wakeTime = clockTime(wrap(wakeMinute));
  const bedtime = clockTime(wrap(wakeMinute - Number(sleepMinutes || 480)));
  // Same rule as the sleep screen: an evening bedtime ends the day, never
  // before Isha is over; an after-midnight bedtime may run the day past 00:00.
  const dayEnd = dayEndForBedtime(bedtime, timings.Isha || null, wakeTime) || FALLBACK.day_end_time;
  const valid = dayLengthMinutes(wakeTime, dayEnd) >= 180;
  return {
    day_start_time: valid ? wakeTime : FALLBACK.day_start_time,
    day_end_time: valid ? dayEnd : FALLBACK.day_end_time,
    sleep_start_time: bedtime,
    sleep_wake_time: wakeTime,
    sleep_duration_minutes: sleepMinutes,
    wake_offset_before_fajr: offset,
    fromPrayers: true,
  };
}

// The UserPreference payload written when the quick start finishes.
export function quickStartProfile({ place, day, language, timezone }) {
  const { fromPrayers: _ignored, ...dayFields } = day;
  const usesDevice = place.location_source === "gps" && place.latitude !== null && place.longitude !== null;
  return {
    city: usesDevice ? "" : String(place.city || "").trim(),
    country: usesDevice ? "" : String(place.country || "").trim(),
    location_source: usesDevice ? "gps" : "manual",
    ...(usesDevice ? { latitude: place.latitude, longitude: place.longitude } : {}),
    calculation_method: Number(place.calculation_method),
    timezone,
    ...dayFields,
    language,
    onboarding_complete: true,
    profile_version: 1,
  };
}

export function validQuickStartPlace(place) {
  const usesDevice = place.location_source === "gps" && place.latitude !== null && place.longitude !== null;
  return usesDevice || (String(place.city || "").trim() !== "" && String(place.country || "").trim() !== "");
}

export { parseClock };

// The quick start opens on a first run: no settings yet, or settings made
// with the profile still unfinished (the website's rule).
export function needsQuickStart(preference) {
  return !preference || preference.onboarding_complete === false;
}
