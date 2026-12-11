import { getLocalDate } from "@/lib/dayPath";
import { readPrayerLead, readPrayerRemindersSetting, writePrayerLead, writePrayerRemindersSetting } from "@/lib/reminders";
import { phoneReminders, reminderDates, reminderSignature } from "@/lib/reminderPlan";
import { lang } from "./lang";
import * as os from "./notify";
import { stopFajrAlarm, syncFajrAlarm } from "./alarm";
import { storage, todayTimes } from "./prayerTimes";

// The week of reminders on this phone (letter I). The adhan switch and its
// lead are settings of the phone, under the website's keys; the evening
// reminder is the account's (UserPreference), like the website. What the
// daily background renewal needs is kept here too, so it works without
// signing in or the network: the place, the prayer rules, the evening choice.
const store = {
  getItem: (key) => storage.getString(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};
const INPUTS_KEY = "bakoor-reminder-inputs-v1";
const SIGNATURE_KEY = "bakoor-reminders-scheduled-v1";
// The habits' setup steps by prayer (post-beta batch 5), kept so the
// background renewal can add them without the account.
const PREPS_KEY = "bakoor-habit-preps-v1";
const readPreps = () => { try { return JSON.parse(storage.getString(PREPS_KEY) || "{}") || {}; } catch { return {}; } };
export function rememberPreps(preps) {
  const text = JSON.stringify(preps || {});
  if ((storage.getString(PREPS_KEY) || "{}") === text) return;
  try { storage.set(PREPS_KEY, text); } catch { return; }
  syncReminders().catch(() => {});
}

export const reminderSettings = () => ({ prayers: readPrayerRemindersSetting(store), lead: readPrayerLead(store) });
export function saveReminderSettings({ prayers, lead }) {
  if (prayers !== undefined) writePrayerRemindersSetting(store, prayers);
  if (lead !== undefined) writePrayerLead(store, lead);
}

export function rememberInputs(inputs) {
  try { storage.set(INPUTS_KEY, JSON.stringify(inputs)); } catch { /* scheduled from what was kept */ }
}
export function readInputs() {
  try { return JSON.parse(storage.getString(INPUTS_KEY) || "null"); } catch { return null; }
}

// Schedules the coming week again when anything in it changed (settings,
// times, the day moving on); one run at a time.
let running = Promise.resolve(0);
export function syncReminders({ force = false } = {}) {
  running = running.catch(() => 0).then(async () => {
    const inputs = readInputs();
    if (!inputs?.request) return 0;
    const settings = reminderSettings();
    const allowed = (await os.permission()) === "granted";
    const days = reminderDates(getLocalDate()).map((date) => ({ date, ...(todayTimes(inputs.request, date) || {}) }));
    // The Fajr alarm (letter L) is set with the week, before the check below.
    syncFajrAlarm(inputs, allowed);
    const items = allowed ? phoneReminders({ days, rules: inputs.rules, now: new Date(), prayers: settings.prayers, lead: settings.lead, evening: inputs.evening, language: lang(), preps: readPreps() }) : [];
    const signature = reminderSignature(items);
    if (!force && storage.getString(SIGNATURE_KEY) === signature) return items.length;
    await os.replaceScheduled(items);
    storage.set(SIGNATURE_KEY, signature);
    return items.length;
  });
  return running;
}

// Signing out: nothing more arrives for that account's place and settings.
export async function stopReminders() {
  try { storage.remove(INPUTS_KEY); storage.remove(SIGNATURE_KEY); storage.remove(PREPS_KEY); } catch { /* cleared below */ }
  stopFajrAlarm();
  await os.cancelAll();
}

export { os as notify };
