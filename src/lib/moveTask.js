// Moving a task on the day path: where it lands and what makes room for it.
// Inspired by Things 3 (the others slide aside) and Sunsama (a drop onto a
// busy spot pushes the next items later instead of being refused).
//
// Rules:
// - Prayers and other locked blocks never move (DESIGN.md); a task that lands
//   on one sits right before it when the room before is enough and the drop
//   was in its first half, else right after it.
// - A drop on a movable task: in its first half the dragged task takes its
//   place and it moves later; in its second half the dragged task goes right
//   after it.
// - Every later task that would now overlap moves later just enough; one
//   that would cross a prayer goes right after the prayer, and the push
//   carries on from there. Nothing moves earlier, nothing else changes.
// - It fails only when the day has no room left (a pushed task would end
//   after the day's end): the caller keeps the old path.

export const MOVE_STEP = 5;

const snap = (value, step = MOVE_STEP) => Math.round(value / step) * step;
const overlaps = (start, end, block) => start < block.end && end > block.start;

function within(blocks, minute) {
  return blocks.find((block) => block.start <= minute && minute < block.end) || null;
}

// The end of the last block before `minute` (or `floor`).
function previousEnd(blocks, minute, floor) {
  return blocks.reduce((latest, block) => (block.end <= minute && block.end > latest ? block.end : latest), floor);
}

// Where the dragged block itself lands for a wished start.
export function landingStart(block, wished, others, { earliest, dayEnd }) {
  const duration = block.duration;
  const fixed = others.filter((other) => other.locked);
  let start = Math.max(earliest, snap(wished));

  const host = within(others, start);
  if (host) {
    const firstHalf = start - host.start < (host.end - host.start) / 2;
    if (!host.locked) start = firstHalf ? host.start : host.end;
    else {
      const before = host.start - duration;
      const roomBefore = host.start - previousEnd(others, host.start, earliest) >= duration;
      start = firstHalf && roomBefore && before >= earliest ? before : host.end;
    }
  }
  // Never across a prayer: before it when it fits there, else after it.
  for (let guard = 0; guard < fixed.length + 1; guard += 1) {
    const crossed = fixed.find((other) => overlaps(start, start + duration, other));
    if (!crossed) break;
    const before = crossed.start - duration;
    const fitsBefore = crossed.start > start && before >= Math.max(earliest, previousEnd(others, crossed.start, earliest));
    start = fitsBefore ? before : crossed.end;
  }
  start = Math.max(start, earliest);
  return Math.min(start, Math.max(earliest, dayEnd - duration));
}

// The whole path after moving `id` to (about) `wished`.
// Returns { schedule, start, fits, shifted: [{ id, title, from, to }] }.
export function planMove(schedule, id, wished, { earliest = 0, dayEnd = 24 * 60 } = {}) {
  const block = schedule.find((item) => item.id === id);
  if (!block || block.locked) return { schedule, start: block?.start ?? wished, fits: false, shifted: [], unchanged: true };
  const others = schedule.filter((item) => item.id !== id);
  const fixed = others.filter((item) => item.locked);
  const start = landingStart(block, wished, others, { earliest, dayEnd });
  const moved = { ...block, start, end: start + block.duration };
  let fits = moved.end <= dayEnd && !fixed.some((other) => overlaps(moved.start, moved.end, other));

  const placed = new Map([[id, moved]]);
  const shifted = [];
  let cursor = moved.end;
  const later = others.filter((item) => !item.locked && item.start >= start).sort((a, b) => a.start - b.start || a.end - b.end);
  for (const item of later) {
    if (item.start >= cursor) break;
    let next = Math.max(item.start, cursor);
    for (let guard = 0; guard < fixed.length + 1; guard += 1) {
      const crossed = fixed.find((other) => overlaps(next, next + item.duration, other));
      if (!crossed) break;
      next = crossed.end;
    }
    if (next + item.duration > dayEnd) fits = false;
    placed.set(item.id, { ...item, start: next, end: next + item.duration });
    shifted.push({ id: item.id, title: item.title, from: item.start, to: next });
    cursor = next + item.duration;
  }

  const next = schedule.map((item) => placed.get(item.id) || item).sort((a, b) => a.start - b.start || a.end - b.end);
  return { schedule: next, start, fits, shifted, unchanged: start === block.start && shifted.length === 0 };
}

// The arrow keys: one step later or earlier; stepping into a neighbour
// trades places with it (earlier) or pushes it (later).
export function stepMove(schedule, id, step, bounds) {
  const block = schedule.find((item) => item.id === id);
  if (!block) return null;
  let plan = planMove(schedule, id, block.start + step, bounds);
  if (plan.unchanged && step < 0) {
    const previous = schedule
      .filter((item) => item.id !== id && !item.locked && item.end <= block.start && block.start - item.end < Math.abs(step))
      .sort((a, b) => b.end - a.end)[0];
    if (previous) plan = planMove(schedule, id, previous.start, bounds);
  }
  return plan.unchanged || !plan.fits ? null : plan;
}
