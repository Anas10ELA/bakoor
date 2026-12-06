import { timeToMinutes } from "@/lib/dayPath";
import { dayLengthMinutes } from "@/lib/dayClock";

// «بصمة يومي» for the phone app (the website's DayFingerprint, letter O):
// the day's limits, the fixed commitments, energy and style. The place and
// prayer settings are edited in «حسابي» on the phone, so this form leaves
// them as they are. Values and rules are the website's.
export const FINGERPRINT_DEFAULTS = {
  day_start_time: "04:00",
  day_end_time: "23:00",
  commitment_type: "none",
  commitment_start_time: "08:00",
  commitment_end_time: "15:00",
  commute_minutes: 0,
  reserve_breakfast: false,
  breakfast_time: "07:00",
  breakfast_duration_minutes: 30,
  reserve_lunch: false,
  lunch_time: "14:30",
  lunch_duration_minutes: 30,
  reserve_dinner: false,
  dinner_time: "20:30",
  dinner_duration_minutes: 30,
  reserve_family_time: false,
  family_time: "19:00",
  family_duration_minutes: 60,
  peak_energy_anchor: "after_fajr",
  low_energy_anchor: "after_isha",
  planning_style: "balanced",
  target_buffer_minutes: 90,
  deep_work_session_minutes: 90,
};

export const COMMITMENTS = ["none", "work", "study", "mixed"];
export const PEAK_ANCHORS = ["after_fajr", "morning", "after_dhuhr", "after_asr", "after_isha"];
export const LOW_ANCHORS = ["after_dhuhr", "after_asr", "evening", "after_isha"];
export const PLAN_STYLES = ["gentle", "balanced", "ambitious"];
export const MINUTE_OPTIONS = [15, 20, 30, 45, 60, 90];
export const COMMUTE_OPTIONS = [0, 15, 30, 45, 60, 90];
export const DEEP_SESSIONS = [45, 60, 90, 120];
export const BUFFERS = [30, 60, 90, 120];
export const RESERVATIONS = ["breakfast", "lunch", "dinner", "family"];

// The reservation's own field names (family is "family_time", not "family_time_time").
export function reservationKeys(kind) {
  return kind === "family"
    ? { enabled: "reserve_family_time", time: "family_time", duration: "family_duration_minutes" }
    : { enabled: `reserve_${kind}`, time: `${kind}_time`, duration: `${kind}_duration_minutes` };
}

// The form, from the saved settings over the defaults.
export function fingerprintForm(preference = null) {
  const form = { ...FINGERPRINT_DEFAULTS };
  Object.keys(FINGERPRINT_DEFAULTS).forEach((key) => {
    const value = preference?.[key];
    if (value !== undefined && value !== null && value !== "") form[key] = value;
  });
  return form;
}

function minutesBetween(start, end) {
  return Math.max(0, timeToMinutes(end) - timeToMinutes(start));
}

// The preview's numbers: the day's length, what is held for fixed things,
// and what is left for the plan after the protected margin.
export function fingerprintCapacity(form) {
  const dayMinutes = dayLengthMinutes(form.day_start_time, form.day_end_time);
  const working = form.commitment_type !== "none";
  const commitment = working ? minutesBetween(form.commitment_start_time, form.commitment_end_time) : 0;
  const commute = working ? Number(form.commute_minutes || 0) * 2 : 0;
  const reserved = RESERVATIONS.reduce((sum, kind) => {
    const keys = reservationKeys(kind);
    return sum + (form[keys.enabled] ? Number(form[keys.duration] || 0) : 0);
  }, 0);
  const fixedMinutes = commitment + commute + reserved;
  return { dayMinutes, fixedMinutes, flexibleMinutes: Math.max(0, dayMinutes - fixedMinutes - Number(form.target_buffer_minutes || 0)) };
}

// The step's problem as an i18n key, or "".
export function fingerprintIssue(form, step) {
  if (step === 1 && dayLengthMinutes(form.day_start_time, form.day_end_time) < 180) return "fingerprintDayTooShort";
  if (step === 2 && form.commitment_type !== "none" && minutesBetween(form.commitment_start_time, form.commitment_end_time) < 30) return "fingerprintCommitmentError";
  return "";
}

// What «حفظ» writes: the form's fields, the bedtime at the day's end (as
// the website does) and the profile marked complete.
export function fingerprintChanges(form) {
  const fields = Object.fromEntries(Object.keys(FINGERPRINT_DEFAULTS).map((key) => [key, form[key]]));
  return { ...fields, sleep_start_time: form.day_end_time, onboarding_complete: true, profile_version: 1 };
}

// Hours, to the half hour, for the preview.
export function halfHours(minutes) {
  return Math.round(minutes / 30) / 2;
}
