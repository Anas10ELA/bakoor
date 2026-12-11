import { parseClock } from "./sleep.js";
import { DAY_MINUTES, dayEndMinutes } from "./dayClock.js";

function stableJson(value) {
  return JSON.stringify(value, (_, item) => item && typeof item === "object" && !Array.isArray(item) ? Object.fromEntries(Object.keys(item).sort().map((key) => [key, item[key]])) : item);
}

// The server may store a snapshot with empty values dropped (null fields,
// empty objects), so a saved copy is compared after removing them; any real
// difference (a block, a time, a completion) still counts.
const compact = (value) => {
  if (Array.isArray(value)) return value.map(compact);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, compact(item)]).filter(([, item]) => item !== null && item !== undefined && !(typeof item === "object" && !Array.isArray(item) && !Object.keys(item).length)));
};
export const sameSnapshot = (a, b) => stableJson(compact(a)) === stableJson(compact(b));

export class PlanConflictError extends Error {
  constructor(heads) {
    super("PLAN_CONFLICT");
    this.code = "PLAN_CONFLICT";
    this.heads = heads;
  }
}

export function validateSnapshot(snapshot) {
  if (!snapshot || snapshot.schema_version !== 1 || !Array.isArray(snapshot.schedule) || !Array.isArray(snapshot.completed_ids)) throw new Error("INVALID_PLAN");
  const start = parseClock(snapshot.day_start);
  const end = parseClock(snapshot.day_end);
  // A day may end after midnight (up to 06:00), so blocks may run past 1440.
  const endMinute = start === null || end === null ? null : dayEndMinutes(start, end);
  if (endMinute === null || endMinute <= start || !snapshot.actual_by_block || Array.isArray(snapshot.actual_by_block)) throw new Error("INVALID_PLAN");
  const lastMinute = Math.max(DAY_MINUTES, endMinute);
  const ids = new Set();
  for (const block of snapshot.schedule) {
    if (!block.id || ids.has(block.id) || !Number.isFinite(block.start) || !Number.isFinite(block.end) || block.end <= block.start || block.start < 0 || block.end > lastMinute || block.duration !== block.end - block.start) throw new Error("INVALID_PLAN");
    ids.add(block.id);
  }
  if (new Set(snapshot.completed_ids).size !== snapshot.completed_ids.length || snapshot.completed_ids.some((id) => !ids.has(id))) throw new Error("INVALID_PLAN");
  for (const [id, value] of Object.entries(snapshot.actual_by_block || {})) {
    if (!ids.has(id) || !Number.isFinite(value) || value < 0 || value > 1440) throw new Error("INVALID_PLAN");
  }
  return snapshot;
}

export function planHeads(records) {
  const revisions = new Map();
  for (const record of records) {
    validateSnapshot(record.snapshot);
    if (!record.operation_id || !Array.isArray(record.parent_ids) || record.parent_ids.includes(record.operation_id)) throw new Error("INVALID_PLAN");
    const previous = revisions.get(record.operation_id);
    if (previous && (!sameSnapshot(previous.snapshot, record.snapshot) || !sameIds(previous.parent_ids, record.parent_ids))) throw new Error("INVALID_PLAN");
    revisions.set(record.operation_id, record);
  }
  const parents = new Set([...revisions.values()].flatMap((record) => record.parent_ids || []));
  const heads = [...revisions.values()].filter((record) => !parents.has(record.operation_id)).sort((a, b) => String(b.created_date).localeCompare(String(a.created_date)) || b.operation_id.localeCompare(a.operation_id));
  if (records.length && (!heads.length || [...parents].some((id) => !revisions.has(id)))) throw new Error("INVALID_PLAN");
  return heads;
}

export const sameIds = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

// Immutable revisions preserve both writers when the backend has no compare-and-swap API.
// A stored revision can come back without its empty parts (no parents yet,
// nothing done yet), which would otherwise fail validation on every load and
// keep the day locked; they are put back as empty values.
export function restoreEmptyParts(record) {
  if (!record || typeof record !== "object") return record;
  const { snapshot } = record;
  return {
    ...record,
    parent_ids: Array.isArray(record.parent_ids) ? record.parent_ids : [],
    snapshot: snapshot && typeof snapshot === "object" ? {
      ...snapshot,
      completed_ids: Array.isArray(snapshot.completed_ids) ? snapshot.completed_ids : [],
      actual_by_block: snapshot.actual_by_block && typeof snapshot.actual_by_block === "object" && !Array.isArray(snapshot.actual_by_block) ? snapshot.actual_by_block : {},
      task_baselines: snapshot.task_baselines || {},
      habit_results: snapshot.habit_results || {},
      task_overrides: snapshot.task_overrides || {},
      skipped_ids: Array.isArray(snapshot.skipped_ids) ? snapshot.skipped_ids : [],
    } : snapshot,
  };
}

export function createDayPlanRepository(source) {
  const adapter = {
    list: async (date) => (await source.list(date)).map(restoreEmptyParts),
    create: async (payload) => restoreEmptyParts(await source.create(payload)),
  };
  return {
    async load(date) { return planHeads(await adapter.list(date)); },
    async save(request) {
      validateSnapshot(request.snapshot);
      const records = await adapter.list(request.plan_date);
      const previous = records.find((record) => record.operation_id === request.operation_id);
      if (previous) {
        if (!sameSnapshot(previous.snapshot, request.snapshot) || !sameIds(previous.parent_ids, request.parent_ids)) throw new Error("OPERATION_REUSED");
        const heads = planHeads(records);
        if (heads.length !== 1 || heads[0].operation_id !== previous.operation_id) throw new PlanConflictError(heads);
        return previous;
      }
      const heads = planHeads(records);
      if (!sameIds(heads.map((record) => record.operation_id), request.parent_ids)) throw new PlanConflictError(heads);
      const revision = await adapter.create({ ...request, revision: Math.max(0, ...records.map((record) => record.revision || 0)) + 1 });
      // A list right after a create can lag behind it on the server; the
      // create itself succeeded, so a missing copy is not a conflict.
      const listed = await adapter.list(request.plan_date);
      if (!listed.some((record) => record.operation_id === request.operation_id)) return revision;
      const after = planHeads(listed);
      if (after.length !== 1 || after[0].operation_id !== request.operation_id) throw new PlanConflictError(after);
      return revision;
    },
  };
}

export function buildPlanSnapshot({ schedule, completedIds, actualByBlock, dayStart, dayEnd, variant, energy, language, timezone, tasks = [], previous, rescueSummary = null, habitResults, taskOverrides, skippedIds }) {
  const ids = new Set(schedule.map((block) => block.id));
  const baselines = { ...(previous?.task_baselines || {}) };
  const taskById = new Map(tasks.map((item) => [item.id, item]));
  for (const block of schedule) {
    const task = taskById.get(block.sourceId);
    if (task && !baselines[task.id]) baselines[task.id] = { actual_minutes: Number(task.actual_minutes || 0), status: task.status, duration_minutes: Number(task.duration_minutes || 0) };
  }
  return validateSnapshot(JSON.parse(JSON.stringify({
    schema_version: 1, schedule, day_start: dayStart, day_end: dayEnd, variant, energy, language, timezone,
    completed_ids: [...completedIds].filter((id) => ids.has(id)),
    actual_by_block: Object.fromEntries(Object.entries(actualByBlock).filter(([id]) => ids.has(id))),
    task_baselines: baselines, ...(rescueSummary ? { rescue_summary: rescueSummary } : {}),
    habit_results: habitResults || previous?.habit_results || {},
    task_overrides: taskOverrides || previous?.task_overrides || {},
    // Skipped on purpose (post-beta batch 1): still in the day, never also done.
    skipped_ids: [...(skippedIds || previous?.skipped_ids || [])].filter((id) => ids.has(id) && !completedIds.has(id)),
  })));
}

// The task changes a day's plan implies. When only part of a task was done
// (a shortened version, or some sessions), the rest stays open with only the
// remaining minutes, so tomorrow does not bring back the full duration.
export function taskProgress(snapshot, tasks, date) {
  const completed = new Set(snapshot.completed_ids);
  return tasks.flatMap((task) => {
    const override = snapshot.task_overrides?.[task.id];
    const blocks = snapshot.schedule.filter((block) => block.sourceId === task.id && !block.sourceHabitId);
    const baseline = snapshot.task_baselines?.[task.id];
    const done = blocks.filter((block) => completed.has(block.id));
    const actual = Number(baseline?.actual_minutes || 0) + done.reduce((total, block) => total + Number(snapshot.actual_by_block[block.id] || 0), 0);
    if (override?.status === "completed") {
      // "All finished" after a shortened version.
      return [{ id: task.id, changes: baseline ? { ...override, actual_minutes: actual } : override }];
    }
    if (override) return !task.scheduled_date || task.scheduled_date <= date || (task.scheduled_date === override.scheduled_date && task.status === "deferred") ? [{ id: task.id, changes: override }] : [];
    if (!blocks.length || !baseline || (task.scheduled_date && task.scheduled_date > date) || task.status === "cancelled") return [];
    const plannedDone = done.reduce((total, block) => total + block.duration, 0);
    const baseMinutes = Number(baseline.duration_minutes || 0);
    const full = done.length === blocks.length && blocks.every((block) => !block.isMinimum) && blocks.reduce((total, block) => total + block.duration, 0) >= baseMinutes;
    if (full || (done.length && baseMinutes > 0 && plannedDone >= baseMinutes)) {
      return [{ id: task.id, changes: { actual_minutes: actual, status: "completed" } }];
    }
    if (!done.length) {
      // Reopened: give back the full duration this plan shortened.
      const restore = task.status === "in_progress" && baseMinutes > 0 && Number(task.duration_minutes || 0) !== baseMinutes ? { duration_minutes: baseMinutes } : {};
      return [{ id: task.id, changes: { actual_minutes: actual, status: baseline.status || "planned", ...restore } }];
    }
    const remaining = Math.max(5, Math.round((baseMinutes - plannedDone) / 5) * 5);
    return [{ id: task.id, changes: { actual_minutes: actual, status: "in_progress", ...(baseMinutes > 0 ? { duration_minutes: remaining } : {}) } }];
  });
}
