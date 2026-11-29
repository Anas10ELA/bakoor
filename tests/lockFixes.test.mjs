import test from "node:test";
import assert from "node:assert/strict";
import { buildPlanSnapshot, createDayPlanRepository, sameSnapshot } from "../src/lib/dayMemory.js";
import { createPlanOutbox, memoryScope } from "../src/lib/planOutbox.js";

const block = { id: "study", sourceId: "task", title: "Study", kind: "task", start: 360, end: 390, duration: 30 };
const snapshot = (done = []) => buildPlanSnapshot({ schedule: [block], completedIds: new Set(done), actualByBlock: {}, dayStart: "04:00", dayEnd: "23:00", variant: "balanced", energy: "medium", language: "ar", timezone: "Africa/Cairo" });
const request = (id, parent_ids = [], snap = snapshot()) => ({ operation_id: id, parent_ids, plan_date: "2026-11-21", snapshot: snap, event: { type: "approve" } });
function storage() {
  const data = new Map();
  return { get length() { return data.size; }, key: (i) => [...data.keys()][i] ?? null, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
}
// The server drops empty values from what it stores.
const strip = (value) => JSON.parse(JSON.stringify(value, (_, item) => (item === null || (item && typeof item === "object" && !Array.isArray(item) && !Object.keys(item).length) ? undefined : item)));

test("a saved copy with empty values dropped is the same plan; a real change is not", () => {
  const snap = { ...snapshot(), task_overrides: {}, rescue: null };
  assert.equal(sameSnapshot(snap, strip(snap)), true);
  assert.equal(sameSnapshot(snapshot(), snapshot(["study"])), false);
});

test("resending a change the server stored in a normalised form is accepted and acknowledged", async () => {
  const records = [];
  const repo = createDayPlanRepository({ list: async () => records, create: async (payload) => { const r = strip({ ...payload, created_date: "2026-11-21T10:00:00" }); records.push(r); return r; } });
  const local = storage();
  const outbox = createPlanOutbox(local, memoryScope(false, "u"));
  const entry = outbox.put(request("one"));
  await repo.save(entry.request);
  const again = await repo.save(entry.request);
  outbox.acknowledge(entry, again);
  assert.equal(outbox.list().length, 0);
});

test("a list that lags behind a create is not a conflict", async () => {
  const lagging = createDayPlanRepository({ list: async () => [], create: async (payload) => payload });
  assert.equal((await lagging.save(request("one"))).operation_id, "one");
});

test("local copies can be discarded once the account moved past them", () => {
  const outbox = createPlanOutbox(storage(), memoryScope(false, "u"));
  outbox.put(request("old"));
  outbox.discard(["old"]);
  assert.equal(outbox.list().length, 0);
});
