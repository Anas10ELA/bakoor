import { Platform } from "react-native";
import { getLocalDate, getTomorrowDate } from "@/lib/dayPath";
import { fajrAlarmLabels, fajrAlarms, readFajrAlarm, writeFajrAlarm } from "@/lib/fajrAlarm";
import { reminderDates } from "@/lib/reminderPlan";
import { t } from "@/lib/i18n";
import * as BakoorAlarm from "../modules/bakoor-alarm";
import { storage, todayTimes } from "./prayerTimes";
import { lang, clockText } from "./lang";

// The Fajr alarm (letter L) through the local native module
// (modules/bakoor-alarm, Android). The web preview keeps the alarms that
// would be set on `globalThis.__bakoorAlarm` instead. Off until turned on in
// «حسابي»; a setting of this phone. Set again with the week's reminders
// (reminders.js), so opening the app and the daily renewal keep it going.
const store = {
  getItem: (key) => storage.getString(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};
const web = Platform.OS === "web";

export const alarmSupported = Platform.OS === "android" || web;
export const fajrAlarmSetting = () => readFajrAlarm(store);
export const saveFajrAlarmSetting = (changes) => writeFajrAlarm(store, { ...readFajrAlarm(store), ...changes });

// `inputs`: what reminders.js keeps (the place and the prayer rules).
function upcoming(inputs) {
  const setting = fajrAlarmSetting();
  if (!setting.on || !inputs?.request) return [];
  const days = reminderDates(getLocalDate()).map((date) => ({ date, ...(todayTimes(inputs.request, date) || {}) }));
  return fajrAlarms({ days, rules: inputs.rules, lead: setting.lead, now: Date.now(), language: lang() });
}

let set = null;
export function syncFajrAlarm(inputs, allowed) {
  if (!alarmSupported) return 0;
  const alarms = allowed ? upcoming(inputs) : [];
  const key = JSON.stringify(alarms.map((item) => [item.id, item.at, item.text]));
  if (key === set) return alarms[0]?.at || 0;
  set = key;
  if (web) { globalThis.__bakoorAlarm = alarms; return alarms[0]?.at || 0; }
  try {
    if (alarms.length) return BakoorAlarm.setAlarms(alarms, fajrAlarmLabels(lang()));
    BakoorAlarm.clear();
  } catch { /* the adhan reminder still comes */ }
  return 0;
}

export function stopFajrAlarm() {
  set = null;
  if (web) { globalThis.__bakoorAlarm = []; return; }
  try { BakoorAlarm.clear(); } catch { /* nothing set */ }
}

// «المنبّه التالي: غدًا 4:45 ص», or null when none is ahead.
export function nextFajrAlarmText(inputs) {
  const next = upcoming(inputs)[0];
  if (!next) return null;
  const day = next.date === getLocalDate() ? t(lang(), "fajrAlarmToday") : next.date === getTomorrowDate() ? t(lang(), "fajrAlarmTomorrow") : next.date;
  return t(lang(), "fajrAlarmNext", { day, time: clockText(next.minute) });
}
