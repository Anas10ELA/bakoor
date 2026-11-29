// Expand short reservations for readable labels, using the same map for dragging.
// `gaps` (free stretches, each { start, end, height }) are drawn at their own
// height instead of minute by minute, so a long empty stretch becomes a short
// pill (see dayGaps.js) while the map stays continuous for dragging.
// `compact(block)` may return a fixed row height for a block (prayers drawn
// as a slim line); such a row is not stretched to its minutes.
// 8pt grid (see DESIGN.md, Spacing): every slot on the timeline is a
// multiple of 8 and holds its item plus an 8px gutter (4 above, 4 below).
export const GRID = 8;
export const snap8 = (value) => Math.ceil(value / GRID) * GRID;
// A prayer/adhkar row: 40 visible + 8 gutter = 48, so its check button's
// touch area can be the full 48 without reaching a neighbour's.
export const COMPACT_ROW_HEIGHT = 48;
// Space kept between any two items on the timeline (half above, half below).
export const ROW_GUTTER = 8;
export const isCompactBlock = (block) => block?.kind === "prayer" || block?.kind === "adhkar";

// Card slot on the live day (card + 8 gutter), on the 8pt grid: grows with
// the log of the minutes so a 2-hour task stays a calm capsule. 30 min → 80
// (a 72 card: two lines of text and a 48 touch row), 1 h → 96, 2 h → 112,
// 4 h and more → 128. Content may still need more (measured, snapped to 8).
export function capsuleHeight(minutes) {
  if (!Number.isFinite(minutes) || minutes <= 30) return 80;
  return Math.min(128, Math.round((80 + 16 * Math.log2(minutes / 30)) / GRID) * GRID);
}

// `measured` ({ [blockId]: px }) is a card's real rendered height; the card
// gets at least that much room (plus the gutter) so it never covers the next.
export function createTimelineScale(schedule, dayStart, dayEnd, pixelsPerMinute = 1.22, { gaps = [], compact = null, measured = null, capsule = null } = {}) {
  const blocks = schedule.filter((block) => Number.isFinite(block.start) && Number.isFinite(block.end) && block.end > block.start);
  const start = Math.min(dayStart, ...blocks.map((block) => block.start));
  const end = Math.max(dayEnd, ...blocks.map((block) => block.end));
  const free = gaps.filter((gap) => Number.isFinite(gap.start) && Number.isFinite(gap.end) && gap.end > gap.start && gap.start >= start && gap.end <= end && Number.isFinite(gap.height) && gap.height > 0);
  const minutes = [...new Set([start, end, ...blocks.flatMap((block) => [block.start, block.end]), ...free.flatMap((gap) => [gap.start, gap.end])])].sort((a, b) => a - b);
  const points = [{ minute: start, y: 0 }];
  for (let i = 1; i < minutes.length; i++) {
    const from = minutes[i - 1];
    const to = minutes[i];
    const covering = blocks.filter((block) => block.start <= from && block.end >= to);
    const gap = covering.length ? null : free.find((item) => item.start <= from && item.end >= to);
    const rowHeights = covering.map((block) => compact?.(block));
    const fullRows = covering.filter((_, index) => !Number.isFinite(rowHeights[index]));
    // On the live day (capsule mode), a few minutes between two items that
    // is too short to use (no pill) takes no room, so the 8 gutter rhythm is
    // never broken by 2- or 5-minute slivers; each item shows its own times.
    const sliver = capsule && !covering.length && !gap && to - from < 15;
    const density = sliver
      ? 0
      : gap
      ? gap.height / (gap.end - gap.start)
      : covering.length && !fullRows.length
        ? Math.max(...rowHeights.map((height, index) => height / (covering[index].end - covering[index].start)))
        : capsule && covering.length
          // Capsule cards: their own height, no minute-by-minute floor.
          ? Math.max(...fullRows.map((block) => Math.max(capsule(block), snap8((measured?.[block.id] || 0) + ROW_GUTTER)) / (block.end - block.start)), ...covering.map((block, index) => (Number.isFinite(rowHeights[index]) ? rowHeights[index] / (block.end - block.start) : 0)))
          : Math.max(pixelsPerMinute, ...fullRows.map((block) => Math.max(84, Math.ceil(String(block.title || "").length / 12) * 22 + 40, (measured?.[block.id] || 0) + ROW_GUTTER) / (block.end - block.start)));
    points.push({ minute: to, y: points.at(-1).y + (to - from) * density });
  }
  const interpolate = (value, input, output) => {
    if (value <= points[0][input]) return points[0][output];
    if (value >= points.at(-1)[input]) return points.at(-1)[output];
    const index = points.findIndex((point) => point[input] >= value);
    const a = points[index - 1];
    const b = points[index];
    return a[output] + (value - a[input]) / (b[input] - a[input]) * (b[output] - a[output]);
  };
  return { start, end, height: points.at(-1).y, yForMinute: (minute) => interpolate(minute, "minute", "y"), minuteAtY: (y) => interpolate(y, "y", "minute") };
}

// A day with nothing planned but its prayers must fit one phone screen
// (`maxHeight`, 460 by default). When the free-time pills would make it
// taller, each pill keeps its thumb-sized minimum and its order relative to
// the others; only the part above the minimum shrinks, in proportion.
// A day with tasks keeps the pills at their own heights.
// 13 items × 48 (5 prayers, 2 adhkar, 6 free-time pills, each a 48 touch
// target) is the least an empty day can take; 460 was set before the 48dp rule.
export const EMPTY_DAY_MAX_HEIGHT = 624;
export function createElasticScale(schedule, dayStart, dayEnd, pixelsPerMinute, { gaps = [], compact = null, measured = null, capsule = null, minPill = 48, maxHeight = EMPTY_DAY_MAX_HEIGHT } = {}) {
  const scale = createTimelineScale(schedule, dayStart, dayEnd, pixelsPerMinute, { gaps, compact, measured, capsule });
  const emptyDay = schedule.every((block) => Number.isFinite(compact?.(block)));
  if (!emptyDay || !gaps.length || scale.height <= maxHeight) return scale;
  const extra = gaps.reduce((sum, gap) => sum + Math.max(0, gap.height - minPill), 0);
  const over = scale.height - maxHeight;
  const keep = extra > 0 ? Math.max(0, (extra - over) / extra) : 0;
  const fitted = gaps.map((gap) => ({ ...gap, height: Math.min(gap.height, minPill + Math.max(0, gap.height - minPill) * keep) }));
  return createTimelineScale(schedule, dayStart, dayEnd, pixelsPerMinute, { gaps: fitted, compact, measured, capsule });
}
