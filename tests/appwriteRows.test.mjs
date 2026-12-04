import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { APPWRITE_TABLES, fromRow, rowPermissions, tableId, toRow } from "../src/lib/appwriteRows.js";

// The app's rows in Appwrite (docs/native-app-plan.md §2.2).
const entitiesDir = new URL("../base44/entities/", import.meta.url);
const entities = Object.fromEntries(readdirSync(entitiesDir).filter((name) => name.endsWith(".jsonc")).map((name) => {
  const schema = JSON.parse(readFileSync(new URL(name, entitiesDir), "utf8").replace(/^\s*\/\/.*$/gm, ""));
  return [schema.name, schema];
}));

test("the same nine tables and columns as the website's Base44 entities", () => {
  assert.deepEqual(Object.keys(APPWRITE_TABLES).sort(), Object.keys(entities).sort());
  for (const [name, schema] of Object.entries(entities)) {
    assert.deepEqual(APPWRITE_TABLES[name].columns, Object.keys(schema.properties), name);
    // Nested objects are kept as JSON text; every object field is listed.
    const objects = Object.entries(schema.properties).filter(([, field]) => field.type === "object").map(([key]) => key);
    assert.deepEqual(APPWRITE_TABLES[name].json || [], objects, `${name} JSON columns`);
  }
  assert.equal(tableId("Task"), "task");
  assert.throws(() => tableId("Nope"), /UNKNOWN_ENTITY/);
});

test("every row is its owner's only; revisions cannot change; feedback is read-only to its sender", () => {
  assert.deepEqual(rowPermissions("Task", "u1"), ['read("user:u1")', 'update("user:u1")', 'delete("user:u1")']);
  assert.deepEqual(rowPermissions("DayPlan", "u1"), ['read("user:u1")', 'delete("user:u1")']);
  assert.deepEqual(rowPermissions("Feedback", "u1"), ['read("user:u1")']);
  // Base44 rules, read from the files: DayPlan update false, Feedback changed by admin only.
  assert.equal(entities.DayPlan.rls.update, false);
  assert.deepEqual(entities.Feedback.rls.update, { user_condition: { role: "admin" } });
  for (const bad of [null, "", 'u1")', "user:u1", "a".repeat(37)]) {
    assert.throws(() => rowPermissions("Task", bad), /USER_REQUIRED/, String(bad));
  }
});

test("a website record becomes row data: only its columns, nested objects as JSON text", () => {
  const task = { id: "abc", created_date: "2026-12-01", created_by: "someone", is_sample: true, title: "ورد", status: "planned", duration_minutes: 30, goal_id: null, description: undefined };
  assert.deepEqual(toRow("Task", task), { title: "ورد", status: "planned", duration_minutes: 30, goal_id: null });
  const rules = { offsets: { Fajr: 5 }, jumuah: { enabled: true, lead: 30 }, ramadan: "auto" };
  assert.equal(toRow("UserPreference", { display_name: "أنس", prayer_rules: rules }).prayer_rules, JSON.stringify(rules));
  assert.equal(toRow("UserPreference", { display_name: "أنس", prayer_rules: null }).prayer_rules, null);
  const plan = { plan_date: "2026-12-04", operation_id: "op1", parent_ids: [], revision: 1, snapshot: { schema_version: 1, schedule: [] } };
  assert.deepEqual(toRow("DayPlan", plan), { ...plan, snapshot: '{"schema_version":1,"schedule":[]}' });
  assert.deepEqual(toRow("Habit", { title: "قراءة", repeat_days: [0, 5] }).repeat_days, [0, 5], "arrays stay arrays");
});

test("a row comes back in the record shape the website's logic uses", () => {
  const row = { $id: "r1", $createdAt: "2026-12-04T10:00:00.000+00:00", $updatedAt: "2026-12-04T11:00:00.000+00:00", $permissions: ['read("user:u1")'], $tableId: "user_preference", $databaseId: "bakoor", display_name: "أنس", prayer_rules: '{"ramadan":"off"}', city: "Cairo" };
  const record = fromRow("UserPreference", row);
  assert.deepEqual(record, { id: "r1", created_date: row.$createdAt, updated_date: row.$updatedAt, display_name: "أنس", prayer_rules: { ramadan: "off" }, city: "Cairo" });
  assert.equal(fromRow("UserPreference", { ...row, prayer_rules: "{broken" }).prayer_rules, null, "broken JSON reads as absent");
  // Round trip: what is written is what is read.
  const review = { review_date: "2026-12-04", balance: { worship: "good" }, gratitude: ["أ", "ب"] };
  const back = fromRow("DailyReview", { $id: "x", ...toRow("DailyReview", review) });
  assert.deepEqual({ review_date: back.review_date, balance: back.balance, gratitude: back.gratitude }, review);
});
