// Wall-clock time in a chosen IANA time zone (the selected city's zone), not
// the device's. A person may plan for Cairo on a phone set to London, travel
// with an approved plan, or live through a DST change: every planning "now"
// is read in the plan's zone and every duration is measured between real
// instants. No imports, so pure modules and tests can share it.

const MINUTE = 60000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const formatters = new Map();

export function deviceTimeZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"; } catch { return "UTC"; }
}

function formatter(zone) {
  if (!formatters.has(zone)) {
    formatters.set(zone, new Intl.DateTimeFormat("en-US", {
      timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
    }));
  }
  return formatters.get(zone);
}

export function isValidTimeZone(zone) {
  if (typeof zone !== "string" || !zone.trim()) return false;
  try { formatter(zone); return true; } catch { return false; }
}

const toMs = (instant) => (typeof instant === "number" ? instant : Number(instant?.getTime?.() ?? instant));

// The calendar fields of an instant on the zone's wall clock.
export function zonedParts(instant, zone) {
  const ms = toMs(instant);
  const fields = {};
  for (const part of formatter(zone).formatToParts(new Date(ms))) {
    if (part.type !== "literal") fields[part.type] = Number(part.value);
  }
  return {
    year: fields.year, month: fields.month, day: fields.day,
    hour: fields.hour === 24 ? 0 : fields.hour, minute: fields.minute, second: fields.second,
    millisecond: ((ms % 1000) + 1000) % 1000,
  };
}

// Minutes the zone is ahead of UTC at an instant (Cairo in winter: 120).
export function zoneOffsetMinutes(instant, zone) {
  const ms = Math.floor(toMs(instant) / 1000) * 1000;
  const p = zonedParts(ms, zone);
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - ms) / MINUTE);
}

export function zonedDate(instant, zone) {
  const p = zonedParts(instant, zone);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

function dateUtc(date) {
  const [year, month, day] = String(date).split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

// The instant of a wall-clock minute on a date's axis in a zone (minute 1500
// is 01:00 the next morning). A time that does not exist (skipped by a DST
// change) moves forward by the size of the gap; a time that happens twice
// (the repeated hour) is its first occurrence.
export function zonedInstant(date, minute, zone) {
  const wall = dateUtc(date) + Math.round(Number(minute) * MINUTE);
  const offsets = new Set([-DAY, 0, DAY].map((shift) => zoneOffsetMinutes(wall + shift, zone)));
  const matches = [...offsets].map((offset) => wall - offset * MINUTE).filter((candidate) => wall - zoneOffsetMinutes(candidate, zone) * MINUTE === candidate);
  if (matches.length) return Math.min(...matches);
  return wall - zoneOffsetMinutes(wall - DAY, zone) * MINUTE;
}

// An instant as a wall-clock minute on a date's axis in a zone (the next
// morning's 01:00 is 1500, the previous evening's 23:00 is -60).
export function wallMinuteOnAxis(instant, date, zone) {
  const ms = toMs(instant);
  return Math.round((ms + zoneOffsetMinutes(ms, zone) * MINUTE - dateUtc(date)) / MINUTE);
}

// Real minutes between two wall-clock minutes of one plan date. On the night
// the clocks go forward, 01:00 to 05:00 is 3 hours, not 4.
export function realMinutesBetween(date, fromMinute, toMinute, zone) {
  if (!isValidTimeZone(zone)) return toMinute - fromMinute;
  return Math.round((zonedInstant(date, toMinute, zone) - zonedInstant(date, fromMinute, zone)) / MINUTE);
}

// The first instant in (from, to] where the offset differs from the offset at
// `from`, to the minute.
function findTransition(from, to, zone) {
  const before = zoneOffsetMinutes(from, zone);
  let low = from;
  let high = to;
  while (high - low > MINUTE) {
    const middle = low + Math.max(MINUTE, Math.floor((high - low) / 2 / MINUTE) * MINUTE);
    if (middle >= high) break;
    if (zoneOffsetMinutes(middle, zone) === before) low = middle;
    else high = middle;
  }
  // Zones change on whole minutes.
  const whole = Math.floor(high / MINUTE) * MINUTE;
  return whole > low && zoneOffsetMinutes(whole, zone) !== before ? whole : high;
}

// Clock changes inside a plan date's axis (0 to 1800, 06:00 the next morning).
// Each has the wall minute where it happens (in the old offset) and the shift
// in minutes: +60 skips [atMinute, atMinute + 60), -60 repeats the hour
// before atMinute.
export function clockChanges(date, zone, fromMinute = 0, toMinute = 1800) {
  if (!isValidTimeZone(zone)) return [];
  // Start two hours early: a change exactly at the first minute (Cairo's
  // clocks jump from 00:00 to 01:00) makes that minute itself not exist.
  const start = zonedInstant(date, fromMinute, zone) - 2 * HOUR;
  const end = zonedInstant(date, toMinute, zone);
  const base = dateUtc(date);
  const changes = [];
  let cursor = start;
  let offset = zoneOffsetMinutes(cursor, zone);
  while (cursor < end) {
    const next = Math.min(end, cursor + 30 * MINUTE);
    const nextOffset = zoneOffsetMinutes(next, zone);
    if (nextOffset !== offset) {
      const at = findTransition(cursor, next, zone);
      changes.push({ atMinute: Math.round((at + offset * MINUTE - base) / MINUTE), shift: nextOffset - offset, instant: at });
      offset = nextOffset;
    }
    cursor = next;
  }
  return changes.filter((change) => change.atMinute >= fromMinute && change.atMinute <= toMinute);
}

// Wall minutes a plan date cannot use because the clock skips them.
export function skippedRanges(date, zone, fromMinute = 0, toMinute = 1800) {
  return clockChanges(date, zone, fromMinute, toMinute)
    .filter((change) => change.shift > 0)
    .map((change) => ({ start: change.atMinute, end: change.atMinute + change.shift }));
}

// The minute of the day on the plan axis. It never runs backwards: during the
// second pass of a repeated hour it waits at the minute where the clock went
// back, so a block that already ended does not come back.
function axisMinuteOf(ms, zone, parts) {
  const wall = parts.hour * 60 + parts.minute + (parts.second + parts.millisecond / 1000) / 60;
  const earlier = ms - 3 * HOUR;
  const offsetNow = zoneOffsetMinutes(ms, zone);
  const offsetBefore = zoneOffsetMinutes(earlier, zone);
  if (offsetBefore <= offsetNow) return wall;
  const at = findTransition(earlier, ms, zone);
  const repeat = offsetBefore - offsetNow;
  if (ms >= at + repeat * MINUTE) return wall;
  const p = zonedParts(at, zone);
  if (p.year !== parts.year || p.month !== parts.month || p.day !== parts.day) return wall;
  return p.hour * 60 + p.minute + repeat;
}

// A Date-like view of an instant on a zone's wall clock. getHours() and the
// other field getters read the zone; getTime()/valueOf() stay the real
// instant, so elapsed-time arithmetic is unchanged. An invalid zone falls
// back to a plain Date on the device clock.
export function zonedClock(instant = Date.now(), zone = deviceTimeZone()) {
  const ms = toMs(instant);
  if (!isValidTimeZone(zone)) return new Date(ms);
  const p = zonedParts(ms, zone);
  const real = new Date(ms);
  const view = {
    timeZone: zone,
    axisMinute: axisMinuteOf(ms, zone, p),
    getFullYear: () => p.year,
    getMonth: () => p.month - 1,
    getDate: () => p.day,
    getDay: () => new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(),
    getHours: () => p.hour,
    getMinutes: () => p.minute,
    getSeconds: () => p.second,
    getMilliseconds: () => p.millisecond,
    getTime: () => ms,
    valueOf: () => ms,
    toISOString: () => real.toISOString(),
    toJSON: () => real.toJSON(),
    toLocaleTimeString: (locale, options = {}) => real.toLocaleTimeString(locale, { ...options, timeZone: zone }),
    toLocaleDateString: (locale, options = {}) => real.toLocaleDateString(locale, { ...options, timeZone: zone }),
    toLocaleString: (locale, options = {}) => real.toLocaleString(locale, { ...options, timeZone: zone }),
    [Symbol.toPrimitive]: (hint) => (hint === "string" ? real.toString() : ms),
  };
  return view;
}

// The minute of the day on a clock (plain Date or zoned view), preferring the
// monotonic axis minute when the view has one.
export function clockMinuteOf(now) {
  if (Number.isFinite(now?.axisMinute)) return now.axisMinute;
  return now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
}

// How far a zone is ahead of another at an instant, in minutes (Cairo vs
// London in winter: 120).
export function zoneDifferenceMinutes(instant, zone, otherZone = deviceTimeZone()) {
  if (!isValidTimeZone(zone) || !isValidTimeZone(otherZone)) return 0;
  return zoneOffsetMinutes(instant, zone) - zoneOffsetMinutes(instant, otherZone);
}

// "+2", "-5:30", "+0" for a difference in minutes.
export function formatZoneDifference(minutes) {
  const sign = minutes < 0 ? "-" : "+";
  const absolute = Math.abs(Math.round(minutes));
  const hours = Math.floor(absolute / 60);
  const rest = absolute % 60;
  return `${sign}${hours}${rest ? `:${String(rest).padStart(2, "0")}` : ""}`;
}

// The zone plans are made in: the selected city's zone as reported by the
// prayer provider, else the zone remembered for that city, else the saved
// profile zone, else the device's.
export function resolvePlanZone(...candidates) {
  return candidates.find((zone) => isValidTimeZone(zone)) || deviceTimeZone();
}
