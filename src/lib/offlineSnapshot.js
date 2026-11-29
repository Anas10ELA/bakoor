// The last account data loaded from Base44, kept on this device so Bakoor
// can open without a connection (read only). It belongs to one signed-in
// user, is replaced on every successful load, and is removed on sign-out or
// when the session expires. Anas approved keeping it on the device
// (2026-11-18).
export const OFFLINE_SNAPSHOT_KEY = "bakoor-offline-snapshot-v1";
export const OFFLINE_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const COLLECTIONS = ["tasks", "blocks", "habits", "habitLogs", "goals", "reviews", "preferences"];

// Only what the app shows about the person: no tokens, no email.
function minimalUser(user) {
  return { id: user.id, full_name: user.full_name || "", name: user.name || "" };
}

export function saveOfflineSnapshot(storage, user, data, now = Date.now()) {
  if (!storage || !user?.id || !data) return false;
  try {
    const collections = Object.fromEntries(COLLECTIONS.map((key) => [key, Array.isArray(data[key]) ? data[key] : []]));
    storage.setItem(OFFLINE_SNAPSHOT_KEY, JSON.stringify({ version: 1, user: minimalUser(user), data: collections, savedAt: now }));
    return true;
  } catch {
    // A full or blocked storage only means no offline copy this time.
    return false;
  }
}

// The saved copy, when it exists, is recent enough and (if given) belongs to
// that user; otherwise null.
export function readOfflineSnapshot(storage, { userId = null, now = Date.now() } = {}) {
  try {
    const parsed = JSON.parse(storage?.getItem(OFFLINE_SNAPSHOT_KEY) || "null");
    if (!parsed || parsed.version !== 1 || !parsed.user?.id || !parsed.data || !Number.isFinite(parsed.savedAt)) return null;
    if (now - parsed.savedAt > OFFLINE_MAX_AGE_MS || parsed.savedAt > now + 60000) return null;
    if (userId && parsed.user.id !== userId) return null;
    const data = Object.fromEntries(COLLECTIONS.map((key) => [key, Array.isArray(parsed.data[key]) ? parsed.data[key] : []]));
    return { user: parsed.user, data, savedAt: parsed.savedAt };
  } catch {
    return null;
  }
}

export function clearOfflineSnapshot(storage) {
  try {
    storage?.removeItem(OFFLINE_SNAPSHOT_KEY);
    storage?.removeItem("bakoor-plan-cache-v1");
    // The week strip's prayer dots belong to the account too (privacy.html
    // says signing out clears them from the device).
    storage?.removeItem("bakoor-prayer-week-v1");
  } catch { /* nothing to clear */ }
}

// The last saved day plan per date, so an approved plan can be seen
// offline. Kept for the most recent few days only; cleared with the account
// copy on sign-out.
export const PLAN_CACHE_KEY = "bakoor-plan-cache-v1";
const PLAN_CACHE_DAYS = 4;

function readPlanCache(storage) {
  try {
    const parsed = JSON.parse(storage?.getItem(PLAN_CACHE_KEY) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch { return {}; }
}

export function writeCachedPlan(storage, scope, date, record) {
  if (!storage || !record?.snapshot) return;
  try {
    const cache = readPlanCache(storage);
    cache[`${scope}|${date}`] = { plan_date: record.plan_date || date, operation_id: record.operation_id, revision: record.revision, parent_ids: record.parent_ids || [], snapshot: record.snapshot };
    const keep = Object.keys(cache).sort((a, b) => b.split("|")[1].localeCompare(a.split("|")[1])).slice(0, PLAN_CACHE_DAYS);
    storage.setItem(PLAN_CACHE_KEY, JSON.stringify(Object.fromEntries(keep.map((key) => [key, cache[key]]))));
  } catch { /* no offline copy this time */ }
}

export function readCachedPlan(storage, scope, date) {
  return readPlanCache(storage)[`${scope}|${date}`] || null;
}

// A failed request that looks like no connection (not a refusal by the server).
export function looksOffline(error, online = typeof navigator === "undefined" ? true : navigator.onLine) {
  if (online === false) return true;
  const status = Number(error?.status ?? error?.response?.status);
  if (Number.isFinite(status) && status > 0) return false;
  return /network|fetch|offline|timeout|abort/i.test(String(error?.message || error?.code || ""));
}

// Thrown for a change made while offline. The message is shown as is by
// forms that display the error text, so callers pass a readable one.
export class OfflineError extends Error {
  constructor(message = "OFFLINE_READ_ONLY") {
    super(message);
    this.code = "OFFLINE_READ_ONLY";
  }
}
