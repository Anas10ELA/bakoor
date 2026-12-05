// The plan's options as the website shows them (Dashboard.jsx DayPlanPanel,
// TaskComposer, the planning helper), kept here so the phone app shows the
// same numbers and words.

// «اختر مستوى خطة اليوم»: the three plans, in the website's order.
export const PLAN_VARIANTS = Object.freeze([
  { id: "full", title: "variantFull", description: "variantFullDescription" },
  { id: "balanced", title: "variantBalanced", description: "variantBalancedDescription" },
  { id: "minimum", title: "variantMinimum", description: "variantMinimumDescription" },
]);

// One plan's line: task minutes placed, tasks left outside, shortened time
// still unscheduled.
export function variantSummary(variant) {
  return {
    taskMinutes: (variant?.schedule || []).filter((block) => block.kind === "task").reduce((sum, block) => sum + block.duration, 0),
    outside: (variant?.unscheduled || []).length,
    shortenedMinutes: Number(variant?.capacity?.shortenedMinutes || 0),
  };
}

// «مساعد التخطيط»: one sentence about the day being prepared.
export function planningHelperMessage({ taskCount, timesReady, full }) {
  if (!taskCount) return { key: "planningHelperEmpty", params: {} };
  if (!timesReady) return { key: "planningHelperWaiting", params: {} };
  if (full?.unscheduled?.length) return { key: "planningHelperFull", params: {} };
  return { key: "planningHelperReady", params: { count: taskCount, minutes: Math.round(full?.capacity?.bufferMinutes || 0) } };
}

// «اربطه بمهمة»: how long after the booking's start the task may begin.
export const LINK_OFFSETS = Object.freeze([[60, "oneHour"], [90, "oneHalfHour"], [120, "twoHours"], [180, "threeHours"]]);

// The booking's link fields (TimeBlock), empty when it is not linked.
export function linkedBookingFields(task, offset) {
  return task
    ? { linked_task_id: task.id, linked_task_title: task.title, relative_offset_minutes: Number(offset) }
    : { linked_task_id: "", linked_task_title: "", relative_offset_minutes: 0 };
}

// «كيف اتُخذت قرارات اليوم؟»: the placed tasks with their reasons, and the
// three numbers above them.
export function decisionSummary(schedule = []) {
  const decisions = schedule.filter((block) => block.kind === "task" && block.decision);
  if (!decisions.length) return { decisions, averageFit: 0, energyAligned: 0, learnedTasks: 0 };
  return {
    decisions,
    averageFit: Math.round(decisions.reduce((sum, block) => sum + block.decision.fitScore, 0) / decisions.length),
    energyAligned: decisions.filter((block) => block.decision.energyMatched).length,
    learnedTasks: decisions.filter((block) => block.decision.learningSamples > 0).length,
  };
}
