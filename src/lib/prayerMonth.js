import { parsePrayerResponse, prayerRequestKey, prayerRequestOptions, usesCoordinates } from "./prayerData.js";

// The app's prayer times (docs/native-app-plan.md §3.1): one AlAdhan request
// per month, kept on the phone (MMKV), so opening the app reads today's times
// at once — no network and no calculation on the way to the first frame.
// Every day passes the same checks as the website's daily request
// (parsePrayerResponse), so both show the same times.
//
// `store` is MMKV's shape (react-native-mmkv 4): getString(key), set(key,
// value), and for pruning getAllKeys() and remove(key). Tests pass a fake.

export const PRAYER_MONTH_PREFIX = "bakoor-prayer-month-v1:";
// Fetch next month this many days before the current one ends.
export const NEXT_MONTH_LEAD_DAYS = 7;

const MONTH = /^(\d{4})-(\d{2})$/;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const monthOf = (iso) => (DATE.test(String(iso || "")) ? iso.slice(0, 7) : null);

export function daysInMonth(month) {
  const match = MONTH.exec(String(month || ""));
  if (!match) return 0;
  return new Date(Date.UTC(Number(match[1]), Number(match[2]), 0)).getUTCDate();
}

export function nextMonth(month) {
  const match = MONTH.exec(String(month || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const value = Number(match[2]);
  return value === 12 ? `${year + 1}-01` : `${year}-${String(value + 1).padStart(2, "0")}`;
}

// The same request the website builds for a day, keyed by month instead.
export const monthKey = (request, month) => `${PRAYER_MONTH_PREFIX}${prayerRequestKey({ ...request, date: month })}`;

export function calendarUrl(request, month) {
  const match = MONTH.exec(String(month || ""));
  if (!match) throw new Error("PRAYER_MONTH_INVALID");
  const coordinates = usesCoordinates(request);
  const params = coordinates
    ? new URLSearchParams({ latitude: String(request.latitude), longitude: String(request.longitude), method: String(request.method) })
    : new URLSearchParams({ city: String(request.city || "").trim(), country: String(request.country || "").trim(), method: String(request.method) });
  for (const [name, value] of Object.entries(prayerRequestOptions(request))) params.set(name, value);
  return `https://api.aladhan.com/v1/${coordinates ? "calendar" : "calendarByCity"}/${match[1]}/${Number(match[2])}?${params}`;
}

// Every day of the month, each checked like a daily answer; a missing,
// duplicated or mismatched day rejects the whole month (nothing half-kept).
export function parseMonth(payload, request, month) {
  const total = daysInMonth(month);
  if (payload?.code !== 200 || !Array.isArray(payload?.data) || !total) throw new Error("PRAYER_MONTH_MISMATCH");
  const days = {};
  for (const entry of payload.data) {
    const [dd, mm, yyyy] = String(entry?.date?.gregorian?.date || "").split("-");
    const iso = `${yyyy}-${mm}-${dd}`;
    if (monthOf(iso) !== month || days[iso]) throw new Error("PRAYER_MONTH_MISMATCH");
    days[iso] = parsePrayerResponse({ code: 200, data: entry }, { ...request, date: iso });
  }
  if (Object.keys(days).length !== total) throw new Error("PRAYER_MONTH_INCOMPLETE");
  return days;
}

export function writeMonth(store, request, month, payload, now = Date.now()) {
  const days = parseMonth(payload, request, month);
  try { store?.set(monthKey(request, month), JSON.stringify({ fetchedAt: now, days })); } catch { /* kept for this session */ }
  return days;
}

function readMonthRecord(store, request, month) {
  try {
    const record = JSON.parse(store?.getString(monthKey(request, month)) || "null");
    return record && typeof record.days === "object" && record.days ? record : null;
  } catch { return null; }
}

// Today's (or any day's) times straight from the phone; null if not kept.
export function readDay(store, request, iso) {
  const month = monthOf(iso);
  if (!month) return null;
  return readMonthRecord(store, request, month)?.days?.[iso] || null;
}

// The months to fetch now: this month if missing, and next month once this
// one is within NEXT_MONTH_LEAD_DAYS of its end (so a phone opened on the
// 25th, then offline for a week, still has the 1st).
export function missingMonths(store, request, today) {
  const month = monthOf(today);
  if (!month) return [];
  const wanted = [month];
  if (Number(today.slice(8, 10)) > daysInMonth(month) - NEXT_MONTH_LEAD_DAYS) wanted.push(nextMonth(month));
  return wanted.filter((item) => !readMonthRecord(store, request, item));
}

// Drop months before the previous one, and months of other places or
// settings, so the store stays a few kilobytes.
export function pruneMonths(store, request, today) {
  const remove = typeof store?.remove === "function" ? (key) => store.remove(key) : typeof store?.delete === "function" ? (key) => store.delete(key) : null;
  if (typeof store?.getAllKeys !== "function" || !remove) return 0;
  const month = monthOf(today);
  if (!month) return 0;
  const [year, value] = month.split("-").map(Number);
  const previous = value === 1 ? `${year - 1}-12` : `${year}-${String(value - 1).padStart(2, "0")}`;
  const keep = new Set([previous, month, nextMonth(month)].map((item) => monthKey(request, item)));
  let removed = 0;
  for (const key of store.getAllKeys()) {
    if (key.startsWith(PRAYER_MONTH_PREFIX) && !keep.has(key)) { remove(key); removed += 1; }
  }
  return removed;
}
