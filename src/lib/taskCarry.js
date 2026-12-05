// Tasks from other days, as the website handles them (Dashboard.jsx:
// OverdueReview, CarryOverTasks, TaskSuggestions), kept here so the phone
// app writes the same fields and keeps the same budget.
import { normalizeRecurrenceKey, pickOverdueToKeep, taskBelongsToDate } from "./dayPath.js";

// One decision on a task left from an earlier day: «اليوم» or «غدًا» moves
// the same record (its old time goes, the planner places it again);
// «إسقاط» cancels it.
export function overdueChanges(action, { today, tomorrow }) {
  if (action === "drop") return { status: "cancelled" };
  return { status: "planned", scheduled_date: action === "tomorrow" ? tomorrow : today, start_time: "", end_time: "" };
}

// «انقلها إلى الغد»: the same task to another date, never a copy.
export function carryChanges(task, date) {
  return { status: task.status === "in_progress" ? "in_progress" : "planned", scheduled_date: date, start_time: "", end_time: "" };
}

// «أبقِ الأهم فقط»: today's free minutes for the waiting tasks. Before the
// day is approved: the full plan's flexible time minus today's other tasks
// (the website's own sum). After: the free time left in the saved path.
export function keepEssentialDecisions(overdue, { tasks, today, fullCapacity = null, freeAfterApproval = null }) {
  const overdueIds = new Set(overdue.tasks.map((task) => task.id));
  let free;
  if (freeAfterApproval !== null) free = Math.max(0, freeAfterApproval);
  else {
    const other = tasks
      .filter((task) => !overdueIds.has(task.id) && taskBelongsToDate(task, today, today))
      .reduce((sum, task) => sum + Math.max(5, Number(task.duration_minutes || 30)), 0);
    free = Math.max(0, (fullCapacity?.availableMinutes || 0) - other);
  }
  const { keep, keepMinimum, release } = pickOverdueToKeep(overdue.tasks, free);
  return {
    decisions: [...keep.map((task) => ({ task, action: "today" })), ...release.map((task) => ({ task, action: "tomorrow" }))],
    keep: keep.length,
    release: release.length,
    minimum: keepMinimum.length,
  };
}

const keyOf = (task) => task.recurrence_key || normalizeRecurrenceKey(task.title);

// A suggestion whose task is still open (left from today): it is moved,
// not added again.
export function openTaskForSuggestion(suggestion, carryTasks = []) {
  return carryTasks.find((task) => keyOf(task) === suggestion.key) || null;
}

// The new task a suggestion adds, field for field as the website writes it.
export function suggestionRecord(suggestion, date) {
  const source = suggestion.source;
  return {
    title: source.title,
    description: source.description || "",
    status: "planned",
    category: source.category || "personal",
    priority: source.priority || "important",
    difficulty: source.difficulty || "medium",
    energy_required: source.energy_required || "medium",
    scheduled_date: date,
    duration_minutes: suggestion.suggestedDuration,
    minimum_version: source.minimum_version || "",
    ...(source.minimum_duration_minutes ? { minimum_duration_minutes: source.minimum_duration_minutes } : {}),
    is_deep_work: Boolean(source.is_deep_work),
    suggested_from_task_id: source.id,
    recurrence_key: suggestion.key,
  };
}
