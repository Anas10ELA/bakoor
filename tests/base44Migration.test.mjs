import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { migrationRows, readAccountExport } = await import("../src/lib/base44Migration.js");

function exportFile(data = {}, extra = {}) {
  const empty = { preferences: [], tasks: [], timeBlocks: [], habits: [], habitLogs: [], goals: [], dailyReviews: [], dayPlans: [] };
  return { format: "bakoor-account-export", version: 1, demo: false, data: { ...empty, ...data }, ...extra };
}

test("only a real account's «نزّل بياناتي» file is accepted", () => {
  assert.throws(() => readAccountExport({ format: "other", version: 1, data: {} }), /MIGRATION_NOT_AN_EXPORT/);
  assert.throws(() => readAccountExport(exportFile({}, { version: 2 })), /MIGRATION_UNKNOWN_VERSION/);
  assert.throws(() => readAccountExport(exportFile({}, { demo: true })), /MIGRATION_DEMO_EXPORT/);
  const missing = exportFile();
  delete missing.data.dayPlans;
  assert.throws(() => readAccountExport(missing), /MIGRATION_MISSING_COLLECTION/);
  assert.throws(() => migrationRows(exportFile(), "bad user!"), /APPWRITE_USER_REQUIRED/);
});

test("rows keep their Base44 ids, links and dates, for the new owner only", () => {
  const goal = { id: "64a1f0c2e4b0a1b2c3d4e5f6", title: "حفظ جزء عمّ", status: "active", created_date: "2026-10-01T08:00:00.000Z", updated_date: "2026-10-02T08:00:00.000Z" };
  const task = { id: "64a1f0c2e4b0a1b2c3d4e5f7", title: "مراجعة", status: "planned", goal_id: goal.id, scheduled_date: "2026-12-06", owner_email: "x@y.z" };
  const block = { id: "64a1f0c2e4b0a1b2c3d4e5f8", title: "مراجعة", block_type: "task", source_task_id: task.id };
  const plan = { id: "64a1f0c2e4b0a1b2c3d4e5f9", plan_date: "2026-12-06", revision: 1, parent_ids: [], event: { type: "start" }, snapshot: { blocks: [] } };
  const older = { id: "p1", city: "Cairo", updated_date: "2026-11-01T00:00:00.000Z" };
  const newer = { id: "p2", city: "Giza", prayer_rules: { fajr: true }, updated_date: "2026-12-01T00:00:00.000Z" };
  const { rows, skipped, counts } = migrationRows(exportFile({
    goals: [goal], tasks: [task, { ...task }, { id: "bad id", title: "x" }], timeBlocks: [block], dayPlans: [plan], preferences: [newer, older],
  }), "u1");

  // What others point to is written first; the settings last.
  assert.deepEqual(rows.map((row) => row.entity), ["Goal", "Task", "TimeBlock", "DayPlan", "UserPreference"]);
  assert.deepEqual(counts, { Goal: 1, Task: 1, TimeBlock: 1, DayPlan: 1, UserPreference: 1 });
  const byEntity = Object.fromEntries(rows.map((row) => [row.entity, row]));
  assert.equal(byEntity.Task.rowId, task.id);
  assert.equal(byEntity.Task.data.goal_id, goal.id);
  assert.equal(byEntity.Task.data.owner_email, undefined); // only the table's columns
  assert.equal(byEntity.TimeBlock.data.source_task_id, task.id);
  assert.equal(byEntity.Goal.data.$createdAt, goal.created_date);
  assert.equal(byEntity.Goal.data.$updatedAt, goal.updated_date);
  assert.equal(byEntity.DayPlan.data.snapshot, JSON.stringify(plan.snapshot));
  assert.deepEqual(byEntity.DayPlan.permissions, ['read("user:u1")', 'delete("user:u1")']);
  assert.deepEqual(byEntity.Task.permissions, ['read("user:u1")', 'update("user:u1")', 'delete("user:u1")']);
  // One preference: the latest.
  assert.equal(byEntity.UserPreference.rowId, "p2");
  assert.equal(byEntity.UserPreference.data.prayer_rules, JSON.stringify(newer.prayer_rules));
  assert.deepEqual(skipped.map(({ entity, reason }) => `${entity}:${reason}`).sort(), ["Task:badId", "Task:duplicate", "UserPreference:olderPreference"]);
});
