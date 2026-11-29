import { isValidTimeZone, zonedInstant } from "./zonedTime.js";

export function countdownState(totalSeconds, remainingSeconds, completed = false) {
  const total = Number.isFinite(totalSeconds) ? Math.max(0, totalSeconds) : 0;
  const remaining = Number.isFinite(remainingSeconds) ? Math.max(0, Math.min(total, remainingSeconds)) : 0;
  return {
    totalSeconds: total,
    remainingSeconds: completed ? 0 : Math.ceil(remaining),
    fraction: !completed && total > 0 ? remaining / total : 0,
    completed,
  };
}

// `now` is a plain Date (device clock) or a zoned clock view (the plan's
// city clock, see zonedTime.js). With a zoned view the remaining time is
// measured between real instants, so a block that spans a DST change counts
// down its real length (an hour more or less than its wall-clock length).
export function blockCountdown(block, now, completed = false, planDate) {
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
  const yesterday = `${yesterdayDate.getFullYear()}-${String(yesterdayDate.getMonth() + 1).padStart(2, "0")}-${String(yesterdayDate.getDate()).padStart(2, "0")}`;
  const secondOfDay = Number.isFinite(now.axisMinute)
    ? now.axisMinute * 60
    : now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds() + now.getMilliseconds() / 1000;
  // Yesterday's plan continues past midnight on the same axis (86400 + now).
  const second = planDate && planDate === yesterday ? 86400 + secondOfDay
    : planDate && planDate < date ? Number.POSITIVE_INFINITY
      : planDate && planDate > date ? -1
        : secondOfDay;
  const minute = second / 60;
  const zone = now.timeZone;
  const phase = completed ? "completed" : minute < block.start ? "upcoming" : minute >= block.end ? "elapsed" : "active";
  if (zone && isValidTimeZone(zone) && /^\d{4}-\d{2}-\d{2}$/.test(String(planDate || "")) && Number.isFinite(second) && second >= 0) {
    const startAt = zonedInstant(planDate, block.start, zone);
    const endAt = zonedInstant(planDate, block.end, zone);
    const total = Math.max(0, (endAt - startAt) / 1000);
    const remaining = phase === "upcoming" ? total : phase === "elapsed" ? 0 : (endAt - now.getTime()) / 1000;
    return { ...countdownState(total, remaining, completed), phase };
  }
  const state = countdownState((block.end - block.start) * 60, block.end * 60 - second, completed);
  return { ...state, phase };
}

export function formatCountdown(seconds) {
  const safe = Math.ceil(Math.max(0, Number.isFinite(seconds) ? seconds : 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor(safe % 3600 / 60);
  const rest = safe % 60;
  return (hours ? [hours, minutes, rest] : [minutes, rest]).map((value) => String(value).padStart(2, "0")).join(":");
}

// Derive elapsed time from timestamps; background throttling must not slow the clock.
export function sessionElapsedSeconds(session, now) {
  const runningMs = session.startedAt === null ? 0 : Math.max(0, now - session.startedAt);
  return Math.floor((session.elapsedMs + runningMs) / 1000);
}

export function toggleSession(session, now) {
  return session.startedAt === null
    ? { elapsedMs: session.elapsedMs, startedAt: now }
    : { elapsedMs: session.elapsedMs + Math.max(0, now - session.startedAt), startedAt: null };
}
