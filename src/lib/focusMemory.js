import { countdownState, sessionElapsedSeconds, toggleSession } from "./countdown.js";

const fail = (code) => Object.assign(new Error(code), { code });
const keyFor = (scope) => `bakoor-focus-v1:${encodeURIComponent(scope)}`;

export function validateFocus(record, scope) {
  if (record?.schema_version !== 1 || record.scope !== scope || !record.id || !record.run_id || !/^\d{4}-\d{2}-\d{2}$/.test(record.plan_date) || !record.block?.id || typeof record.block.title !== "string" || !Number.isFinite(record.block.duration) || record.block.duration <= 0 || !record.timer || !Number.isFinite(record.timer.elapsedMs) || record.timer.elapsedMs < 0 || (record.timer.startedAt !== null && (!Number.isFinite(record.timer.startedAt) || record.timer.startedAt < 0)) || !Number.isFinite(record.checkpoint_at)) throw fail("INVALID_FOCUS");
  return record;
}

export function recoveredTimer(record, now = Date.now()) {
  // Only count up to the last recorded checkpoint, never assume time away was work.
  const checkpoint = Math.min(record.checkpoint_at, now);
  return { elapsedMs: sessionElapsedSeconds(record.timer, checkpoint) * 1000, startedAt: null };
}

// `makeId` lets the phone app pass its own id maker (Android has no
// crypto.randomUUID); the website keeps the default.
export function createFocusMemory(storage, scope, makeId = () => crypto.randomUUID()) {
  if (!scope) throw fail("ACCOUNT_REQUIRED");
  const key = keyFor(scope);
  const read = () => {
    const raw = storage.getItem(key);
    if (raw === null) return null;
    let record;
    try { record = JSON.parse(raw); } catch { throw fail("INVALID_FOCUS"); }
    return validateFocus(record, scope);
  };
  const write = (record) => {
    validateFocus(record, scope);
    try {
      storage.setItem(key, JSON.stringify(record));
      if (storage.getItem(key) !== JSON.stringify(record)) throw fail("LOCAL_STORAGE_FAILED");
      return record;
    } catch (error) { throw Object.assign(fail("LOCAL_STORAGE_FAILED"), { cause: error }); }
  };
  return {
    key, read,
    start(block, planDate, operationId, now = Date.now()) {
      if (read()) throw fail("FOCUS_EXISTS");
      return write({ schema_version: 1, scope, id: makeId(), run_id: makeId(), plan_date: planDate, plan_operation_id: operationId, block: { ...block }, timer: { elapsedMs: 0, startedAt: now }, checkpoint_at: now });
    },
    checkpoint(record, timer, now = Date.now()) {
      const current = read();
      if (current?.id !== record.id || current.run_id !== record.run_id) throw fail("FOCUS_CHANGED");
      return write({ ...current, timer, checkpoint_at: now });
    },
    resume(record, now = Date.now()) {
      const current = read();
      if (current?.id !== record.id || current.run_id !== record.run_id) throw fail("FOCUS_CHANGED");
      return write({ ...current, run_id: makeId(), timer: toggleSession(recoveredTimer(current, now), now), checkpoint_at: now });
    },
    remove(record) {
      const current = read();
      if (current && (current.id !== record.id || current.run_id !== record.run_id)) throw fail("FOCUS_CHANGED");
      storage.removeItem(key);
      if (storage.getItem(key) !== null) throw fail("LOCAL_STORAGE_FAILED");
    },
  };
}

export function canResumeFocus(record, saved, today) {
  if (!record || !saved || record.plan_date !== today || saved.plan_date !== record.plan_date || saved.snapshot.completed_ids.includes(record.block.id)) return false;
  const block = saved.snapshot.schedule.find((item) => item.id === record.block.id);
  return Boolean(block && ["sourceId", "sourceHabitId", "start", "end", "duration", "kind"].every((key) => block[key] === record.block[key]));
}

// The focus screen at a given elapsed time: the reservoir (never below empty),
// the signed time left (negative is overtime), and the minutes to record.
export function focusProgress(durationMinutes, elapsedSeconds) {
  const planned = Math.max(0, Number(durationMinutes) || 0) * 60;
  const remainingSeconds = planned - Math.max(0, elapsedSeconds);
  return {
    countdown: countdownState(planned, remainingSeconds),
    remainingSeconds,
    overtime: remainingSeconds < 0,
    minutes: Math.max(1, Math.round(Math.max(0, elapsedSeconds) / 60)),
  };
}
