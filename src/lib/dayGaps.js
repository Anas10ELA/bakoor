// The day between the prayers, and the free time inside it.
//
// The day is split into five stations, each from one prayer to the next
// (Fajr→Dhuhr, Dhuhr→Asr, Asr→Maghrib, Maghrib→Isha, Isha→end of day).
// Busy time (every block, prayers included) is sorted once and merged, then
// clipped to each station; what is left, 15 minutes or more, is a free gap.
// Sorting is O(N log N); merging and clipping are one linear pass each.
//
// Minutes are on the day's single axis (see dayClock.js): a day that ends
// after midnight continues past 1440, so nothing here wraps.

export const STATION_ORDER = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
export const MIN_GAP_MINUTES = 15;
export const PILL_MIN_HEIGHT = 36;
export const PILL_MAX_HEIGHT = 88;

const finite = (value) => typeof value === "number" && Number.isFinite(value);

// Five stations from prayer start minutes ({ Fajr: 300, Dhuhr: 690, ... }).
// The last one runs to `dayEnd`. A station whose prayer time is missing
// (e.g. polar days, where a time can be unavailable) is left out, and one
// that would be empty or run backwards is dropped rather than guessed.
export function prayerStations(prayerMinutes, dayEnd) {
  const stations = [];
  STATION_ORDER.forEach((name, index) => {
    const start = prayerMinutes?.[name];
    const nextName = STATION_ORDER[index + 1];
    const end = nextName ? prayerMinutes?.[nextName] : dayEnd;
    if (!finite(start) || !finite(end) || end <= start) return;
    stations.push({ id: name, from: name, to: nextName || "end", start, end });
  });
  return stations;
}

// Prayer start minutes from a schedule's prayer blocks (ids "prayer-<Name>").
// The next morning's Fajr ("prayer-Fajr-next") is not a station start.
export function prayerMinutesFromSchedule(schedule) {
  const result = {};
  for (const block of schedule || []) {
    const match = /^prayer-([A-Za-z]+)$/.exec(block?.id || "");
    if (match && STATION_ORDER.includes(match[1]) && finite(block.start)) result[match[1]] = block.start;
  }
  return result;
}

// Sorted, non-overlapping busy intervals. Blocks that overlap or touch are
// joined into one (two tasks at the same time count once).
export function mergeIntervals(blocks) {
  const intervals = [];
  for (const block of blocks || []) {
    if (finite(block?.start) && finite(block?.end) && block.end > block.start) intervals.push([block.start, block.end]);
  }
  intervals.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged = [];
  for (const [start, end] of intervals) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  return merged;
}

// Each station with its busy minutes and free gaps (>= minGap). A task that
// crosses a prayer is cut at the station's edges, so each part counts in its
// own station. `merged` is walked once across all stations (two pointers).
export function stationGaps(schedule, stations, { minGap = MIN_GAP_MINUTES } = {}) {
  const merged = mergeIntervals(schedule);
  const sorted = [...stations].sort((a, b) => a.start - b.start);
  let first = 0;
  return sorted.map((station) => {
    while (first < merged.length && merged[first][1] <= station.start) first += 1;
    const busy = [];
    for (let index = first; index < merged.length && merged[index][0] < station.end; index += 1) {
      busy.push([Math.max(merged[index][0], station.start), Math.min(merged[index][1], station.end)]);
    }
    const gaps = [];
    let cursor = station.start;
    for (const [start, end] of busy) {
      if (start - cursor >= minGap) gaps.push({ start: cursor, end: start, minutes: start - cursor, station: station.id });
      cursor = Math.max(cursor, end);
    }
    if (station.end - cursor >= minGap) gaps.push({ start: cursor, end: station.end, minutes: station.end - cursor, station: station.id });
    const busyMinutes = busy.reduce((sum, [start, end]) => sum + (end - start), 0);
    return { ...station, minutes: station.end - station.start, busyMinutes, busy, gaps };
  });
}

// Busy and free share of the time inside the stations, in whole percent
// that add up to 100 (an empty day is 0% busy). Free counts every unbooked
// minute, also slivers under 15 minutes, so the two always sum to the day.
export function dayCapacity(stationsWithGaps) {
  const total = stationsWithGaps.reduce((sum, station) => sum + station.minutes, 0);
  const busy = stationsWithGaps.reduce((sum, station) => sum + station.busyMinutes, 0);
  const free = total - busy;
  const gapMinutes = stationsWithGaps.reduce((sum, station) => sum + station.gaps.reduce((inner, gap) => inner + gap.minutes, 0), 0);
  const busyPercent = total ? Math.round((busy / total) * 100) : 0;
  return { totalMinutes: total, busyMinutes: busy, freeMinutes: free, gapMinutes, busyPercent, freePercent: total ? 100 - busyPercent : 0 };
}

// Height of a free-time pill, in dp: grows with the log of the minutes so a
// long empty stretch stays short on screen, and never drops below a
// comfortable thumb target. 15 min → 36, 2 h → 81.7, 4 h and more → 88.
export function gapPillHeight(minutes) {
  if (!finite(minutes) || minutes <= 0) return PILL_MIN_HEIGHT;
  return Math.min(PILL_MAX_HEIGHT, Math.max(PILL_MIN_HEIGHT, PILL_MIN_HEIGHT + 22 * Math.log(minutes / MIN_GAP_MINUTES)));
}

// The pill's slot on the 8pt grid (pill + 8 gutter): the log height above,
// rounded to 8, never under 48 (a 40 pill with a full 48 touch area) and
// never over 96. 15 min → 48, 2 h → 88, 4 h and more → 96.
export function gapSlotHeight(minutes) {
  return Math.min(96, Math.max(48, Math.round(gapPillHeight(minutes) / 8) * 8 + 8));
}

// Everything the timeline needs in one call.
export function dayGapModel(schedule, { dayEnd, prayerMinutes = prayerMinutesFromSchedule(schedule), minGap = MIN_GAP_MINUTES } = {}) {
  const stations = stationGaps(schedule, prayerStations(prayerMinutes, dayEnd), { minGap });
  return { stations, capacity: dayCapacity(stations) };
}

// "ساعتان", "3 ساعات و15 د", "45 د" / "2 hr 15 min": how long a free stretch is,
// in words a glance can read (Arabic uses the dual and plural forms).
export function freeDurationText(minutes, language = "ar") {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  if (language !== "ar") return [hours ? `${hours} hr` : "", rest || !hours ? `${rest} min` : ""].filter(Boolean).join(" ");
  const hourText = hours === 0 ? "" : hours === 1 ? "ساعة" : hours === 2 ? "ساعتان" : hours <= 10 ? `${hours} ساعات` : `${hours} ساعة`;
  const minuteText = rest || !hours ? `${rest} د` : "";
  return hourText && minuteText ? `${hourText} و${minuteText}` : hourText || minuteText;
}

// The part of a gap still ahead: from `notBefore` (now, rounded up to 5
// minutes) when it falls inside the gap. Null when under the minimum.
export function usableGap(gap, notBefore = -Infinity, minGap = MIN_GAP_MINUTES) {
  const from = notBefore > gap.start ? Math.ceil(notBefore / 5) * 5 : gap.start;
  if (gap.end - from < minGap) return null;
  return { ...gap, start: from, minutes: gap.end - from };
}

// Durations offered when filling a gap: common lengths that fit, plus the
// whole gap; at most five choices.
export function gapDurations(minutes) {
  const fits = [15, 30, 45, 60, 90, 120].filter((value) => value < minutes);
  return [...fits.slice(-4), minutes];
}
