// Post-beta batch 1 (2026-12-11): a task can be skipped (closed on purpose,
// kept in the day, greyed) or deleted from the day, and past days can be
// corrected. No schema change: a day's plan already keeps its state as JSON
// (DayPlan.snapshot), and a task already has the status "cancelled" (the
// website's «إزالة» uses it too). No browser or React Native APIs.

// Only what the person planned can be skipped or deleted: prayers and their
// adhkar never.
export const closable = (block) => Boolean(block) && ["task", "fixed"].includes(block.kind);

// The reasons offered when a task is deleted; kept with that day's plan in
// the person's own account (the revision's event), to tune their days later.
export const DELETE_REASONS = Object.freeze(["done_elsewhere", "not_needed", "no_time"]);
export const deleteReason = (value) => (DELETE_REASONS.includes(value) ? value : null);

// A real task (not a habit's session, not a booked time): its record changes too.
const ownTask = (block) => block.kind === "task" && block.sourceId && !block.sourceHabitId;

// Skip (true) or open again (false). A done block is not skipped. A real task
// is closed as "cancelled" for that day; opening it gives its status back.
export function skipBlock(snapshot, block, skipped) {
  const skippedIds = new Set(snapshot.skipped_ids || []);
  const taskOverrides = { ...(snapshot.task_overrides || {}) };
  if (skipped) {
    if (!closable(block) || (snapshot.completed_ids || []).includes(block.id)) return { skippedIds, taskOverrides };
    skippedIds.add(block.id);
    if (ownTask(block)) taskOverrides[block.sourceId] = { status: "cancelled" };
  } else {
    skippedIds.delete(block.id);
    const others = snapshot.schedule.some((item) => item.id !== block.id && item.sourceId === block.sourceId && skippedIds.has(item.id));
    if (ownTask(block) && !others && taskOverrides[block.sourceId]?.status === "cancelled") delete taskOverrides[block.sourceId];
  }
  return { skippedIds, taskOverrides };
}

// Delete from the day: the block and the task's other open sessions leave the
// schedule; a real task is closed ("cancelled", as the website removes one).
// `removed` and `override` let «تراجع» put it all back.
export function deleteBlock(snapshot, block) {
  const completed = new Set(snapshot.completed_ids || []);
  const goes = (item) => item.id === block.id || (block.sourceId && item.sourceId === block.sourceId && item.kind === block.kind && !completed.has(item.id));
  if (!closable(block)) return { schedule: snapshot.schedule, taskOverrides: { ...(snapshot.task_overrides || {}) }, removed: [], override: null };
  const removed = snapshot.schedule.filter(goes);
  const taskOverrides = { ...(snapshot.task_overrides || {}) };
  const override = ownTask(block) ? taskOverrides[block.sourceId] || null : null;
  if (ownTask(block)) taskOverrides[block.sourceId] = { status: "cancelled" };
  const skippedIds = new Set((snapshot.skipped_ids || []).filter((id) => !removed.some((item) => item.id === id)));
  return { schedule: snapshot.schedule.filter((item) => !goes(item)), taskOverrides, skippedIds, removed, override };
}

// «تراجع» after a delete: the removed blocks come back where they were (unless
// that time was taken since), and the task's status as it was.
export function restoreBlocks(snapshot, removed = [], sourceId = null, override = null) {
  const taken = (item) => snapshot.schedule.some((other) => other.id === item.id || (other.start < item.end && item.start < other.end));
  const back = removed.filter((item) => !taken(item));
  const taskOverrides = { ...(snapshot.task_overrides || {}) };
  if (sourceId && taskOverrides[sourceId]?.status === "cancelled") {
    if (override) taskOverrides[sourceId] = override;
    else delete taskOverrides[sourceId];
  }
  return { schedule: [...snapshot.schedule, ...back].sort((a, b) => a.start - b.start), taskOverrides };
}

// Done or skipped: what «الآن», «التالي», the live notification and the
// widget treat as closed.
export function closedIds(snapshot) {
  return new Set([...(snapshot?.completed_ids || []), ...(snapshot?.skipped_ids || [])]);
}
