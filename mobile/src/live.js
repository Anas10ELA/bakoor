import { Platform } from "react-native";
import { t } from "@/lib/i18n";
import { readLiveSetting, writeLiveSetting } from "@/lib/liveBlock";
import * as BakoorLive from "../modules/bakoor-live";
import { storage } from "./prayerTimes";
import { lang } from "./lang";

// The live block (letter J) through the local native module
// (modules/bakoor-live, Android). The web preview keeps what would be shown
// on `globalThis.__bakoorLive` instead. On by default; «العدّ التنازلي في
// شريط الإشعارات» in «حسابي» turns it off (a setting of this phone).
const store = {
  getItem: (key) => storage.getString(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};
const web = Platform.OS === "web";

export const liveSupported = Platform.OS === "android" || web;
export const liveSetting = () => readLiveSetting(store);
export const saveLiveSetting = (on) => writeLiveSetting(store, on);

let shown = null;
export function showLive(segments) {
  const key = JSON.stringify(segments.map((item) => [item.id, item.end, item.title, item.text]));
  if (key === shown) return;
  shown = key;
  if (web) { globalThis.__bakoorLive = segments; return; }
  try {
    if (segments.length) BakoorLive.start(segments, t(lang(), "liveChannel"));
    else BakoorLive.stop();
  } catch { /* the countdown is an extra */ }
}

export function stopLive() {
  shown = null;
  if (web) { globalThis.__bakoorLive = []; return; }
  try { BakoorLive.stop(); } catch { /* nothing shown */ }
}
