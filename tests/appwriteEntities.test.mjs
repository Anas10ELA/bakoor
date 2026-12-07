import { register } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

register("./aliasHooks.mjs", import.meta.url);
const { createAppwriteEntities, sortQueries, withStatus } = await import("../src/lib/appwriteEntities.js");
const { APPWRITE_TABLES } = await import("../src/lib/appwriteRows.js");
const { listAllRecords } = await import("../src/lib/reliability.js");
const { Query } = await import("appwrite");

// The website's data layer on Appwrite (docs/website-move-plan.md, W1),
// against a fake TablesDB that reads Appwrite's own query strings.
function fakeTables() {
  const rows = new Map();
  const calls = [];
  let clock = 0;
  const key = (tableId, rowId) => `${tableId}/${rowId}`;
  const notFound = () => Object.assign(new Error("Row not found"), { code: 404, type: "row_not_found" });
  const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  return {
    rows,
    calls,
    async listRows({ databaseId, tableId, queries }) {
      calls.push({ op: "list", databaseId, tableId, queries });
      let list = [...rows.values()].filter((row) => row.$tableId === tableId);
      const parsed = queries.map((query) => JSON.parse(query));
      for (const query of parsed.filter((item) => item.method === "equal")) list = list.filter((row) => query.values.includes(row[query.attribute]));
      const orders = parsed.filter((item) => item.method.startsWith("order"));
      // Like a database, rows with equal sort values come in no fixed order:
      // a different shuffle on every call.
      let seed = calls.length * 7919;
      for (let index = list.length - 1; index > 0; index--) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        const other = seed % (index + 1);
        [list[index], list[other]] = [list[other], list[index]];
      }
      list.sort((a, b) => {
        for (const order of orders) {
          const result = compare(a[order.attribute], b[order.attribute]) * (order.method === "orderDesc" ? -1 : 1);
          if (result) return result;
        }
        return 0;
      });
      const offset = parsed.find((item) => item.method === "offset")?.values[0] || 0;
      const limit = parsed.find((item) => item.method === "limit")?.values[0] ?? 25;
      return { total: list.length, rows: list.slice(offset, offset + limit) };
    },
    async createRow({ tableId, rowId, data, permissions }) {
      calls.push({ op: "create", tableId, rowId, data, permissions });
      if (rows.has(key(tableId, rowId))) throw Object.assign(new Error("exists"), { code: 409, type: "row_already_exists" });
      const at = new Date(Date.UTC(2026, 11, 7, 0, 0, clock++)).toISOString();
      const row = { $id: rowId, $tableId: tableId, $createdAt: at, $updatedAt: at, $permissions: permissions, ...data };
      rows.set(key(tableId, rowId), row);
      return { ...row };
    },
    async updateRow({ tableId, rowId, data }) {
      calls.push({ op: "update", tableId, rowId, data });
      const row = rows.get(key(tableId, rowId));
      if (!row) throw notFound();
      Object.assign(row, data, { $updatedAt: new Date(Date.UTC(2026, 11, 8, 0, 0, clock++)).toISOString() });
      return { ...row };
    },
    async getRow({ tableId, rowId }) {
      calls.push({ op: "get", tableId, rowId });
      const row = rows.get(key(tableId, rowId));
      if (!row) throw notFound();
      return { ...row };
    },
    async deleteRow({ tableId, rowId }) {
      calls.push({ op: "delete", tableId, rowId });
      if (!rows.delete(key(tableId, rowId))) throw notFound();
    },
  };
}

function setup() {
  const tables = fakeTables();
  let next = 0;
  const entities = createAppwriteEntities({ tables, Query, newId: () => `new${++next}`, userId: async () => "user1" });
  return { tables, entities };
}

test("every Base44 entity the website uses is there, with the five methods", () => {
  const { entities } = setup();
  assert.deepEqual(Object.keys(entities).sort(), Object.keys(APPWRITE_TABLES).sort());
  for (const name of ["UserPreference", "Task", "TimeBlock", "Habit", "HabitLog", "Goal", "DailyReview", "DayPlan", "Feedback"]) {
    for (const method of ["list", "filter", "create", "update", "delete"]) assert.equal(typeof entities[name][method], "function", `${name}.${method}`);
  }
});

test("a record goes in and comes back in the website's shape, owner-only", async () => {
  const { tables, entities } = setup();
  const created = await entities.UserPreference.create({ city: "Riyadh", prayer_rules: { fajr: 18 }, onboarding_complete: true, created_by: "someone" });
  assert.equal(created.id, "new1");
  assert.equal(created.city, "Riyadh");
  assert.deepEqual(created.prayer_rules, { fajr: 18 });
  assert.equal(created.onboarding_complete, true);
  assert.ok(created.created_date && created.updated_date);
  assert.equal("created_by" in created, false);
  const stored = tables.calls.find((item) => item.op === "create");
  assert.equal(stored.tableId, "user_preference");
  assert.equal(stored.data.prayer_rules, '{"fajr":18}');
  assert.deepEqual(stored.permissions, ['read("user:user1")', 'update("user:user1")', 'delete("user:user1")']);
  // The tables' own rights: a day plan never changes, feedback is read only.
  await entities.DayPlan.create({ plan_date: "2026-12-07", operation_id: "op1", snapshot: { a: 1 } });
  await entities.Feedback.create({ message: "hi" });
  assert.deepEqual(tables.calls.filter((item) => item.op === "create").slice(1).map((item) => item.permissions), [
    ['read("user:user1")', 'delete("user:user1")'],
    ['read("user:user1")'],
  ]);
});

test("create keeps a given id when it is a valid row id, else makes one", async () => {
  const { entities } = setup();
  assert.equal((await entities.Task.create({ id: "6a57abc0123", title: "A" })).id, "6a57abc0123");
  assert.equal((await entities.Task.create({ id: "_bad id", title: "B" })).id, "new1");
  assert.equal((await entities.Task.create({ title: "C" })).id, "new2");
});

test("without a signed-in account nothing is created", async () => {
  const tables = fakeTables();
  const entities = createAppwriteEntities({ tables, Query, newId: () => "x", userId: async () => "" });
  await assert.rejects(entities.Task.create({ title: "A" }), /APPWRITE_USER_REQUIRED/);
  assert.equal(tables.rows.size, 0);
});

test("update changes only the given fields and returns the whole record; delete removes it", async () => {
  const { tables, entities } = setup();
  const task = await entities.Task.create({ title: "Read", status: "todo", duration_minutes: 30 });
  const updated = await entities.Task.update(task.id, { status: "done", id: "ignored", updated_date: "ignored" });
  assert.deepEqual(tables.calls.at(-1).data, { status: "done" });
  assert.equal(updated.title, "Read");
  assert.equal(updated.status, "done");
  assert.notEqual(updated.updated_date, task.updated_date);
  // Nothing to change: the record is read, not written.
  assert.equal((await entities.Task.update(task.id, { id: "x" })).status, "done");
  assert.equal(tables.calls.at(-1).op, "get");
  await entities.Task.delete(task.id);
  assert.deepEqual(await entities.Task.list(), []);
});

test("sort is Base44's: a field, '-' for newest first, ties by id", () => {
  assert.deepEqual(sortQueries("Task", "-created_date", Query).map((item) => JSON.parse(item)), [
    { method: "orderDesc", attribute: "$createdAt" },
    { method: "orderAsc", attribute: "$id" },
  ]);
  assert.deepEqual(JSON.parse(sortQueries("Task", undefined, Query)[0]), { method: "orderAsc", attribute: "$createdAt" });
  assert.deepEqual(JSON.parse(sortQueries("Task", "start_time", Query)[0]), { method: "orderAsc", attribute: "start_time" });
  assert.deepEqual(sortQueries("Task", "id", Query).length, 1);
  assert.throws(() => sortQueries("Task", "-nonexistent", Query), /APPWRITE_UNKNOWN_FIELD/);
});

test("listAllRecords reads every page, newest first, with no record twice", async () => {
  const { tables, entities } = setup();
  for (let index = 0; index < 230; index++) await entities.HabitLog.create({ habit_id: "h", log_date: `2026-01-${String(index % 28 + 1).padStart(2, "0")}` });
  // Same creation time for a run of rows: the id breaks the tie.
  for (const row of [...tables.rows.values()].slice(0, 40)) row.$createdAt = "2026-01-01T00:00:00.000Z";
  const all = await listAllRecords(entities.HabitLog, { sort: "-created_date" });
  assert.equal(all.length, 230);
  assert.equal(new Set(all.map((item) => item.id)).size, 230);
  const pages = tables.calls.filter((item) => item.op === "list").map((item) => item.queries.map((query) => JSON.parse(query)));
  assert.deepEqual(pages.map((queries) => queries.find((query) => query.method === "offset")?.values[0] ?? 0), [0, 100, 200]);
  assert.ok(pages.every((queries) => queries.find((query) => query.method === "limit").values[0] === 100));
});

test("filter matches fields exactly, as the habit log lookup needs", async () => {
  const { entities } = setup();
  await entities.HabitLog.create({ habit_id: "h1", log_date: "2026-12-07", completed_target: true });
  await entities.HabitLog.create({ habit_id: "h1", log_date: "2026-12-06" });
  await entities.HabitLog.create({ habit_id: "h2", log_date: "2026-12-07" });
  const found = await entities.HabitLog.filter({ habit_id: "h1", log_date: "2026-12-07" });
  assert.equal(found.length, 1);
  assert.equal(found[0].completed_target, true);
  assert.equal((await entities.HabitLog.filter({ log_date: ["2026-12-06", "2026-12-07"] }, "-created_date")).length, 3);
  await assert.rejects(entities.HabitLog.filter({ owner: "x" }), /APPWRITE_UNKNOWN_FIELD/);
});

test("Appwrite's errors keep their code and gain the status the website reads", async () => {
  const { entities } = setup();
  await assert.rejects(entities.Task.update("missing", { title: "x" }), (error) => error.status === 404 && error.code === 404);
  assert.equal(withStatus(Object.assign(new Error("Failed to fetch"), { code: 0 })).status, undefined);
  const session = withStatus(Object.assign(new Error("unauthorized"), { code: 401 }));
  assert.equal(session.status, 401);
});
