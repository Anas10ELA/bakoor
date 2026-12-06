// The Fajr alarm (letter L): a real alarm, on the phone's alarm sound, that
// rings while the phone is on silent until it is stopped. This file gives
// the times for the coming week from the prayer times kept on the phone
// (with the mosque's minutes) and the words shown; the phone rings it.
// No browser APIs.
import { prayerMinutes } from "./dayClock.js";
import { t } from "./i18n.js";
import { applyOffsets, normalizeRules } from "./prayerRules.js";
import { dateAtMinute } from "./reminders.js";
import { clockIn } from "./timeWheel.js";

export const FAJR_ALARM_KEY = "bakoor-fajr-alarm-v1";
// Minutes before the adhan it rings (0 = at the adhan).
export const FAJR_ALARM_LEADS = [0, 10, 15, 20, 30, 45];
export const FAJR_ALARM_SNOOZE = 5;

export function readFajrAlarm(storage) {
  try {
    const value = JSON.parse(storage?.getItem(FAJR_ALARM_KEY) || "null");
    return { on: value?.on === true, lead: FAJR_ALARM_LEADS.includes(Number(value?.lead)) ? Number(value.lead) : 0 };
  } catch { return { on: false, lead: 0 }; }
}

export function writeFajrAlarm(storage, setting) {
  const lead = FAJR_ALARM_LEADS.includes(Number(setting?.lead)) ? Number(setting.lead) : 0;
  try { storage?.setItem(FAJR_ALARM_KEY, JSON.stringify({ on: setting?.on === true, lead })); } catch { /* this visit only */ }
}

// The alarms still ahead, soonest first: { id, date, minute (on that day's
// clock), at (ms), title, text }. A day
// without kept times has no alarm (never another day's Fajr).
export function fajrAlarms({ days = [], rules = null, lead = 0, now = Date.now(), language = "ar" }) {
  const offsets = normalizeRules(rules).offsets;
  const early = FAJR_ALARM_LEADS.includes(Number(lead)) ? Number(lead) : 0;
  const nowMs = now instanceof Date ? now.getTime() : now;
  const alarms = [];
  for (const day of days) {
    if (!day?.date || !day?.timings) continue;
    const fajr = prayerMinutes(applyOffsets(day.timings, offsets)).Fajr;
    if (fajr === null) continue;
    const at = dateAtMinute(day.date, fajr - early, day.timezone || null).getTime();
    if (at <= nowMs) continue;
    const time = clockIn(fajr, language);
    alarms.push({
      id: `${day.date}:fajr-alarm`,
      date: day.date,
      minute: (((fajr - early) % 1440) + 1440) % 1440,
      at,
      title: t(language, "fajrAlarmTitle"),
      text: early ? t(language, "fajrAlarmSoon", { minutes: early, time }) : t(language, "fajrAlarmNow", { time }),
    });
  }
  return alarms.sort((a, b) => a.at - b.at);
}

// The labels the phone needs while the app is closed.
export function fajrAlarmLabels(language = "ar") {
  return {
    channel: t(language, "fajrAlarmChannel"),
    awake: t(language, "fajrAlarmAwake"),
    snooze: t(language, "fajrAlarmSnooze", { minutes: FAJR_ALARM_SNOOZE }),
    snoozeMinutes: FAJR_ALARM_SNOOZE,
  };
}
