// «عدم الإزعاج أثناء التركيز» (letter Y, phone app): while the focus screen
// is open, the phone's Do Not Disturb is on (priority only: alarms and what
// the person allows still come through), and it goes back as it was when
// focus closes. A setting of this phone, off until turned on. No browser APIs.
export const FOCUS_QUIET_KEY = "bakoor-focus-quiet";
const MINUTE = 60 * 1000;
// Past the block's planned length a little, so a short overrun stays quiet.
export const QUIET_GRACE_MS = 10 * MINUTE;
export const QUIET_MIN_MS = 15 * MINUTE;
export const QUIET_MAX_MS = 4 * 60 * MINUTE;

export function readFocusQuiet(storage) {
  try { return storage?.getItem(FOCUS_QUIET_KEY) === "on"; } catch { return false; }
}
export function writeFocusQuiet(storage, on) {
  try { storage?.setItem(FOCUS_QUIET_KEY, on ? "on" : "off"); } catch { /* this visit only */ }
}

// When the phone puts Do Not Disturb back by itself, even if Bakoor is
// closed mid-focus: the block's time left, a little grace, between 15
// minutes and 4 hours from now.
export function quietUntil({ durationMinutes, elapsedMs = 0, now = Date.now() }) {
  const nowMs = now instanceof Date ? now.getTime() : now;
  const planned = Number(durationMinutes) > 0 ? Number(durationMinutes) * MINUTE : 0;
  const left = planned - Math.max(0, Number(elapsedMs) || 0) + QUIET_GRACE_MS;
  return nowMs + Math.min(QUIET_MAX_MS, Math.max(QUIET_MIN_MS, left));
}
