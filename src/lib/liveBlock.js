// The live block in the phone's notification shade (letter J): the rest of
// today's approved path cut into back-to-back segments, each shown with a
// countdown to its end. Free time between blocks is its own segment («فسحة
// في يومك»), never a blank (DESIGN.md, Layout). The phone swaps segments at
// their boundaries by itself, so this list is all it needs. No browser APIs.
import { t } from "./i18n.js";
import { dateAtMinute } from "./reminders.js";
import { clockIn } from "./timeWheel.js";

export const LIVE_SETTING_KEY = "bakoor-live-countdown";
const MIN_GAP_MS = 60 * 1000;

export function readLiveSetting(storage) {
  try { return storage?.getItem(LIVE_SETTING_KEY) !== "off"; } catch { return true; }
}
export function writeLiveSetting(storage, on) {
  try { storage?.setItem(LIVE_SETTING_KEY, on ? "on" : "off"); } catch { /* this visit only */ }
}

// Segments from `now` to the last open block: { id, kind, title, text,
// start, end } (start/end in ms). Done blocks drop out (their time becomes
// free time); overlapping blocks are cut so segments never overlap.
export function liveSegments({ schedule = [], completedIds = new Set(), planDate, zone = null, now = Date.now(), language = "ar" }) {
  const nowMs = now instanceof Date ? now.getTime() : now;
  const blocks = schedule
    .filter((block) => !completedIds.has(block.id) && Number.isFinite(block.start) && Number.isFinite(block.end) && block.end > block.start)
    .map((block) => ({ block, start: dateAtMinute(planDate, block.start, zone).getTime(), end: dateAtMinute(planDate, block.end, zone).getTime() }))
    .filter((item) => item.end > nowMs)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const placed = [];
  let cursor = null;
  for (const item of blocks) {
    const start = cursor === null ? item.start : Math.max(item.start, cursor);
    if (item.end <= start) continue;
    placed.push({ ...item, start });
    cursor = item.end;
  }

  const segments = [];
  let previousEnd = nowMs;
  placed.forEach((item, index) => {
    const next = placed[index + 1] || null;
    if (item.start - previousEnd >= MIN_GAP_MS) {
      segments.push({
        id: `gap-${item.block.id}`,
        kind: "gap",
        title: t(language, "liveGapTitle"),
        text: t(language, "liveNextAt", { title: item.block.title, time: clockIn(item.block.start, language) }),
        start: previousEnd,
        end: item.start,
      });
    }
    segments.push({
      id: item.block.id,
      kind: item.block.kind || "task",
      title: item.block.title,
      text: next
        ? t(language, "liveUntilNext", { time: clockIn(item.block.end, language), title: next.block.title })
        : t(language, "liveUntil", { time: clockIn(item.block.end, language) }),
      start: Math.max(item.start, nowMs),
      end: item.end,
    });
    previousEnd = item.end;
  });
  return segments;
}

// The segment shown at `now`, or null when the day's path is over.
export function liveSegmentAt(segments, now = Date.now()) {
  const nowMs = now instanceof Date ? now.getTime() : now;
  return segments.find((segment) => segment.start <= nowMs && nowMs < segment.end) || null;
}
