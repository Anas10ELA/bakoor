import { Linking, Platform } from "react-native";
import { calendarBlocks, calendarDayRange, readPhoneCalendar, writePhoneCalendar } from "@/lib/phoneCalendar";
import * as Calendar from "../modules/bakoor-calendar";
import { storage } from "./prayerTimes";

// «مواعيد تقويم الهاتف» (letter Y) through the local native module
// (modules/bakoor-calendar, Android, read only). Off until the person turns
// it on in «حسابي»; Android then asks them, in its own dialog, to let Bakoor
// read the calendar. Only the busy times of the planned day are read.
const store = {
  getItem: (key) => storage.getString(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};
const listeners = new Set();

export const calendarSupported = Platform.OS === "android" && Calendar.isAvailable();
export const calendarSetting = () => readPhoneCalendar(store);
export function saveCalendarSetting(on) {
  writePhoneCalendar(store, on);
  listeners.forEach((listener) => listener());
}
// The day being planned reads the calendar again when the setting changes.
export function onCalendarChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function calendarAccess() {
  if (!calendarSupported) return false;
  try { return (await Calendar.getAccess())?.granted === true; } catch { return false; }
}
export async function askCalendarAccess() {
  if (!calendarSupported) return false;
  try { return (await Calendar.requestAccess())?.granted === true; } catch { return false; }
}
// After «لا تسأل مجددًا» only the phone's settings can allow it.
export function openPhoneSettings() {
  Linking.openSettings().catch(() => {});
}

// The plan date's calendar events as fixed blocks (none when off, not
// allowed, or on failure: the day is planned as before).
export async function dayCalendarBlocks(date, zone, language) {
  if (!calendarSupported || !date || !calendarSetting()) return [];
  try {
    const { from, to } = calendarDayRange(date, zone);
    return calendarBlocks({ events: await Calendar.busyBetween(from, to), date, zone, language });
  } catch {
    return [];
  }
}
