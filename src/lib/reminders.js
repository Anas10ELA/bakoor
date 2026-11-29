// Prayer and evening-planning reminders while Bakoor is open (in a tab or
// installed). The app schedules the next one itself and shows it through the
// service worker when it can. Reminders when the app is fully closed would
// need server push from the backend, which this app does not have.
import { DAY_MINUTES, minuteToClock, prayerMinutes } from "./dayClock.js";
import { isValidTimeZone, zonedInstant } from "./zonedTime.js";

export const PRAYER_REMINDERS_KEY = "bakoor-prayer-reminders";
export const REMINDERS_SENT_KEY = "bakoor-reminders-sent";
const PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

// A moment on a plan date's axis (1480 = 00:40 the next morning), on the
// plan zone's clock when one is given (the city's adhan, wherever the device
// clock is set), else on the device clock.
export function dateAtMinute(planDate, minute, zone = null) {
  if (zone && isValidTimeZone(zone)) return new Date(zonedInstant(planDate, Math.round(minute), zone));
  const [year, month, day] = String(planDate).split("-").map(Number);
  return new Date(year, month - 1, day, 0, Math.round(minute), 0, 0);
}

// The reminders still ahead for a plan date, soonest first: each prayer at
// its adhan, and the evening planning reminder when asked for.
export function upcomingReminders({ planDate, timings, now = new Date(), prayers = true, eveningMinute = null, nextTimings = null, zone = null }) {
  const events = [];
  if (prayers) {
    const minutes = prayerMinutes(timings || {});
    PRAYERS.forEach((key) => {
      if (minutes[key] !== null) events.push({ id: `${planDate}:${key}`, kind: "prayer", prayer: key, at: dateAtMinute(planDate, minutes[key], zone), clock: minuteToClock(minutes[key]) });
    });
    // After Isha the next reminder is tomorrow's Fajr, from tomorrow's own
    // times only (today's are never reused for another date).
    const nextFajr = nextTimings ? prayerMinutes(nextTimings).Fajr : null;
    if (nextFajr !== null) events.push({ id: `${planDate}:Fajr-next`, kind: "prayer", prayer: "Fajr", at: dateAtMinute(planDate, nextFajr + DAY_MINUTES, zone), clock: minuteToClock(nextFajr) });
  }
  if (Number.isFinite(eveningMinute)) events.push({ id: `${planDate}:evening`, kind: "evening", at: dateAtMinute(planDate, eveningMinute, zone), clock: minuteToClock(eveningMinute) });
  return events.filter((event) => event.at > now).sort((a, b) => a.at - b.at);
}

// Reminders already shown, so a reload or a second tab does not repeat one.
export function readSent(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(REMINDERS_SENT_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
}

export function markSent(storage, id) {
  try {
    const kept = readSent(storage).filter((item) => item !== id).slice(-40);
    storage?.setItem(REMINDERS_SENT_KEY, JSON.stringify([...kept, id]));
  } catch { /* the reminder was still shown */ }
}

export function nextUnsent(events, sent = []) {
  const done = new Set(sent);
  return events.find((event) => !done.has(event.id)) || null;
}

// Shows a reminder: through the service worker when there is one (needed on
// Android, where `new Notification()` is not allowed), else directly.
export async function showReminder(title, body, { registration = null, tag } = {}) {
  if (typeof window === "undefined" || !("Notification" in window) || window.Notification.permission !== "granted") return false;
  const options = { body, tag, icon: "/brand/bakoor-dawn.png", badge: "/brand/bakoor-dawn.png", data: { url: "/" }, lang: document.documentElement.lang || "ar", dir: document.documentElement.dir || "auto" };
  try {
    if (registration?.showNotification) { await registration.showNotification(title, options); return true; }
    new window.Notification(title, options);
    return true;
  } catch { return false; }
}

export function readPrayerRemindersSetting(storage) {
  try { return storage?.getItem(PRAYER_REMINDERS_KEY) === "on"; } catch { return false; }
}

export function writePrayerRemindersSetting(storage, enabled) {
  try { storage?.setItem(PRAYER_REMINDERS_KEY, enabled ? "on" : "off"); } catch { /* kept for this visit */ }
}
