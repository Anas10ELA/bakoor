import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPlanSnapshot, createDayPlanRepository, planHeads, taskProgress, validateSnapshot } from "../src/lib/dayMemory.js";

const blocks = [
  { id: "a", sourceId: "task", title: "Study", kind: "task", start: 400, end: 430, duration: 30 },
  { id: "b", sourceId: "task", title: "Study", kind: "task", start: 500, end: 530, duration: 30 },
];
const task = { id: "task", title: "Study", status: "planned", duration_minutes: 60, scheduled_date: "2026-11-10" };
const snapshot = (overrides = {}) => buildPlanSnapshot({ schedule: blocks, completedIds: new Set(), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "full", energy: "medium", language: "en", timezone: "Africa/Cairo", tasks: [task], ...overrides });
const request = (operation_id, parent_ids = [], state = snapshot()) => ({ operation_id, parent_ids, plan_date: "2026-11-10", snapshot: state, event: { type: "approve" } });
function fixture() {
  const records = [];
  const adapter = { list: async () => structuredClone(records), create: async (payload) => {
    const record = structuredClone({ ...payload, id: payload.operation_id, created_date: new Date().toISOString() });
    records.push(record);
    return record;
  } };
  return { records, adapter, repository: createDayPlanRepository(adapter) };
}

test("snapshot restores exact custom timing, bounds, completion and measured minutes", () => {
  const saved = snapshot({ schedule: [{ ...blocks[0], start: 600, end: 630 }], completedIds: new Set(["a"]), actualByBlock: { a: 27 } });
  const restored = validateSnapshot(JSON.parse(JSON.stringify(saved)));
  assert.equal(restored.schedule[0].start, 600);
  assert.equal(restored.day_start, "04:00");
  assert.deepEqual(restored.completed_ids, ["a"]);
  assert.equal(restored.actual_by_block.a, 27);
});

test("approval and reloading return the same revision", async () => {
  const { repository } = fixture();
  const saved = await repository.save(request("one"));
  assert.deepEqual(await repository.load("2026-11-10"), [saved]);
});

test("retries with the same operation ID never add another revision", async () => {
  const { repository, records } = fixture();
  const operation = request("one");
  await repository.save(operation);
  await repository.save(operation);
  assert.equal(records.length, 1);
});

test("a lost response after a committed write is safe to retry", async () => {
  const { adapter, records } = fixture();
  const original = adapter.create;
  let first = true;
  adapter.create = async (payload) => {
    const value = await original(payload);
    if (first) { first = false; throw new Error("NETWORK"); }
    return value;
  };
  const repository = createDayPlanRepository(adapter);
  await assert.rejects(repository.save(request("one")), /NETWORK/);
  await repository.save(request("one"));
  assert.equal(records.length, 1);
});

test("stale writers cannot overwrite a newer saved revision", async () => {
  const { repository, records } = fixture();
  await repository.save(request("one"));
  await repository.save(request("two", ["one"]));
  await assert.rejects(repository.save(request("stale", ["one"])), (error) => error.code === "PLAN_CONFLICT");
  assert.equal(records.length, 2);
});

test("simultaneous writers preserve both branches until explicit resolution", async () => {
  const { adapter, records } = fixture();
  const repository = createDayPlanRepository(adapter);
  await repository.save(request("root"));
  const a = { ...request("branch-a", ["root"]), revision: 2 };
  const b = { ...request("branch-b", ["root"], snapshot({ completedIds: new Set(["a"]) })), revision: 2 };
  await Promise.all([adapter.create(a), adapter.create(b)]);
  assert.equal((await repository.load("2026-11-10")).length, 2);
  await repository.save(request("resolved", ["branch-a", "branch-b"], b.snapshot));
  assert.equal(records.length, 4);
  assert.equal(planHeads(records)[0].operation_id, "resolved");
});

test("conflicting reuse of an operation ID is rejected", async () => {
  const { repository } = fixture();
  await repository.save(request("one"));
  await assert.rejects(repository.save(request("one", [], snapshot({ completedIds: new Set(["a"]) }))), /OPERATION_REUSED/);
});

test("partial sessions do not complete the entire task", () => {
  const state = snapshot({ completedIds: new Set(["a"]), actualByBlock: { a: 25 } });
  // The rest stays open with only the minutes that are left (audit 2, item 8).
  assert.deepEqual(taskProgress(state, [task], task.scheduled_date)[0].changes, { actual_minutes: 25, status: "in_progress", duration_minutes: 30 });
});

test("full completion and repeated projection use absolute totals", () => {
  const state = snapshot({ completedIds: new Set(["a", "b"]), actualByBlock: { a: 25, b: 35 } });
  const first = taskProgress(state, [task], task.scheduled_date)[0].changes;
  assert.deepEqual(first, { actual_minutes: 60, status: "completed" });
  assert.deepEqual(taskProgress(state, [{ ...task, ...first }], task.scheduled_date)[0].changes, first);
});

test("undo removes only that session's contribution", () => {
  const baseline = snapshot({ tasks: [{ ...task, actual_minutes: 8 }] });
  const state = snapshot({ previous: baseline, completedIds: new Set(["b"]), actualByBlock: { b: 35 } });
  assert.equal(taskProgress(state, [task], task.scheduled_date)[0].changes.actual_minutes, 43);
});

test("a minimum version is not misreported as full completion", () => {
  const state = snapshot({ schedule: [{ ...blocks[0], isMinimum: true }], completedIds: new Set(["a"]), actualByBlock: { a: 10 } });
  assert.equal(taskProgress(state, [task], task.scheduled_date)[0].changes.status, "in_progress");
});

test("untimed completion does not invent measured minutes", () => {
  const state = snapshot({ completedIds: new Set(["a", "b"]) });
  assert.equal(taskProgress(state, [task], task.scheduled_date)[0].changes.actual_minutes, 0);
});

test("invalid, duplicate and dangling block data is rejected", () => {
  assert.throws(() => snapshot({ schedule: [blocks[0], blocks[0]] }), /INVALID_PLAN/);
  assert.throws(() => snapshot({ schedule: [{ ...blocks[0], start: NaN }] }), /INVALID_PLAN/);
  const state = snapshot();
  state.completed_ids = ["missing"];
  assert.throws(() => validateSnapshot(state), /INVALID_PLAN/);
});

test("replanning removes dangling progress but retains task baselines and habit results", () => {
  const previous = snapshot({ completedIds: new Set(["a"]), actualByBlock: { a: 25 }, habitResults: { habit: { actual_amount: 2 } } });
  const next = snapshot({ previous, schedule: [blocks[1]], completedIds: new Set(["a"]), actualByBlock: { a: 25 } });
  assert.deepEqual(next.completed_ids, []);
  assert.deepEqual(next.actual_by_block, {});
  assert.equal(next.habit_results.habit.actual_amount, 2);
  assert.deepEqual(next.task_baselines, previous.task_baselines);
});

test("a deferred task is projected without resetting later independent changes", () => {
  const state = snapshot({ taskOverrides: { task: { status: "deferred", scheduled_date: "2026-11-11" } } });
  assert.equal(taskProgress(state, [task], task.scheduled_date)[0].changes.scheduled_date, "2026-11-11");
  assert.deepEqual(taskProgress(state, [{ ...task, scheduled_date: "2026-11-13" }], task.scheduled_date), []);
});

test("deferred tasks can be completed on their new day", () => {
  const deferred = { ...task, status: "deferred", scheduled_date: "2026-11-11" };
  const state = snapshot({ tasks: [deferred], completedIds: new Set(["a", "b"]), actualByBlock: { a: 30, b: 25 } });
  assert.equal(taskProgress(state, [deferred], "2026-11-11")[0].changes.status, "completed");
});

test("server object-key ordering does not break an idempotent retry", async () => {
  const { repository, records } = fixture();
  await repository.save(request("one"));
  records[0].snapshot = Object.fromEntries(Object.entries(records[0].snapshot).reverse());
  await repository.save(request("one"));
  assert.equal(records.length, 1);
});
