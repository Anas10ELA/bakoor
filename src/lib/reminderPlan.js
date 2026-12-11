// The phone app's reminders (docs/native-app-plan.md §3, letter I): the
// phone itself schedules a week of notifications from the prayer times kept
// on it, so each adhan arrives while Bakoor is closed and offline. Built on
// the website's upcomingReminders(); this adds the days ahead, the mosque's
// minutes, Friday, and the words of each notification. No browser APIs.
import { prayerMinutes } from "./dayClock.js";
import { addDays } from "./blueprint.js";
import { t } from "./i18n.js";
import { applyOffsets, jumuahDay, normalizeRules } from "./prayerRules.js";
import { PRAYER_LEADS, dateAtMinute, upcomingReminders } from "./reminders.js";
import { clockIn } from "./timeWheel.js";

export const REMINDER_DAYS = 7;
// Android keeps at most 500 alarms per app; a week is far below that.
export const REMINDER_LIMIT = 64;
export const EVENING_OFFSET_DEFAULT = 30;
// The notification category whose «تم» marks the prayer prayed.
export const PRAYER_DONE_CATEGORY = "bakoor-prayer";
export const PRAYER_DONE_ACTION = "done";

const PRAYER_NAMES = { Fajr: "prayerFajr", Dhuhr: "prayerDhuhr", Asr: "prayerAsr", Maghrib: "prayerMaghrib", Isha: "prayerIsha" };

// The dates to schedule: today and the days after it.
export function reminderDates(today, count = REMINDER_DAYS) {
  return Array.from({ length: count }, (_, index) => addDays(today, index));
}

// What the person chose for the evening reminder (the account's settings,
// like the website): on unless turned off, 30 minutes after Isha by default.
export function eveningSetting(preference) {
  const offset = Number(preference?.evening_planning_offset_minutes ?? EVENING_OFFSET_DEFAULT);
  return { enabled: preference?.evening_planning_enabled !== false, offset: Number.isFinite(offset) ? offset : EVENING_OFFSET_DEFAULT };
}

// Every notification for the days given ({ date, timings, timezone }, the
// provider's times), soonest first. A day without times is skipped, never
// filled from another day. Each item: { id, kind, prayer, date, at, title,
// body, channel, category }.
// `preps` (post-beta batch 5): { Fajr: ["المصحف على السجادة"] }, the habits'
// setup steps, added to that prayer's reminder (habitGrowth.prepsByPrayer).
export function phoneReminders({ days = [], rules = null, now = new Date(), prayers = true, lead = 0, evening = null, language = "ar", limit = REMINDER_LIMIT, preps = {} }) {
  const prayerRules = normalizeRules(rules);
  const early = PRAYER_LEADS.includes(Number(lead)) ? Number(lead) : 0;
  const all = [];
  for (const day of days) {
    if (!day?.date || !day?.timings) continue;
    const timings = applyOffsets(day.timings, prayerRules.offsets);
    const minutes = prayerMinutes(timings);
    const zone = day.timezone || null;
    const friday = jumuahDay(day.date, prayerRules);
    const eveningMinute = evening?.enabled && minutes.Isha !== null ? minutes.Isha + evening.offset : null;
    const events = upcomingReminders({ planDate: day.date, timings, now, prayers, eveningMinute, zone, lead: early });
    for (const event of events) {
      if (event.kind === "evening") {
        all.push({ id: event.id, kind: "evening", date: day.date, at: event.at, title: t(language, "eveningNotificationTitle"), body: t(language, "eveningNotificationBody"), channel: "planning", category: null });
        continue;
      }
      const jumuah = friday && event.prayer === "Dhuhr";
      const name = jumuah ? t(language, "prayerJumuahName") : t(language, PRAYER_NAMES[event.prayer]);
      const time = clockIn(minutes[event.prayer], language);
      all.push({
        id: event.id,
        kind: "prayer",
        prayer: event.prayer,
        date: day.date,
        at: event.at,
        title: t(language, event.lead ? "prayerReminderSoonTitle" : "prayerReminderTitle", { prayer: name, minutes: event.lead }),
        body: [t(language, event.lead ? "prayerReminderSoonBody" : "phonePrayerBody", { prayer: name, time, minutes: event.lead }), ...(preps[event.prayer]?.length ? [t(language, "habitPrepReminder", { prep: preps[event.prayer].join(language === "en" ? ", " : "، ") })] : [])].join("\n"),
        channel: "adhan",
        // «تم» only once the prayer's time has come (AUDIT.md A-22).
        category: event.lead ? null : PRAYER_DONE_CATEGORY,
      });
    }
    // Friday: the time to leave for the mosque, when it comes before the
    // adhan reminder (the setting «الذهاب إلى الجمعة»).
    const going = Number(prayerRules.jumuah.lead) || 0;
    if (prayers && friday && going > early && minutes.Dhuhr !== null) {
      const at = dateAtMinute(day.date, minutes.Dhuhr - going, zone);
      if (at > now) all.push({ id: `${day.date}:Jumuah-go`, kind: "jumuah", prayer: "Dhuhr", date: day.date, at, title: t(language, "jumuahGoTitle"), body: t(language, "jumuahGoBody", { time: clockIn(minutes.Dhuhr, language) }), channel: "adhan", category: null });
    }
  }
  const seen = new Set();
  return all
    .filter((item) => !seen.has(item.id) && seen.add(item.id))
    .sort((a, b) => a.at - b.at)
    .slice(0, limit);
}

// A short fingerprint of what is scheduled, so opening the app does not
// cancel and schedule the same week again.
export function reminderSignature(items) {
  const text = items.map((item) => `${item.id}@${item.at.getTime()}:${item.title}|${item.body}|${item.category || ""}`).join(";");
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) hash = ((hash * 33) ^ text.charCodeAt(index)) >>> 0;
  return `${items.length}:${hash.toString(36)}`;
}

// The «تم» in a notification: which prayer of which day it marks, or null
// when the tap was not that button or the reminder is not a prayer's.
export function prayerDoneFromResponse(response) {
  const data = response?.notification?.request?.content?.data || {};
  if (response?.actionIdentifier !== PRAYER_DONE_ACTION || data.kind !== "prayer" || !PRAYER_NAMES[data.prayer] || !data.date) return null;
  return { date: data.date, blockId: `prayer-${data.prayer}` };
}
