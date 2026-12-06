import { useEffect, useState } from "react";
import { AppState, Appearance } from "react-native";
import * as SystemUI from "expo-system-ui";
import { resolveTheme, themePreference } from "@/lib/themeChoice";
import { storage } from "./prayerTimes";
import { applyTheme, colors, themeName } from "./theme";

// Day or night (letter T), chosen like on the website: «تلقائي بحسب الوقت»
// (the default), «نهاري», «ليلي», or «مثل جهازي». Kept on this phone, like
// the website keeps it in the browser. The theme is worked out again when
// the app comes back to the front and when the phone's dark mode changes,
// never on a timer: App.js redraws the tree when it changes, and that must
// not close a sheet someone is typing in at 6 PM.
const KEY = "bakoor-theme-v1";
let preference = themePreference(storage.getString(KEY));
const listeners = new Set();

const resolved = () => resolveTheme(preference, { systemDark: Appearance.getColorScheme() === "dark" });

// The window behind the app (seen while the keyboard or a sheet moves)
// takes the theme's ground too, so night never flashes white.
function paint(name) {
  applyTheme(name);
  SystemUI.setBackgroundColorAsync(colors.canvas).catch(() => {});
}
paint(resolved());

function refresh() {
  const next = resolved();
  if (next === themeName()) return;
  paint(next);
  listeners.forEach((listener) => listener(next));
}

export const themeChoice = () => preference;

export function setThemeChoice(next) {
  preference = themePreference(next);
  storage.set(KEY, preference);
  listeners.forEach((listener) => listener(themeName()));
  refresh();
}

// The drawn theme ("day" or "night"), re-rendering when it changes.
export function useTheme() {
  const [value, setValue] = useState(themeName());
  useEffect(() => {
    const listener = () => setValue(themeName());
    listeners.add(listener);
    const appearance = Appearance.addChangeListener(refresh);
    const appState = AppState.addEventListener("change", (state) => { if (state === "active") refresh(); });
    return () => {
      listeners.delete(listener);
      appearance.remove();
      appState.remove();
    };
  }, []);
  return value;
}
