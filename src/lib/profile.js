// The person on the account tab: their name, their avatar and how they are
// greeted. The avatar is one of Bakoor's own (no upload yet; a photo can be
// added to the same picker later) or the first letter of the name.

// Avatars in Bakoor's colours (no violet, see DESIGN.md). `icon` names a
// lucide icon drawn by the Avatar component.
export const AVATARS = [
  { key: "initial", icon: null, background: "linear-gradient(160deg, #1c2541, #0b132b)", color: "#ffc857" },
  { key: "dawn", icon: "Sunrise", background: "linear-gradient(180deg, #28345c 0%, #ba7c14 100%)", color: "#ffe0a0" },
  { key: "crescent", icon: "Moon", background: "linear-gradient(160deg, #1c2541, #0b132b)", color: "#ffc857" },
  { key: "star", icon: "Star", background: "linear-gradient(160deg, #ffd67d, #ffc857)", color: "#0b132b" },
  { key: "book", icon: "BookOpen", background: "linear-gradient(160deg, #1f7a59, #176b4d)", color: "#f6f8f4" },
  { key: "sprout", icon: "Sprout", background: "linear-gradient(160deg, #e4f1eb, #c9e4d6)", color: "#166448" },
  { key: "mountain", icon: "Mountain", background: "linear-gradient(160deg, #2f7190, #1d4f66)", color: "#f9eed7" },
  { key: "cup", icon: "Coffee", background: "linear-gradient(160deg, #a55460, #7e3c46)", color: "#fbf1db" },
];
export const DEFAULT_AVATAR = "initial";

export function avatarFor(key) {
  return AVATARS.find((avatar) => avatar.key === key) || AVATARS[0];
}

// The name to show: the one chosen in the app, else the account's name, else
// the part of the e-mail before "@" (an account created without a name
// stores its e-mail as the name, which must never be shown as one).
export function profileName({ isDemo = false, preference = null, user = null, guest = "" }) {
  // A demo has no account: its own sample name («مستخدم بكور») reads as the
  // guest, but a name typed in the demo is shown, so the feature can be tried.
  if (isDemo) {
    const own = String(preference?.display_name || "").trim();
    return own && own !== "مستخدم بكور" && !own.includes("@") ? own : guest;
  }
  const pick = [preference?.display_name, user?.full_name, user?.name, user?.email]
    .map((value) => String(value || "").trim())
    .find(Boolean) || "";
  const name = pick.includes("@") ? pick.split("@")[0] : pick;
  return name.replace(/[._-]+/g, " ").trim() || guest;
}

export function profileInitial(name) {
  return Array.from(String(name || "").trim())[0]?.toUpperCase() || "ب";
}

export const NAME_MAX = 40;
export function cleanName(value) {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
}

// «أهلاً بك» on the first day with Bakoor, «مرحباً بعودتك» after that. The
// account's creation date decides; without it (a demo), the first time this
// device shows the card.
export const WELCOMED_KEY = "bakoor-welcomed-v1";
export function greetingKey({ createdDate = null, now = Date.now(), seenBefore = false }) {
  const created = createdDate ? Date.parse(createdDate) : NaN;
  if (Number.isFinite(created)) return now - created < 24 * 3600 * 1000 ? "welcomeFirst" : "welcomeBack";
  return seenBefore ? "welcomeBack" : "welcomeFirst";
}

export function readSeen(storage, scope) {
  try { return Boolean(JSON.parse(storage?.getItem(WELCOMED_KEY) || "{}")[scope]); } catch { return false; }
}
export function markSeen(storage, scope) {
  try {
    const seen = JSON.parse(storage?.getItem(WELCOMED_KEY) || "{}");
    if (seen[scope]) return;
    storage?.setItem(WELCOMED_KEY, JSON.stringify({ ...seen, [scope]: true }));
  } catch { /* greeted again next time */ }
}

// The three numbers on the profile card (the website's profileStats): today's
// prayers marked in the approved path (null before a path is approved), the
// week's habit rate (null with nothing expected) and days since the account
// was made (null without its date).
export function profileStats({ schedule = null, completedIds = new Set(), week = null, createdDate = null, now = Date.now() }) {
  const prayers = (schedule || []).filter((block) => /^prayer-(Fajr|Dhuhr|Asr|Maghrib|Isha)$/.test(block.id));
  const created = createdDate ? Date.parse(createdDate) : NaN;
  return {
    prayersDone: schedule ? prayers.filter((block) => completedIds.has(block.id)).length : null,
    prayersTotal: prayers.length || 5,
    habitRate: week?.expected ? week.rate : null,
    days: Number.isFinite(created) ? Math.max(1, Math.floor((now - created) / 86400000) + 1) : null,
  };
}
