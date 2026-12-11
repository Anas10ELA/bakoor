// «تجهيز الغد» (post-beta batch 2, 2026-12-11): at the end of today's path,
// one sheet and one tap. Tasks left open today move to tomorrow (the same
// records, as «انقلها إلى الغد»); tasks done today, and the ones that recur,
// are added to tomorrow as new tasks (as tomorrow's suggestions add them).
// Habits are left out: they come back each day on their own. No browser APIs.
import { buildTaskSuggestions, normalizeRecurrenceKey } from "./dayPath.js";
import { dayHarvest } from "./nowView.js";
import { carryChanges, suggestionRecord } from "./taskCarry.js";

const keyOf = (task) => task.recurrence_key || normalizeRecurrenceKey(task.title);
// Done before on two days or more: a routine, picked from the start.
export const ROUTINE_COUNT = 2;
const REPEAT_LIMIT = 6;

// { carry, repeat }: carry are open tasks (picked), repeat are suggestions
// ({ key, title, duration, routine, picked }).
export function tomorrowPrep({ schedule = [], completedIds = new Set(), tasks = [], today, tomorrow }) {
  const harvest = dayHarvest(schedule, completedIds, tasks, today);
  const carry = harvest.open.map((task) => ({ id: task.id, task, title: task.title, duration: Number(task.duration_minutes || 0), picked: true }));
  // What today's path finished, by task.
  const sessions = new Map();
  for (const block of schedule) {
    if (block?.kind !== "task" || !block.sourceId || block.sourceHabitId) continue;
    sessions.set(block.sourceId, (sessions.get(block.sourceId) ?? true) && completedIds.has(block.id));
  }
  const doneKeys = new Set([...sessions].filter(([, done]) => done).map(([id]) => tasks.find((task) => task.id === id)).filter((task) => task && !task.is_habit).map(keyOf));
  const carried = new Set(carry.map((item) => keyOf(item.task)));
  // buildTaskSuggestions already leaves out what tomorrow holds.
  const repeat = buildTaskSuggestions(tasks, tomorrow, 50)
    .filter((suggestion) => !carried.has(suggestion.key) && (doneKeys.has(suggestion.key) || suggestion.occurrenceCount >= ROUTINE_COUNT))
    .slice(0, REPEAT_LIMIT)
    .map((suggestion) => {
      const routine = suggestion.occurrenceCount >= ROUTINE_COUNT;
      return { id: `repeat-${suggestion.key}`, key: suggestion.key, title: suggestion.source.title, duration: suggestion.suggestedDuration, routine, picked: routine, suggestion };
    });
  return { carry, repeat };
}

// The picked items as writes: the moves (same records) and the new records,
// sent together (one batch, «جهّز الغد»).
export function prepWrites({ carry = [], repeat = [] }, picked, tomorrow) {
  return {
    moves: carry.filter((item) => picked.has(item.id)).map((item) => ({ task: item.task, changes: carryChanges(item.task, tomorrow) })),
    records: repeat.filter((item) => picked.has(item.id)).map((item) => suggestionRecord(item.suggestion, tomorrow)),
  };
}

// What starts picked.
export const initialPicks = ({ carry = [], repeat = [] }) => new Set([...carry, ...repeat].filter((item) => item.picked).map((item) => item.id));
