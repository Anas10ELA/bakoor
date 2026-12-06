// The website's tokens (DESIGN.md), day and night (letter T). Night is the
// website's own night theme: graphite grounds, and sunrise gold takes over
// the accent role that indigo plays by day.
const day = {
  canvas: "#f9fafc",
  surface: "#ffffff",
  ink: "#192027",
  muted: "#56616b",
  hairline: "#d9dee4",
  indigo: "#28345c",
  indigoDeep: "#1c2541",
  indigoSoft: "#edf0f7",
  dawnAction: "#ffc857",
  dawnInk: "#0b132b",
  sun: "#ba7c14",
  gold: "#b9811f",
  goldSoft: "#f9eed7",
  goldText: "#8a5f14",
  prayer: "#956517",
  prayerSoft: "#fbf1db",
  blue: "#2f7190",
  blueSoft: "#e8f1f5",
  coral: "#a55460",
  coralSoft: "#f7e9eb",
  green: "#2e7d5b",
  greenSoft: "#e4f0ea",
  // Quieter surfaces the website draws from its own variables.
  rail: "#e4e8ed",
  track: "rgba(217,222,228,0.45)",
  scrim: "rgba(11,19,43,0.35)",
  wash: "rgba(255,255,255,0.7)",
  dateChip: "#f1ece2",
  faintDot: "rgba(11,19,43,0.25)",
  partial: "#e6c98c",
  adhkarEdge: "#d9c08f",
  goldEdge: "#e4cf9f",
  gapFill: "#fffaf0",
  // The toast: a dark panel by day, a raised graphite one at night.
  toast: "#0b132b",
  toastText: "#ffffff",
  toastError: "#ffd7dc",
  // Text on a green or gold fill (the website darkens it at night).
  onGreen: "#ffffff",
};

const night = {
  canvas: "#181a1e",
  surface: "#22252b",
  ink: "#f9fbff",
  muted: "#b9c0cc",
  hairline: "#454a55",
  indigo: "#ffcf6a",
  indigoDeep: "#ffe0a0",
  indigoSoft: "#332e23",
  dawnAction: "#ffc857",
  dawnInk: "#0b132b",
  sun: "#ffc857",
  gold: "#e4b04e",
  goldSoft: "#382e1a",
  goldText: "#e4b04e",
  prayer: "#f3c568",
  prayerSoft: "#352f22",
  blue: "#6bb5d2",
  blueSoft: "#18323d",
  coral: "#d78d97",
  coralSoft: "#382529",
  green: "#55b58d",
  greenSoft: "#173a2d",
  rail: "#353943",
  track: "rgba(69,74,85,0.6)",
  scrim: "rgba(0,0,0,0.55)",
  wash: "rgba(255,255,255,0.08)",
  dateChip: "#2c2f36",
  faintDot: "rgba(249,251,255,0.3)",
  partial: "#8a6d33",
  adhkarEdge: "#6e5a33",
  goldEdge: "#5c4a26",
  gapFill: "#26231d",
  toast: "#33373f",
  toastText: "#f9fbff",
  toastError: "#ffb3bd",
  onGreen: "#0b132b",
};

// The timeline's task tones (the website's time-identity.css): [line, soft].
const tones = {
  day: {
    devotion: ["#94651e", "#f5ecd9"],
    learning: ["#316f94", "#e5eff6"],
    work: ["#426878", "#e6eef1"],
    movement: ["#a1516b", "#f5e8ed"],
    daily: ["#31796f", "#e4f0ed"],
    rest: ["#68716d", "#e9edeb"],
  },
  night: {
    devotion: ["#d7af61", "#373022"],
    learning: ["#80b8dc", "#23333e"],
    work: ["#8eb6c4", "#26353a"],
    movement: ["#d491a6", "#3e2a32"],
    daily: ["#83beb3", "#233933"],
    rest: ["#a5b1aa", "#303632"],
  },
};

let current = "day";
export const themeName = () => current;
export const isNight = () => current === "night";
// Set by appearance.js; the tree is redrawn after (App.js keys it).
export function applyTheme(name) {
  current = name === "night" ? "night" : "day";
}

// Each colour is read when it is used, so it is always the current theme's.
// Style sheets are built per theme when first read (styleSheet in lang.js).
export const colors = Object.defineProperties({}, Object.fromEntries(
  Object.keys(day).map((key) => [key, { enumerable: true, get: () => (current === "night" ? night : day)[key] }]),
));
export const palettes = { day, night };
export const toneColors = (tone) => tones[current][tone] || null;

// IBM Plex Sans Arabic, embedded in the app (app.json, expo-font): one
// family per weight, because Android does not pick weights of a custom font.
export const fonts = {
  400: "IBMPlexSansArabic_400Regular",
  600: "IBMPlexSansArabic_600SemiBold",
  700: "IBMPlexSansArabic_700Bold",
};

// Type scale (DESIGN.md, Spacing & sizing): size / line height.
export const type = {
  meta: { fontSize: 12, lineHeight: 16 },
  body: { fontSize: 16, lineHeight: 24 },
  primary: { fontSize: 20, lineHeight: 28 },
  title: { fontSize: 24, lineHeight: 32 },
  display: { fontSize: 32, lineHeight: 40 },
};

export const radius = { control: 12, card: 16, dialog: 20, pill: 999 };

// Soft card depth (DESIGN.md, Elevation): very light, no hard border by
// day; at night a shadow barely shows, so it is deeper (the website's values).
export const shadow = Object.defineProperties({}, {
  shadowColor: { enumerable: true, get: () => (current === "night" ? "#000000" : "#0b132b") },
  shadowOpacity: { enumerable: true, get: () => (current === "night" ? 0.3 : 0.06) },
  shadowRadius: { enumerable: true, value: 12 },
  shadowOffset: { enumerable: true, value: { width: 0, height: 4 } },
  elevation: { enumerable: true, value: 2 },
});
