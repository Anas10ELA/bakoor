// Changing a day after it was approved, as the website does it (Dashboard.jsx:
// DayActionsMenu, RescueDayDialog, the proposal's edit mode, and
// DayMemoryStatus for two versions of one day), kept here so the phone app
// counts and saves the same way.

// «دقة التقدير»: how close the recorded minutes came to the planned ones.
export function estimateAccuracy(schedule = [], actualByBlock = {}) {
  const measured = schedule.filter((block) => Number(actualByBlock[block.id]) > 0 && block.duration > 0);
  if (!measured.length) return null;
  const value = Math.round(measured.reduce((sum, block) => sum + Math.max(0, 100 - (Math.abs(actualByBlock[block.id] - block.duration) / block.duration) * 100), 0) / measured.length);
  return { value, count: measured.length };
}

// «أنقذ بقية يومي»: the open tasks it will move (a task split in sessions
// counts once) and what stays where it is (prayers, bookings, done blocks).
export function rescueStats(schedule = [], completedIds = new Set()) {
  const done = completedIds instanceof Set ? completedIds : new Set(completedIds);
  const open = schedule.filter((block) => block.kind === "task" && !done.has(block.id));
  return {
    remainingTasks: new Set(open.map((block) => block.sourceId || block.id)).size,
    protectedAnchors: schedule.length - open.length,
  };
}

// Where a task may be dropped while the path is edited: not before the
// day's start, and on today not before now (a task already earlier keeps
// its own start as the floor), never after the day's end.
export function moveBounds(block, { dayStart, dayEnd, planFrom = null }) {
  const from = planFrom === null ? dayStart : Math.ceil(planFrom / 5) * 5;
  return {
    earliest: block.kind === "task" ? Math.max(dayStart, Math.min(block.start, from)) : dayStart,
    dayEnd,
  };
}

// The toast after a move («نُقلت … وتأخّر ما بعدها»).
export function moveMessage(plan, block) {
  return {
    key: plan.shifted.length ? "movedTaskPushed" : "movedTask",
    params: { title: block.title, start: plan.start, count: plan.shifted.length },
  };
}

// Two heads for one day (edited on two devices): one card per version, with
// its progress and its path, newest first as the repository lists them.
export function conflictVersions(heads = []) {
  return heads.map((record, index) => {
    const done = new Set(record.snapshot?.completed_ids || []);
    const schedule = record.snapshot?.schedule || [];
    return {
      id: record.operation_id,
      revision: record.revision || index + 1,
      done: schedule.filter((block) => done.has(block.id)).length,
      total: schedule.length,
      rows: schedule.map((block) => ({ id: block.id, start: block.start, title: block.title, done: done.has(block.id) })),
      record,
    };
  });
}

// «المتابعة بهذه النسخة»: one revision on top of every head, with the
// chosen version's day (the website's useDayMemory.resolve).
export function resolveRevision({ date, heads, record, operationId, recordedAt }) {
  return {
    plan_date: date,
    parent_ids: heads.map((item) => item.operation_id),
    operation_id: operationId,
    snapshot: record.snapshot,
    event: { type: "resolve_conflict", recorded_at: recordedAt },
  };
}
