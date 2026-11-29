// Phase 4 (2026-11-18): the account copy kept on the device for offline use.
import { test } from "node:test";
import assert from "node:assert/strict";
import { OFFLINE_MAX_AGE_MS, OFFLINE_SNAPSHOT_KEY, OfflineError, clearOfflineSnapshot, looksOffline, readCachedPlan, readOfflineSnapshot, saveOfflineSnapshot, writeCachedPlan } from "../src/lib/offlineSnapshot.js";

const memoryStorage = () => {
  const data = new Map();
  return { getItem: (key) => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), data };
};
const user = { id: "u1", full_name: "Test", email: "private@example.com", access_token: "secret" };
const data = { tasks: [{ id: "t1", title: "Study" }], habits: [{ id: "h1" }], preferences: [{ id: "p1", city: "Cairo" }] };

test("the saved copy keeps the account data but no email or token", () => {
  const storage = memoryStorage();
  assert.equal(saveOfflineSnapshot(storage, user, data, 1000), true);
  const raw = storage.getItem(OFFLINE_SNAPSHOT_KEY);
  assert.ok(!raw.includes("private@example.com") && !raw.includes("secret"));
  const saved = readOfflineSnapshot(storage, { now: 2000 });
  assert.equal(saved.user.id, "u1");
  assert.deepEqual(saved.data.tasks, data.tasks);
  assert.deepEqual(saved.data.blocks, [], "missing collections read as empty");
  assert.equal(saved.savedAt, 1000);
});

test("a copy of another user, too old, or broken is not used", () => {
  const storage = memoryStorage();
  saveOfflineSnapshot(storage, user, data, 1000);
  assert.equal(readOfflineSnapshot(storage, { userId: "someone-else", now: 2000 }), null);
  assert.equal(readOfflineSnapshot(storage, { now: 1000 + OFFLINE_MAX_AGE_MS + 1 }), null);
  storage.setItem(OFFLINE_SNAPSHOT_KEY, "{broken");
  assert.equal(readOfflineSnapshot(storage), null);
  assert.equal(readOfflineSnapshot(null), null);
});

test("signing out removes the copy and the saved plans", () => {
  const storage = memoryStorage();
  saveOfflineSnapshot(storage, user, data);
  writeCachedPlan(storage, "scope", "2026-11-18", { operation_id: "op", snapshot: { schedule: [] } });
  clearOfflineSnapshot(storage);
  assert.equal(readOfflineSnapshot(storage), null);
  assert.equal(readCachedPlan(storage, "scope", "2026-11-18"), null);
});

test("saved day plans are kept for the most recent days only", () => {
  const storage = memoryStorage();
  ["2026-11-14", "2026-11-15", "2026-11-16", "2026-11-17", "2026-11-18"].forEach((date) => writeCachedPlan(storage, "s", date, { operation_id: date, snapshot: { schedule: [] } }));
  assert.equal(readCachedPlan(storage, "s", "2026-11-14"), null);
  assert.equal(readCachedPlan(storage, "s", "2026-11-18").operation_id, "2026-11-18");
});

test("a server refusal is not mistaken for being offline", () => {
  assert.equal(looksOffline({ status: 403 }, true), false);
  assert.equal(looksOffline(new TypeError("Failed to fetch"), true), true);
  assert.equal(looksOffline({ status: 500 }, false), true, "the browser says it is offline");
  assert.equal(new OfflineError("لا يمكن الحفظ").code, "OFFLINE_READ_ONLY");
});

test("a full storage does not break saving", () => {
  const full = { setItem: () => { throw new Error("QuotaExceeded"); }, getItem: () => null };
  assert.equal(saveOfflineSnapshot(full, user, data), false);
});
