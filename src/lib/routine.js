// Routine mode (Routinery): the blocks still open from now on that follow one
// another without a real break are played step by step. A break longer than
// ROUTINE_GAP minutes ends the routine, so "the morning" is Fajr, its adhkar
// and the wird right after them, not the whole day.

export const ROUTINE_GAP = 10;
export const ROUTINE_MAX_STEPS = 8;
// A routine is short (Routinery): it stops before the step that would take it
// past this many minutes, so a two-hour task never becomes "a routine".
export const ROUTINE_MAX_MINUTES = 90;
// The routine is offered when its first step starts within this many minutes.
export const ROUTINE_LEAD = 30;

const STATIONS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

export function routineChain(schedule = [], completedIds = new Set(), nowMinute = 0) {
  const open = schedule
    .filter((block) => Number.isFinite(block?.start) && Number.isFinite(block?.end) && block.end > nowMinute && !completedIds.has(block.id))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  if (!open.length) return [];
  const chain = [open[0]];
  let minutes = open[0].end - open[0].start;
  for (const block of open.slice(1)) {
    const length = block.end - block.start;
    if (chain.length >= ROUTINE_MAX_STEPS || block.start - chain.at(-1).end > ROUTINE_GAP || minutes + length > ROUTINE_MAX_MINUTES) break;
    chain.push(block);
    minutes += length;
  }
  return chain;
}

// Offered only when it is a real routine (two steps or more) and it starts
// now or soon.
export function routineOffer(schedule, completedIds, nowMinute) {
  const steps = routineChain(schedule, completedIds, nowMinute);
  if (steps.length < 2 || steps[0].start - nowMinute > ROUTINE_LEAD) return null;
  const minutes = steps.reduce((sum, block) => sum + (block.end - block.start), 0);
  return { steps, minutes, station: routineStation(schedule, steps[0]) };
}

// The prayer period the routine starts in (the last prayer at or before its
// first step), named after it: "the morning routine", "the Asr routine"...
export function routineStation(schedule = [], first) {
  let station = null;
  for (const block of schedule) {
    const match = /^prayer-([A-Za-z]+)$/.exec(block?.id || "");
    if (match && STATIONS.includes(match[1]) && block.start <= first.start && (!station || block.start >= station.start)) station = { name: match[1], start: block.start };
  }
  return station?.name || null;
}

// How a step is finished: a habit asks full or minimum, a task records the
// minutes it took, anything else is simply done.
export function routineStepKind(block) {
  if (block?.sourceHabitId) return "habit";
  if (block?.kind === "task" && block.sourceId) return "task";
  return "simple";
}

// Seconds left on a step that started `startedAt` (ms) and has been paused
// for `pausedMs` in total; negative once the time is up.
export function stepSecondsLeft(block, startedAt, now, pausedMs = 0) {
  const total = Math.max(1, (block.end - block.start) * 60);
  return Math.round(total - Math.max(0, now - startedAt - pausedMs) / 1000);
}

export function formatClock(seconds) {
  const value = Math.abs(Math.round(seconds));
  return `${String(Math.floor(value / 60)).padStart(2, "0")}:${String(value % 60).padStart(2, "0")}`;
}
