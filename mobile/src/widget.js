import { Platform } from "react-native";
import * as BakoorWidget from "../modules/bakoor-widget";

// The home-screen widget (letter X) through the local native module
// (modules/bakoor-widget, Android). The web preview keeps what would be
// shown on `globalThis.__bakoorWidget` instead. The person adds the widget
// from the launcher; with none on the home screen the data is only kept.
const web = Platform.OS === "web";

export const widgetSupported = Platform.OS === "android" || web;

export function showWidget(data) {
  if (web) { globalThis.__bakoorWidget = data; return; }
  try { BakoorWidget.update(data); } catch { /* the widget is an extra */ }
}

// Signing out: the widget forgets the account's day.
export function clearWidget() {
  if (web) { globalThis.__bakoorWidget = null; return; }
  try { BakoorWidget.clear(); } catch { /* nothing shown */ }
}
