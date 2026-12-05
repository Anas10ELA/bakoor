import assert from "node:assert/strict";
import test from "node:test";
import { createPlanOutbox, memoryScope } from "../src/lib/planOutbox.js";
import { buildPlanSnapshot, createDayPlanRepository } from "../src/lib/dayMemory.js";
import { createFocusMemory, recoveredTimer, canResumeFocus, focusProgress } from "../src/lib/focusMemory.js";
import { toggleSession } from "../src/lib/countdown.js";

function storage() {
  const data = new Map();
  return { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}
const block = { id: "study", sourceId: "task", title: "Study", kind: "task", start: 360, end: 390, duration: 30 };
const snapshot = () => buildPlanSnapshot({ schedule: [block], completedIds: new Set(), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "medium", language: "en", timezone: "Africa/Cairo" });
const request = (id = "one", parent_ids = []) => ({ operation_id: id, parent_ids, plan_date: "2026-11-14", snapshot: snapshot(), event: { type: "approve" } });
const scopeA = memoryScope(false, "user-a");

test("outboxes isolate accounts and demo, including after logout and returning", () => {
  const local = storage();
  createPlanOutbox(local, scopeA).put(request());
  assert.equal(createPlanOutbox(local, memoryScope(false, "user-b")).list().length, 0);
  assert.equal(createPlanOutbox(local, memoryScope(true)).list().length, 0);
  assert.notEqual(memoryScope(true), memoryScope(true, undefined, "showcase"));
  assert.equal(createPlanOutbox(local, scopeA).list()[0].request.operation_id, "one");
  assert.throws(() => memoryScope(false), /ACCOUNT_REQUIRED/);
});

test("reopening preserves request identity, parents and exact snapshot until verified acknowledgement", () => {
  const local = storage();
  const original = request("two", ["one"]);
  createPlanOutbox(local, scopeA).put(original);
  const reopened = createPlanOutbox(local, scopeA);
  const entry = reopened.list()[0];
  assert.deepEqual(entry.request, original);
  assert.throws(() => reopened.acknowledge(entry, request("wrong")), /OUTBOX_ACK_MISMATCH/);
  assert.equal(reopened.list().length, 1);
  reopened.acknowledge(entry, original);
  assert.equal(reopened.list().length, 0);
});

test("quota and silent write failures are explicit; operation IDs cannot be reused", () => {
  const local = storage();
  const outbox = createPlanOutbox(local, scopeA);
  outbox.put(request());
  assert.throws(() => outbox.put({ ...request(), event: { type: "different" } }), /OPERATION_REUSED/);
  local.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.throws(() => outbox.put(request("two")), /LOCAL_STORAGE_FAILED/);
  assert.equal(outbox.list().length, 1);
  local.setItem = () => {};
  assert.throws(() => outbox.put(request("three")), /LOCAL_STORAGE_FAILED/);
});

test("malformed local requests are retained and never silently skipped", () => {
  const local = storage();
  const outbox = createPlanOutbox(local, scopeA);
  outbox.put(request());
  const key = local.key(0);
  local.setItem(key, "not-json");
  assert.throws(() => outbox.list(), /INVALID_OUTBOX/);
  assert.equal(local.getItem(key), "not-json");
});

test("lost server response survives restart and retry without a duplicate revision", async () => {
  const local = storage();
  const records = [];
  let loseResponse = true;
  const repository = createDayPlanRepository({ list: async () => structuredClone(records), create: async (payload) => {
    records.push(structuredClone(payload));
    if (loseResponse) { loseResponse = false; throw new Error("NETWORK"); }
    return payload;
  } });
  createPlanOutbox(local, scopeA).put(request());
  await assert.rejects(repository.save(request()), /NETWORK/);
  const restored = createPlanOutbox(local, scopeA);
  const entry = restored.list()[0];
  restored.acknowledge(entry, await repository.save(entry.request));
  assert.equal(records.length, 1);
  assert.equal(restored.list().length, 0);
});

test("conflicting local branches remain until the chosen resolution is confirmed", () => {
  const local = storage();
  const outbox = createPlanOutbox(local, scopeA);
  outbox.put(request("branch-a"));
  outbox.put(request("branch-b"));
  const resolution = outbox.put(request("resolved", ["remote"]), ["branch-a", "branch-b"]);
  assert.equal(outbox.list().length, 3);
  const remove = local.removeItem;
  local.removeItem = (key) => { if (key.endsWith("branch-b")) throw new Error("DISK"); remove(key); };
  assert.throws(() => outbox.acknowledge(resolution, resolution.request), /DISK/);
  assert.ok(outbox.list().some((entry) => entry.request.operation_id === "resolved"));
  local.removeItem = remove;
  outbox.acknowledge(resolution, resolution.request);
  assert.equal(outbox.list().length, 0);
});

test("different dates and tabs never overwrite one another's queued operations", () => {
  const local = storage();
  const first = createPlanOutbox(local, scopeA);
  const second = createPlanOutbox(local, scopeA);
  first.put(request("one"));
  second.put({ ...request("two"), plan_date: "2026-11-15" });
  assert.equal(first.list().length, 2);
  assert.equal(first.list("2026-11-14").length, 1);
  assert.throws(() => first.put(request("three"), ["two"]), /INVALID_OUTBOX/);
});

test("focus recovery counts only the recorded checkpoint and resumes explicitly", () => {
  const local = storage();
  const focus = createFocusMemory(local, scopeA);
  let record = focus.start(block, "2026-11-14", "plan", 10000);
  record = focus.checkpoint(record, record.timer, 70000);
  const reopened = createFocusMemory(local, scopeA);
  assert.deepEqual(recoveredTimer(reopened.read(), 900000), { elapsedMs: 60000, startedAt: null });
  const resumed = reopened.resume(record, 900000);
  assert.deepEqual(resumed.timer, { elapsedMs: 60000, startedAt: 900000 });
  assert.notEqual(resumed.run_id, record.run_id);
});

test("paused focus survives reload and clock rollback never makes elapsed time negative", () => {
  const focus = createFocusMemory(storage(), scopeA);
  let record = focus.start(block, "2026-11-14", "plan", 10000);
  record = focus.checkpoint(record, toggleSession(record.timer, 40000), 40000);
  assert.equal(recoveredTimer(record, 100000).elapsedMs, 30000);
  assert.equal(recoveredTimer({ ...record, timer: { elapsedMs: 0, startedAt: 10000 } }, 5000).elapsedMs, 0);
});

test("focus sessions are account scoped and stale tabs cannot change or remove a resumed run", () => {
  const local = storage();
  const focus = createFocusMemory(local, scopeA);
  const first = focus.start(block, "2026-11-14", "plan", 10000);
  assert.equal(createFocusMemory(local, memoryScope(false, "user-b")).read(), null);
  const resumed = focus.resume(first, 20000);
  assert.throws(() => focus.checkpoint(first, first.timer, 30000), /FOCUS_CHANGED/);
  assert.throws(() => focus.remove(first), /FOCUS_CHANGED/);
  assert.equal(focus.read().run_id, resumed.run_id);
  focus.remove(resumed);
  assert.equal(focus.read(), null);
});

test("focus cannot resume into a changed date, reservation, source task or completed block", () => {
  const focus = createFocusMemory(storage(), scopeA);
  const record = focus.start(block, "2026-11-14", "plan");
  const saved = { plan_date: "2026-11-14", snapshot: snapshot() };
  assert.equal(canResumeFocus(record, saved, "2026-11-14"), true);
  assert.equal(canResumeFocus(record, saved, "2026-11-15"), false);
  saved.snapshot.schedule[0].sourceId = "other-task";
  assert.equal(canResumeFocus(record, saved, "2026-11-14"), false);
  saved.snapshot = snapshot();
  saved.snapshot.completed_ids = ["study"];
  assert.equal(canResumeFocus(record, saved, "2026-11-14"), false);
});

test("focus storage failure does not claim a session was saved or replace existing work", () => {
  const local = storage();
  const focus = createFocusMemory(local, scopeA);
  local.setItem = () => { throw new Error("QUOTA"); };
  assert.throws(() => focus.start(block, "2026-11-14", "plan"), /LOCAL_STORAGE_FAILED/);
  assert.equal(focus.read(), null);
});

test("focus memory uses the id maker it is given (the phone has no crypto.randomUUID)", () => {
  let next = 0;
  const focus = createFocusMemory(storage(), scopeA, () => `id-${++next}`);
  const record = focus.start(block, "2026-11-14", "plan", 10000);
  assert.equal(record.id, "id-1");
  assert.equal(record.run_id, "id-2");
  assert.equal(focus.resume(record, 20000).run_id, "id-3");
});

test("focus progress counts down, then shows overtime, and records at least one minute", () => {
  const start = focusProgress(30, 0);
  assert.equal(start.remainingSeconds, 1800);
  assert.equal(start.countdown.fraction, 1);
  assert.equal(start.overtime, false);
  assert.equal(start.minutes, 1);
  const half = focusProgress(30, 900);
  assert.equal(half.countdown.fraction, 0.5);
  assert.equal(half.minutes, 15);
  const over = focusProgress(30, 1830);
  assert.equal(over.overtime, true);
  assert.equal(over.remainingSeconds, -30);
  assert.equal(over.countdown.fraction, 0);
  assert.equal(over.minutes, 31);
});
