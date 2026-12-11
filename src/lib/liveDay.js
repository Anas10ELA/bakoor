// The live day as the phone app draws it (docs/native-app-plan.md, M2).
// Pure helpers only (no browser or React Native APIs), so the app and the
// tests share them. They follow the website's live day in
// src/components/Dashboard.jsx (useTimelineGaps, offerGap,
// visibleHourMarkers, toggleComplete) rule for rule.
import { dayGapModel, gapSlotHeight, stationGaps, usableGap } from "./dayGaps.js";
import { prayerLocation, hasLocation } from "./geolocation.js";
import { validPrayerMethod } from "./prayerMethods.js";
import { effectiveAsrSchool, effectiveLatitudeRule } from "./prayerData.js";
import { methodForCountry } from "./regionDefaults.js";
import { buildHabitResultPayload, habitLogCountsAsDone, habitQuickAmounts } from "./habitOutcome.js";
import { canPlaceBlock, nextDateAfter } from "./dayPath.js";

// Until the person picks a place, the app shows Cairo, like the website's
// own default (usePrayerTimes).
export const DEFAULT_PLACE = Object.freeze({ city: "Cairo", country: "Egypt" });

// The prayer-times request for a person's settings (UserPreference).
export function prayerRequest(preference = null) {
  const located = prayerLocation(preference);
  const place = hasLocation(located) ? located : { ...DEFAULT_PLACE, latitude: null, longitude: null };
  const method = validPrayerMethod(preference?.calculation_method) ? Number(preference.calculation_method) : methodForCountry(place.country);
  return {
    city: place.city,
    country: place.country,
    method,
    latitudeAdjustment: effectiveLatitudeRule(preference),
    latitude: place.latitude,
    longitude: place.longitude,
    asrSchool: effectiveAsrSchool(preference),
  };
}

// Free stretches with their slot heights, and the day's load. Free time
// before Fajr is drawn too, but does not count in the capacity.
export function timelineGaps(schedule, startMinutes, endMinutes) {
  const model = dayGapModel(schedule, { dayEnd: endMinutes });
  const first = model.stations[0];
  const beforeFajr = first && startMinutes < first.start
    ? stationGaps(schedule, [{ id: "beforeFajr", from: "start", to: first.id, start: startMinutes, end: first.start }])[0].gaps
    : [];
  const gaps = [...beforeFajr, ...model.stations.flatMap((station) => station.gaps)].map((gap) => ({ ...gap, height: gapSlotHeight(gap.minutes) }));
  return { gaps, capacity: model.capacity };
}

// Free time already behind us (or with under 15 minutes left) shrinks to
// the smallest pill: it can no longer be used.
export function shrinkSpentGaps(gaps, nowMinute) {
  return gaps.map((gap) => (gap.end - Math.max(gap.start, nowMinute) < 15 ? { ...gap, height: Math.min(gap.height, 32), spent: true } : gap));
}

// The part of a gap that can still be filled: ahead of now and before
// midnight (a reservation is a clock time on the plan's own date).
export function offerGap(gap, from) {
  const end = Math.min(gap.end, 1440);
  return end > gap.start ? usableGap({ ...gap, end, minutes: end - gap.start }, from) : null;
}

// Hour lines outside the compressed free stretches.
export function visibleHourMarkers(startMinutes, endMinutes, gaps) {
  const markers = [];
  for (let minute = Math.ceil(startMinutes / 60) * 60; minute <= endMinutes; minute += 60) {
    if (!gaps.some((gap) => minute > gap.start && minute < gap.end)) markers.push(minute);
  }
  return markers;
}

// The day's status chip (مريح / ضيق / مزدحم), with the website's thresholds
// (Dashboard.jsx executionCapacity). The time tasks may use is what they
// already take plus the free stretches still on the timeline.
export function dayRisk(schedule, capacity) {
  const scheduled = schedule.filter((block) => block.kind === "task").reduce((sum, block) => sum + block.duration, 0);
  const available = scheduled + (capacity?.gapMinutes || 0);
  const load = available > 0 ? scheduled / available : scheduled > 0 ? 1 : 0;
  if (load > 0.92) return "overloaded";
  return load > 0.72 || available - scheduled < 90 ? "tight" : "balanced";
}

// The block being worked on now, else the next open one.
export function activeBlock(schedule, completedIds, minute) {
  const open = schedule.filter((block) => !completedIds.has(block.id));
  const now = open.find((block) => minute >= block.start && minute < block.end);
  return { block: now || open.find((block) => block.start >= minute) || open[0] || null, current: Boolean(now) };
}

// What marking a block done (or not done) changes in the day's snapshot
// (the website's setBlockCompleted). `minutes`: what the task really took
// (left out when the person completes it without recording the time).
// `taskFinished`: after a shortened version, the whole task is done. A
// habit ticked without its check-in is logged at its full target.
export function markBlock(snapshot, block, done, { habit = null, logDate, minutes, taskFinished = false } = {}) {
  const completedIds = new Set(snapshot.completed_ids);
  const actualByBlock = { ...snapshot.actual_by_block };
  const habitResults = { ...(snapshot.habit_results || {}) };
  const taskOverrides = { ...(snapshot.task_overrides || {}) };
  const skippedIds = new Set(snapshot.skipped_ids || []);
  const sourceId = block.kind === "task" && !block.sourceHabitId ? block.sourceId : null;
  if (done) {
    completedIds.add(block.id);
    skippedIds.delete(block.id);
    if (minutes !== undefined) actualByBlock[block.id] = minutes;
    if (sourceId && taskFinished) taskOverrides[sourceId] = { status: "completed" };
    // Done after all: a skip of this task is undone.
    else if (sourceId && taskOverrides[sourceId]?.status === "cancelled") delete taskOverrides[sourceId];
    if (block.sourceHabitId && habit) {
      habitResults[habit.id] = buildHabitResultPayload({ habit, logDate, actualAmount: habitQuickAmounts(habit).full, durationMinutes: block.duration });
      actualByBlock[block.id] = block.duration;
    }
  } else {
    completedIds.delete(block.id);
    delete actualByBlock[block.id];
    if (sourceId && taskOverrides[sourceId]?.status === "completed") delete taskOverrides[sourceId];
    if (block.sourceHabitId && habitResults[block.sourceHabitId]) {
      habitResults[block.sourceHabitId] = { ...habitResults[block.sourceHabitId], actual_amount: 0, actual_duration_minutes: 0, completed_target: false, used_minimum: false };
    }
  }
  return { completedIds, actualByBlock, habitResults, taskOverrides, skippedIds };
}

// What completing a block asks first (the website's toggleComplete): a
// habit asks its result, a task asks how long it took (once), anything
// else (a prayer, a booked time) is done at once.
export function completionQuestion(block, habits = [], actualByBlock = {}) {
  if (block.sourceHabitId && habits.some((habit) => habit.id === block.sourceHabitId)) return "habit";
  if (block.kind === "task" && block.sourceId && !actualByBlock[block.id]) return "actual";
  return null;
}

// A habit's result from its check-in, applied to the day: every block of
// that habit is done when the result counts (full or minimum), and open
// again when it is partial or cleared; the first block carries the minutes.
export function applyHabitResult(snapshot, payload, habit) {
  const completedIds = new Set(snapshot.completed_ids);
  const actualByBlock = { ...snapshot.actual_by_block };
  const countsAsDone = habitLogCountsAsDone(payload, habit);
  snapshot.schedule.filter((block) => block.sourceHabitId === payload.habit_id).forEach((block, index) => {
    if (countsAsDone) {
      completedIds.add(block.id);
      actualByBlock[block.id] = index === 0 ? Number(payload.actual_duration_minutes || 0) : 0;
    } else {
      completedIds.delete(block.id);
      delete actualByBlock[block.id];
    }
  });
  return { completedIds, actualByBlock, habitResults: { ...(snapshot.habit_results || {}), [payload.habit_id]: payload } };
}

// The line after «كم استغرقت؟»: longer, shorter or close to the estimate.
export function estimateMessageKey(planned, actual) {
  const ratio = actual / Math.max(1, planned);
  return ratio > 1.2 ? "estimateUnder" : ratio < 0.8 ? "estimateOver" : "estimateAccurate";
}

function firstPlace(block, schedule, earliest, dayEnd) {
  const first = Math.ceil(Math.max(earliest, 0) / 5) * 5;
  for (let start = first; start + block.duration <= dayEnd; start += 5) {
    if (canPlaceBlock(block, start, schedule, 0, dayEnd)) return start;
  }
  return null;
}

// «لم أستطع»: where the block could go instead (the website's
// buildRecoverySuggestions): the nearest free place from five minutes from
// now, and the first one after the next prayer. `minute` is now on the
// plan's axis.
export function recoverySuggestions(block, schedule, dayEnd, minute) {
  const current = Number.isFinite(minute) ? Math.max(0, Math.floor(minute)) : dayEnd;
  const earliest = Math.max(current + 5, block.end);
  const nextPrayer = schedule.find((item) => item.kind === "prayer" && item.start > current) || null;
  return {
    nearest: firstPlace(block, schedule, earliest, dayEnd),
    afterPrayer: nextPrayer ? firstPlace(block, schedule, Math.max(earliest, nextPrayer.end), dayEnd) : null,
    nextPrayer,
  };
}

// The day after a recovery choice: the block at its new start, or the task
// moved to the next day (its open blocks leave today; the task is deferred).
export function recoverBlock(snapshot, block, choice, start, planDate, reason = "") {
  if (choice === "tomorrow") {
    const completed = new Set(snapshot.completed_ids);
    return {
      schedule: snapshot.schedule.filter((item) => item.sourceId !== block.sourceId || completed.has(item.id)),
      taskOverrides: { ...(snapshot.task_overrides || {}), [block.sourceId]: { status: "deferred", scheduled_date: nextDateAfter(planDate), start_time: "", end_time: "" } },
    };
  }
  return {
    schedule: snapshot.schedule
      .map((item) => (item.id === block.id ? { ...item, start, end: start + block.duration, recovered: true, ...(reason ? { placementReason: reason } : {}) } : item))
      .sort((a, b) => a.start - b.start),
  };
}

// One new immutable revision of the day (DayPlan), on top of the current head.
export function planRevision({ date, head = null, snapshot, event, operationId, recordedAt }) {
  return {
    plan_date: date,
    parent_ids: head ? [head.operation_id] : [],
    operation_id: operationId,
    snapshot,
    event: { ...event, recorded_at: recordedAt },
  };
}
