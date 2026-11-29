// «أرسل ملاحظة»: a note a signed-in person sends from the account tab to the
// app's operator (the Feedback entity; only the admin reads all of them).
// This module only shapes and checks the note; App.jsx sends it.
// (Not to be confused with lib/feedback.js, the haptics and chime.)

export const NOTE_CATEGORIES = ["bug", "idea", "other"];
export const NOTE_MAX = 1000;
export const NOTE_MIN = 3;

export function cleanNote(value) {
  // Keep line breaks (steps to reproduce), drop runs of blank lines and edges.
  return String(value || "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, NOTE_MAX);
}

// The record to create, or { error } when there is nothing to send.
export function notePayload({ message, category = "other", language = "ar", screen = "settings", version = "" } = {}) {
  const clean = cleanNote(message);
  if (Array.from(clean).length < NOTE_MIN) return { error: "noteTooShort" };
  return {
    record: {
      message: clean,
      category: NOTE_CATEGORIES.includes(category) ? category : "other",
      language: language === "en" ? "en" : "ar",
      screen: String(screen || "settings").slice(0, 40),
      ...(version ? { app_version: String(version).slice(0, 40) } : {}),
    },
  };
}

// Which message to show for a failed send.
export function noteErrorKey(issue) {
  if (issue?.code === "DEMO") return "noteDemoBody";
  if (issue?.code === "OFFLINE") return "noteOffline";
  return "noteError";
}
