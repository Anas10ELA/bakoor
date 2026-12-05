import * as Haptics from "expo-haptics";
import { FEEDBACK_KEY, readFeedbackSettings, writeFeedbackSettings } from "@/lib/feedback";
import { storage } from "./prayerTimes";

// Felt feedback for finished actions (the website's feedback(), with the
// phone's own haptics instead of navigator.vibrate). Every moment also has
// a visual, so nothing is carried by the vibration alone. On by default;
// «الاهتزاز عند الإنجاز» in «حسابي» turns it off (kept on the phone, under
// the website's key).
const store = {
  getItem: (key) => storage.getString(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};

export const feedbackSettings = () => readFeedbackSettings(store);
export const saveFeedbackSettings = (settings) => writeFeedbackSettings(settings, store);
export { FEEDBACK_KEY };

const MOMENTS = {
  tap: () => Haptics.selectionAsync(),
  lift: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium),
  success: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  prayerDone: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  allPrayers: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  reject: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning),
};

export function feedback(name) {
  try {
    if (!feedbackSettings().haptics) return;
    MOMENTS[name]?.()?.catch?.(() => {});
  } catch { /* haptics are optional */ }
}
