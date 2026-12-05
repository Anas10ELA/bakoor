// «راجع يومي» (the website's DailyReviewDialog): the day's numbers and the
// record it saves, kept here so the phone app writes the same review.

export const DEFERRED_REASONS = ["none", "underestimated", "unclear", "low_energy", "interruption", "overplanned", "resistance", "not_important"];

// A task split over several sessions counts once, and only when all of its
// sessions are done. Deep work: the done high-energy sessions, in the minutes
// they really took when known.
export function reviewSummary(schedule = [], completedIds = new Set(), actualByBlock = {}) {
  const taskBlocks = schedule.filter((block) => block.kind === "task");
  const groups = new Map();
  for (const block of taskBlocks) {
    const key = block.sourceId || block.id;
    groups.set(key, [...(groups.get(key) || []), block]);
  }
  const plannedTasks = groups.size;
  const completedTasks = [...groups.values()].filter((items) => items.every((block) => completedIds.has(block.id))).length;
  const completionRate = plannedTasks ? Math.round(completedTasks / plannedTasks * 100) : 0;
  const deepWorkMinutes = taskBlocks
    .filter((block) => block.energy === "high" && completedIds.has(block.id))
    .reduce((sum, block) => sum + Number(actualByBlock[block.id] || block.duration), 0);
  return { plannedTasks, completedTasks, completionRate, deepWorkMinutes };
}

// The answers a saved review starts from (the website's defaults).
export function reviewAnswers(existing = null) {
  return {
    energy: existing?.energy_level || "medium",
    focusQuality: existing?.focus_quality || 3,
    deferredReason: existing?.deferred_reason || "none",
    tomorrowAdjustment: existing?.tomorrow_adjustment || "",
  };
}

// The DailyReview record, field for field as the website writes it (the
// reason is only asked when something was left, as there).
export function reviewRecord(summary, answers, date) {
  const reason = DEFERRED_REASONS.includes(answers.deferredReason) ? answers.deferredReason : "none";
  return {
    energy_level: answers.energy,
    focus_quality: Math.min(5, Math.max(1, Math.round(Number(answers.focusQuality) || 3))),
    deferred_reason: reason,
    tomorrow_adjustment: String(answers.tomorrowAdjustment || "").trim(),
    planned_tasks: summary.plannedTasks,
    completed_tasks: summary.completedTasks,
    completion_rate: summary.completionRate,
    deep_work_minutes: summary.deepWorkMinutes,
    gratitude: [],
    review_date: date,
  };
}
