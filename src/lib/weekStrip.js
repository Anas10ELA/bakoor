// The week strip at the top of the day: seven days, Gregorian or Hijri
// (Umm al-Qura), and under each day five dots for its prayers.

export const CALENDAR_KEY = "bakoor-calendar-v1";
export const PRAYER_WEEK_KEY = "bakoor-prayer-week-v1";
export const PRAYER_KEYS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
const KEEP_DAYS = 21;

const toDate = (iso) => {
  const [year, month, day] = String(iso).split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day, 12));
};
const toIso = (date) => date.toISOString().slice(0, 10);

// Arabic weeks start on Saturday (as in Egypt and the Gulf), English on Sunday.
export function weekStartsOn(language) {
  return language === "ar" ? 6 : 0;
}

// The seven dates of the week holding `today`.
export function weekDates(today, startsOn = 6) {
  const base = toDate(today);
  const back = (base.getUTCDay() - startsOn + 7) % 7;
  return Array.from({ length: 7 }, (_, index) => toIso(new Date(base.getTime() + (index - back) * 86400000)));
}

// Post-beta batch 1: past days open too, two weeks back, so what was
// forgotten can be put right (the phone keeps three weeks of plans and dots).
export const PAST_DAYS_OPEN = 14;
const shift = (iso, days) => toIso(new Date(toDate(iso).getTime() + days * 86400000));
export function canOpenDay(date, today, tomorrow) {
  return date === today || date === tomorrow || (date < today && date >= shift(today, -PAST_DAYS_OPEN));
}

// Seven days, `offset` pages from this week's (0 this week, -1 the seven
// days before). This week also shows tomorrow when tomorrow starts a new
// week, so every page moves by seven days from that one: no day is skipped.
export function stripDates(today, tomorrow, offset = 0, startsOn = 6) {
  const week = weekDates(today, startsOn);
  const current = week.includes(tomorrow) ? week : [...week.slice(1), tomorrow];
  return offset ? current.map((date) => shift(date, offset * 7)) : current;
}

// How far back the strip pages: to the page holding the earliest open day.
export function earliestWeekOffset(today, tomorrow, startsOn = 6) {
  const earliest = shift(today, -PAST_DAYS_OPEN);
  let offset = 0;
  while (stripDates(today, tomorrow, offset, startsOn)[0] > earliest) offset -= 1;
  return offset;
}

const locale = (language, calendar) => `${language === "ar" ? "ar" : "en"}-u-${calendar === "hijri" ? "ca-islamic-umalqura-" : ""}nu-latn`;

function parts(iso, language, calendar, options) {
  try {
    return new Intl.DateTimeFormat(locale(language, calendar), { ...options, timeZone: "UTC" }).formatToParts(toDate(iso));
  } catch {
    return new Intl.DateTimeFormat(locale(language, "gregorian"), { ...options, timeZone: "UTC" }).formatToParts(toDate(iso));
  }
}
const part = (list, type) => list.find((item) => item.type === type)?.value || "";

// Short Arabic weekday names that fit a narrow cell (Intl gives «السبت»).
const AR_SHORT = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

// What a day cell shows: a short weekday and the day of the month.
export function dayCell(iso, language = "ar", calendar = "gregorian") {
  return {
    weekday: language === "ar" ? AR_SHORT[toDate(iso).getUTCDay()] : part(parts(iso, language, calendar, { weekday: "short" }), "weekday"),
    day: part(parts(iso, language, calendar, { day: "numeric" }), "day"),
  };
}

// The strip's title: "نوفمبر 2026", or "نوفمبر – ديسمبر 2026" when the week
// crosses a month; in Hijri "جمادى الآخرة 1448".
export function monthTitle(dates, language = "ar", calendar = "gregorian") {
  const first = parts(dates[0], language, calendar, { month: "long", year: "numeric" });
  const last = parts(dates[dates.length - 1], language, calendar, { month: "long", year: "numeric" });
  const clean = (value) => value.replace(/\s*(هـ|AH)$/u, "").trim();
  const year = clean(part(last, "year"));
  const suffix = calendar === "hijri" ? (language === "ar" ? " هـ" : " AH") : "";
  const a = part(first, "month");
  const b = part(last, "month");
  if (a === b) return `${a} ${year}${suffix}`;
  const yearA = clean(part(first, "year"));
  return yearA === year ? `${a} – ${b} ${year}${suffix}` : `${a} ${yearA} – ${b} ${year}${suffix}`;
}

export function readCalendar(storage = typeof localStorage === "undefined" ? null : localStorage) {
  try { return storage?.getItem(CALENDAR_KEY) === "hijri" ? "hijri" : "gregorian"; } catch { return "gregorian"; }
}
export function writeCalendar(calendar, storage = typeof localStorage === "undefined" ? null : localStorage) {
  try { storage?.setItem(CALENDAR_KEY, calendar === "hijri" ? "hijri" : "gregorian"); } catch { /* this visit only */ }
}

// Which prayers were done on each day, kept on this device for three weeks
// (no times, no tasks): { "scope|2026-11-26": ["Fajr", "Dhuhr"] }.
function readWeekStore(storage) {
  try {
    const value = JSON.parse(storage?.getItem(PRAYER_WEEK_KEY) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch { return {}; }
}

export function recordPrayerDay(storage, scope, date, done) {
  if (!storage || !scope || !date) return;
  try {
    const store = readWeekStore(storage);
    store[`${scope}|${date}`] = PRAYER_KEYS.filter((key) => done.includes(key));
    const keep = Object.keys(store).sort((a, b) => b.split("|")[1].localeCompare(a.split("|")[1])).slice(0, KEEP_DAYS * 3);
    storage.setItem(PRAYER_WEEK_KEY, JSON.stringify(Object.fromEntries(keep.map((key) => [key, store[key]]))));
  } catch { /* the strip just shows fewer dots */ }
}

// Launch L2: days in a row, ending today (or yesterday while today is still
// going), with all five prayers marked done — from this device's store only.
export function fivePrayerStreak(storage, scope, today) {
  if (!storage || !scope || !today) return 0;
  const store = readWeekStore(storage);
  const full = (date) => Array.isArray(store[`${scope}|${date}`]) && store[`${scope}|${date}`].length === PRAYER_KEYS.length;
  const before = (iso) => { const day = new Date(`${iso}T12:00:00Z`); day.setUTCDate(day.getUTCDate() - 1); return day.toISOString().slice(0, 10); };
  let date = full(today) ? today : before(today);
  let count = 0;
  while (full(date) && count < 400) { count += 1; date = before(date); }
  return count;
}

export function prayerDay(storage, scope, date) {
  const value = readWeekStore(storage)[`${scope}|${date}`];
  return Array.isArray(value) ? value : null;
}

// The prayer names done in a day plan's snapshot (its own five, not the next
// morning's Fajr).
export function donePrayers(completedIds) {
  const ids = completedIds instanceof Set ? completedIds : new Set(completedIds || []);
  return PRAYER_KEYS.filter((key) => ids.has(`prayer-${key}`));
}
