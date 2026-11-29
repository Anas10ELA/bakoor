// A habit result has one of four outcomes:
//   "none"    – nothing recorded (or zero)
//   "partial" – something was done, but less than the minimum
//   "minimum" – the minimum was met, but not the full target
//   "full"    – the full target was met
// Only "minimum" and "full" count as completing the habit for the day.

export function habitOutcome(log, habit) {
  const actual = Number(log?.actual_amount || 0);
  if (!log || !(actual > 0)) return "none";
  if (habit) {
    const target = Number(habit.amount || 1);
    const minimum = Math.min(target, Number(habit.minimum_amount || 1));
    if (actual >= target) return "full";
    if (actual >= minimum) return "minimum";
    return "partial";
  }
  // Without the habit definition, trust the flags saved with the log.
  if (log.completed_target) return "full";
  if (log.used_minimum) return "minimum";
  return "partial";
}

export function habitOutcomeCountsAsDone(outcome) {
  return outcome === "minimum" || outcome === "full";
}

export function habitLogCountsAsDone(log, habit) {
  return habitOutcomeCountsAsDone(habitOutcome(log, habit));
}

// The check-in never starts at the full target: one hurried tap on Save must
// not record a result the person did not reach. It starts empty, or at what
// was already saved for that day so it can be corrected.
export function initialCheckInAmount(existingLog) {
  const saved = Number(existingLog?.actual_amount || 0);
  return saved > 0 ? saved : "";
}

// The one-tap answers offered before the number field.
export function habitQuickAmounts(habit) {
  const target = Number(habit?.amount || 1);
  const minimum = Math.min(target, Number(habit?.minimum_amount || 1));
  return { full: target, minimum, hasDistinctMinimum: minimum < target };
}

// Any saved result of the day can be corrected, whatever its outcome.
export function canUpdateHabitResult(log) {
  return Number(log?.actual_amount || 0) > 0;
}

// Undoing a result logged by mistake: the day goes back to "nothing recorded"
// (amount 0), which every view already reads as not logged.
export function clearedHabitResult(habit, logDate) {
  return buildHabitResultPayload({ habit, logDate, actualAmount: 0, durationMinutes: 0, note: "" });
}

export function buildHabitResultPayload({ habit, logDate, actualAmount, durationMinutes, note = "" }) {
  const actual = Number(actualAmount || 0);
  const outcome = habitOutcome({ actual_amount: actual }, habit);
  return {
    habit_id: habit.id,
    log_date: logDate,
    actual_amount: actual,
    actual_unit: habit.unit,
    actual_duration_minutes: Math.max(0, Number(durationMinutes || 0)),
    completed_target: outcome === "full",
    used_minimum: outcome === "minimum",
    note: String(note || "").trim(),
  };
}
