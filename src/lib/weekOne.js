// Launch L2: «كيف كان أسبوعك الأول؟» — once, from the 7th day of an account
// (until day 30), three taps and an optional line, sent as a feedback note
// (screen "week-one"). Answered or closed, it is not asked again on this device.
import { notePayload } from "./feedbackNote.js";

export const WEEK_ONE_SCREEN = "week-one";
export const WEEK_ONE_CHOICES = ["helpful", "okay", "notForMe"];
export const weekOneKey = (userId) => `bakoor-week-one-v1:${userId}`;
const DAY = 24 * 60 * 60 * 1000;

export function askWeekOne({ createdDate, now = new Date(), storage, userId, isDemo = false } = {}) {
  if (isDemo || !userId || !createdDate) return false;
  const created = Date.parse(createdDate);
  if (!Number.isFinite(created)) return false;
  const days = (now.getTime() - created) / DAY;
  if (days < 7 || days > 30) return false;
  try { return !storage?.getItem(weekOneKey(userId)); } catch { return false; }
}

export function closeWeekOne(storage, userId, value = "closed") {
  try { storage?.setItem(weekOneKey(userId), value); } catch { /* asked again next visit */ }
}

// The note: the choice in words, then the person's own line if any.
export function weekOneRecord({ choice, label, note = "", language = "ar" }) {
  if (!WEEK_ONE_CHOICES.includes(choice)) return null;
  const extra = String(note || "").trim();
  return notePayload({ message: `${label}${extra ? `\n${extra}` : ""}`, category: choice === "notForMe" ? "bug" : choice === "helpful" ? "idea" : "other", language, screen: WEEK_ONE_SCREEN }).record || null;
}
