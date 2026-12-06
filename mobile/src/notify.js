import { Linking, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import { t } from "@/lib/i18n";
import { PRAYER_DONE_ACTION, PRAYER_DONE_CATEGORY } from "@/lib/reminderPlan";
import { lang } from "./lang";

// The phone's notifications (letter I), behind a few small calls so the web
// preview can stand in for them (notify.web.js). Two Android channels the
// person can tune in the phone's settings: «تنبيه الأذان» (high, with
// sound) and «تذكير التخطيط المسائي» (normal).

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

let prepared = null;
// Channels first: Android 13 only asks for permission once one exists.
export function prepare() {
  prepared ??= Promise.all([
    Platform.OS === "android" && Notifications.setNotificationChannelAsync("adhan", {
      name: t(lang(), "prayerRemindersLabel"),
      importance: Notifications.AndroidImportance.HIGH,
      sound: "default",
      vibrationPattern: [0, 250, 200, 250],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    }),
    Platform.OS === "android" && Notifications.setNotificationChannelAsync("planning", {
      name: t(lang(), "eveningReminder"),
      importance: Notifications.AndroidImportance.DEFAULT,
    }),
    // «تم» opens Bakoor, which marks the prayer in today's path.
    Notifications.setNotificationCategoryAsync(PRAYER_DONE_CATEGORY, [
      { identifier: PRAYER_DONE_ACTION, buttonTitle: t(lang(), "notificationDone"), options: { opensAppToForeground: true } },
    ]),
  ]).catch(() => { prepared = null; });
  return prepared;
}

const state = (response) => (response?.granted ? "granted" : response?.status === "denied" && response?.canAskAgain === false ? "denied" : "undetermined");

export async function permission() {
  try { return state(await Notifications.getPermissionsAsync()); } catch { return "undetermined"; }
}

export async function requestPermission() {
  await prepare();
  try { return state(await Notifications.requestPermissionsAsync()); } catch { return "denied"; }
}

// Android 12+: the reminder on its exact minute needs the person's
// «التنبيهات الدقيقة» permission (docs/native-app-plan.md §3); without it the
// system may deliver it a few minutes late.
export async function exactAlarm() {
  if (Platform.OS !== "android") return true;
  try { return (await Notifications.getExactAlarmPermissionsAsync()).granted; } catch { return true; }
}

export async function requestExactAlarm() {
  try { return (await Notifications.requestExactAlarmPermissionsAsync()).granted; } catch { return false; }
}

export const openSettings = () => Linking.openSettings().catch(() => {});

// The whole week again: everything Bakoor scheduled is replaced.
export async function replaceScheduled(items) {
  await prepare();
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const item of items) {
    await Notifications.scheduleNotificationAsync({
      identifier: item.id,
      content: {
        title: item.title,
        body: item.body,
        data: { id: item.id, kind: item.kind, prayer: item.prayer || null, date: item.date },
        sound: "default",
        ...(item.category ? { categoryIdentifier: item.category } : {}),
        ...(item.channel === "adhan" ? { priority: Notifications.AndroidNotificationPriority.HIGH } : {}),
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: item.at, channelId: item.channel },
    });
  }
}

export async function cancelAll() {
  try { await Notifications.cancelAllScheduledNotificationsAsync(); } catch { /* nothing scheduled */ }
}

// A tap on a notification or its «تم», also the one that opened the app.
export function onResponse(handler) {
  const take = (response) => {
    try { Notifications.clearLastNotificationResponse(); } catch { /* older module */ }
    handler(response);
  };
  try {
    const last = Notifications.getLastNotificationResponse();
    if (last) take(last);
  } catch { /* none */ }
  const subscription = Notifications.addNotificationResponseReceivedListener(take);
  return () => subscription.remove();
}

export const dismiss = (identifier) => Notifications.dismissNotificationAsync(identifier).catch(() => {});
