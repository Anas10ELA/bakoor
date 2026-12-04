// The website's tokens (DESIGN.md, light theme), for the app's screens.
export const colors = {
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
};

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

// Soft card depth (DESIGN.md, Elevation): very light, no hard border.
export const shadow = {
  shadowColor: "#0b132b",
  shadowOpacity: 0.06,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
};
