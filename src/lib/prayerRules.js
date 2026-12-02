// Competitive batch C1 (2026-12-02), from the Fajr Calendar comparison:
// - offsets: minutes added to each calculated adhan so the day follows the
//   person's own mosque (our terms already say «اعتمد مسجدك»);
// - jumuah: on Friday the Dhuhr block becomes «صلاة الجمعة», starting `lead`
//   minutes before the adhan (going there) and ending 45 minutes after it;
// - ramadan: in Ramadan (Umm al-Qura calendar) the day gains «السحور» before
//   the imsak, «الإفطار» after Maghrib and «التراويح» after Isha.
// Kept like the Asr school: on the device (bakoor-prayer-rules-v1) and, once
// the field exists, on the account (UserPreference.prayer_rules).

export const PRAYER_RULES_KEY = "bakoor-prayer-rules-v1";
export const OFFSET_PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
export const OFFSET_LIMIT = 30;
export const JUMUAH_LEADS = [0, 15, 30, 45, 60];
export const JUMUAH_AFTER_ADHAN = 45;
export const RAMADAN_MODES = ["auto", "off"];
export const DEFAULT_RULES = Object.freeze({
  offsets: Object.freeze({ Fajr: 0, Dhuhr: 0, Asr: 0, Maghrib: 0, Isha: 0 }),
  jumuah: Object.freeze({ enabled: true, lead: 30 }),
  ramadan: "auto",
});

const clampOffset = (value) => {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, number)) : 0;
};

export function normalizeRules(raw) {
  const value = raw && typeof raw === "object" ? raw : {};
  const offsets = Object.fromEntries(OFFSET_PRAYERS.map((key) => [key, clampOffset(value.offsets?.[key])]));
  const lead = Number(value.jumuah?.lead);
  return {
    offsets,
    jumuah: { enabled: value.jumuah?.enabled !== false, lead: JUMUAH_LEADS.includes(lead) ? lead : DEFAULT_RULES.jumuah.lead },
    ramadan: RAMADAN_MODES.includes(value.ramadan) ? value.ramadan : "auto",
  };
}

export const hasOffsets = (rules) => OFFSET_PRAYERS.some((key) => (rules?.offsets?.[key] || 0) !== 0);

export function readPrayerRules(storage) {
  try { const value = storage?.getItem(PRAYER_RULES_KEY); return value ? normalizeRules(JSON.parse(value)) : null; } catch { return null; }
}
export function writePrayerRules(storage, rules) {
  try { storage?.setItem(PRAYER_RULES_KEY, JSON.stringify(normalizeRules(rules))); } catch { /* this visit only */ }
}

const pad = (value) => String(value).padStart(2, "0");
// "HH:MM" plus minutes, around the clock; anything else is left as it was.
export function shiftClock(clock, minutes) {
  const match = /^(\d{1,2}):(\d{2})/.exec(String(clock || ""));
  if (!match || !minutes) return clock;
  const total = (((Number(match[1]) * 60 + Number(match[2]) + minutes) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;
}

// The provider's times moved to the person's mosque; other keys untouched.
export function applyOffsets(timings, offsets) {
  if (!timings || !offsets) return timings;
  if (!OFFSET_PRAYERS.some((key) => offsets[key])) return timings;
  const next = { ...timings };
  for (const key of OFFSET_PRAYERS) if (offsets[key] && next[key]) next[key] = shiftClock(next[key], offsets[key]);
  return next;
}

const noonUtc = (iso) => new Date(`${iso}T12:00:00Z`);
export function isFriday(iso) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(iso || "")) && noonUtc(iso).getUTCDay() === 5;
}

// Ramadan by the Umm al-Qura calendar (the one the week strip shows).
export function isRamadan(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) return false;
  try {
    const month = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { month: "numeric", timeZone: "UTC" }).format(noonUtc(iso));
    return Number(month) === 9;
  } catch { return false; }
}

export const jumuahDay = (iso, rules) => Boolean(rules?.jumuah?.enabled && isFriday(iso));
export const ramadanDay = (iso, rules) => Boolean(rules && rules.ramadan !== "off" && isRamadan(iso));
