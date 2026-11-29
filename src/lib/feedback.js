// Felt and heard feedback for finished actions. Vibration works on Android
// browsers (Chrome, Edge); iPhone Safari has no vibration API, so nothing
// here may carry information on its own: every moment also has a visual.
// Both are per-device preferences, on by default, switchable in Settings.

export const FEEDBACK_KEY = "bakoor-feedback-v1";

export const PATTERNS = {
  tap: 8,
  success: 10,
  prayerDone: [12, 40, 18],
  allPrayers: [15, 60, 15, 60, 25],
  reject: [8, 30, 8],
};

// Which moments also play the soft chime.
const CHIME = { prayerDone: [660, 0.18], allPrayers: [660, 0.32] };

export const PRAYER_IDS = ["prayer-Fajr", "prayer-Dhuhr", "prayer-Asr", "prayer-Maghrib", "prayer-Isha"];

function storageOrNull() {
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

export function readFeedbackSettings(storage = storageOrNull()) {
  try {
    const saved = JSON.parse(storage?.getItem(FEEDBACK_KEY) || "null");
    return { haptics: saved?.haptics !== false, sound: saved?.sound !== false };
  } catch {
    return { haptics: true, sound: true };
  }
}

export function writeFeedbackSettings(settings, storage = storageOrNull()) {
  try { storage?.setItem(FEEDBACK_KEY, JSON.stringify({ haptics: Boolean(settings.haptics), sound: Boolean(settings.sound) })); } catch { /* kept for this visit */ }
}

export function canVibrate(nav = typeof navigator === "undefined" ? null : navigator) {
  return typeof nav?.vibrate === "function";
}

// The moment for completing a block: a prayer, the last of the five
// prayers, or anything else. `completedIds` already includes this block.
export function completionMoment(blockId, completedIds, prayerIdsInPlan = PRAYER_IDS) {
  if (!String(blockId).startsWith("prayer-")) return "success";
  const all = prayerIdsInPlan.length > 0 && prayerIdsInPlan.every((id) => completedIds.has(id));
  return all ? "allPrayers" : "prayerDone";
}

let audio = null;
function audioContext() {
  const Context = typeof window === "undefined" ? null : window.AudioContext || window.webkitAudioContext;
  if (!Context) return null;
  audio = audio || new Context();
  if (audio.state === "suspended") audio.resume().catch(() => {});
  return audio;
}

// Browsers allow sound only after a touch, and building the audio engine at
// the moment of a completion delays the chime; the first touch anywhere in
// the app prepares it (silently) so the chime starts with the tap.
export function prewarmFeedback(target = typeof window === "undefined" ? null : window) {
  if (!target?.addEventListener) return () => {};
  const warm = () => {
    try { if (readFeedbackSettings().sound) audioContext(); } catch { /* sound is optional */ }
  };
  target.addEventListener("pointerdown", warm, { once: true, passive: true });
  return () => target.removeEventListener("pointerdown", warm);
}

function chime([frequency, seconds]) {
  try {
    if (!audioContext()) return;
    const start = audio.currentTime;
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.type = "sine";
    tone.frequency.setValueAtTime(frequency, start);
    tone.frequency.exponentialRampToValueAtTime(frequency * 1.5, start + seconds);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    tone.connect(gain).connect(audio.destination);
    tone.start(start);
    tone.stop(start + seconds + 0.02);
  } catch { /* sound is optional */ }
}

// Plays the moment; returns what was actually done (for tests and logs).
export function feedback(name, { nav = typeof navigator === "undefined" ? null : navigator, settings = readFeedbackSettings(), playSound = chime } = {}) {
  const done = { vibrated: false, chimed: false };
  const pattern = PATTERNS[name];
  if (pattern === undefined) return done;
  if (settings.haptics && canVibrate(nav)) {
    try { done.vibrated = nav.vibrate(pattern) !== false; } catch { /* refused */ }
  }
  if (settings.sound && CHIME[name]) {
    playSound(CHIME[name]);
    done.chimed = true;
  }
  return done;
}
