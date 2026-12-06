// «أرسل ملاحظة»: a note a signed-in person sends from the account tab to the
// app's operator (the Feedback entity; only the admin reads all of them).
// This module only shapes and checks the note; App.jsx sends it.
// (Not to be confused with lib/feedback.js, the haptics and chime.)

export const NOTE_CATEGORIES = ["bug", "idea", "other"];
export const NOTE_MAX = 1000;
export const NOTE_MIN = 3;
// «احذف حسابي» is a note on this screen (the website's AccountDeleteSheet and
// the phone app's DeleteAccountSheet send the same request).
export const ACCOUNT_DELETE_SCREEN = "account-delete";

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
// `attachment` (AUDIT.md A-07): the recent errors the person chose to attach;
// appended after their words, cut to fit NOTE_MAX, never cutting their words.
export const NOTE_ATTACHMENT_HEADER = "--- recent errors on this device ---";

export function notePayload({ message, category = "other", language = "ar", screen = "settings", version = "", attachment = "" } = {}) {
  const clean = cleanNote(message);
  if (Array.from(clean).length < NOTE_MIN) return { error: "noteTooShort" };
  const extra = String(attachment || "").trim();
  const room = NOTE_MAX - Array.from(clean).length - NOTE_ATTACHMENT_HEADER.length - 3;
  const body = extra && room > 20 ? `${clean}\n\n${NOTE_ATTACHMENT_HEADER}\n${Array.from(extra).slice(0, room).join("")}` : clean;
  return {
    record: {
      message: body,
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
