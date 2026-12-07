import { Platform } from "react-native";
import { readFocusQuiet, writeFocusQuiet } from "@/lib/focusQuiet";
import * as Dnd from "../modules/bakoor-dnd";
import { storage } from "./prayerTimes";

// «عدم الإزعاج أثناء التركيز» (letter Y) through the local native module
// (modules/bakoor-dnd, Android). Off until the person turns it on in
// «حسابي»; Android then asks them, in its own settings screen, to let
// Bakoor change Do Not Disturb.
const store = {
  getItem: (key) => storage.getString(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};

export const quietSupported = Platform.OS === "android" && Dnd.isAvailable();
export const quietSetting = () => readFocusQuiet(store);
export const saveQuietSetting = (on) => writeFocusQuiet(store, on);

export function quietAccess() {
  try { return Boolean(Dnd.hasAccess()); } catch { return false; }
}
export function openQuietAccess() {
  try { return Boolean(Dnd.openAccessSettings()); } catch { return false; }
}

// On while the focus screen is open; returns whether it is on because of Bakoor.
export function startQuiet(untilMs) {
  if (!quietSupported || !quietSetting()) return false;
  try { return Boolean(Dnd.start(untilMs)); } catch { return false; }
}
export function stopQuiet() {
  if (!quietSupported) return;
  try { Dnd.stop(); } catch { /* the phone's alarm puts it back */ }
}
