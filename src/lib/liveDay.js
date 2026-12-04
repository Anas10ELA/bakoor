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
import { buildHabitResultPayload } from "./habitOutcome.js";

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

// What marking a block done (or not done) changes in the day's snapshot.
// A task counts its planned minutes; a habit is logged at its full target
// (the website asks for the amount; the app's own check-in comes later).
export function markBlock(snapshot, block, done, { habit = null, logDate } = {}) {
  const completedIds = new Set(snapshot.completed_ids);
  const actualByBlock = { ...snapshot.actual_by_block };
  const habitResults = { ...(snapshot.habit_results || {}) };
  if (done) {
    completedIds.add(block.id);
    if (block.kind === "task" && block.sourceId && !actualByBlock[block.id]) actualByBlock[block.id] = block.duration;
    if (block.sourceHabitId && habit) {
      habitResults[habit.id] = buildHabitResultPayload({ habit, logDate, actualAmount: habit.target_amount, durationMinutes: block.duration });
      actualByBlock[block.id] = block.duration;
    }
  } else {
    completedIds.delete(block.id);
    delete actualByBlock[block.id];
    if (block.sourceHabitId && habitResults[block.sourceHabitId]) {
      habitResults[block.sourceHabitId] = { ...habitResults[block.sourceHabitId], actual_amount: 0, actual_duration_minutes: 0, completed_target: false, used_minimum: false };
    }
  }
  return { completedIds, actualByBlock, habitResults };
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
