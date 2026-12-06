// Which theme to draw (letter T), as the website decides it (App.jsx,
// resolveTheme): "auto" is night from 6 PM to 5 AM, "system" follows the
// device's dark mode, "day" and "night" are fixed. Pure, so it is tested.
export const THEMES = ["auto", "day", "night", "system"];

export function themePreference(value) {
  return THEMES.includes(value) ? value : "auto";
}

export function resolveTheme(preference, { hour = new Date().getHours(), systemDark = false } = {}) {
  const choice = themePreference(preference);
  if (choice === "day" || choice === "night") return choice;
  if (choice === "system") return systemDark ? "night" : "day";
  return hour >= 18 || hour < 5 ? "night" : "day";
}
