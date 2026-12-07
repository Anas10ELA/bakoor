import { test } from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { applyChanges, createSyncedRecords, diffStores, failureKind, queueChange } = await import("../src/lib/offlineSync.js");

// A fake account on a fake server: rows by entity, a switch for the network,
// and failures to inject per call.
function fakeServer(rows = {}) {
  const server = { rows: structuredClone(rows), offline: false, calls: [], fail: [] };
  const net = (call) => {
    server.calls.push(call);
    if (server.offline) throw new TypeError("Network request failed");
    const index = server.fail.findIndex((rule) => rule.match(call));
    if (index >= 0) { const [rule] = server.fail.splice(index, 1); throw Object.assign(new Error(rule.message || "refused"), { code: rule.code }); }
  };
  const list = (entity) => (server.rows[entity] ||= []);
  server.remote = {
    list: async (entity) => { net(`list ${entity}`); return structuredClone(list(entity)); },
    create: async (entity, record) => {
      net(`create ${entity} ${record.id}`);
      if (list(entity).some((row) => row.id === record.id)) throw Object.assign(new Error("exists"), { code: 409 });
      list(entity).push(structuredClone(record));
    },
    update: async (entity, id, data) => {
      net(`update ${entity} ${id}`);
      const row = list(entity).find((item) => item.id === id);
      if (!row) throw Object.assign(new Error("not found"), { code: 404 });
      Object.assign(row, structuredClone(data));
    },
    remove: async (entity, id) => {
      net(`delete ${entity} ${id}`);
      const at = list(entity).findIndex((item) => item.id === id);
      if (at < 0) throw Object.assign(new Error("not found"), { code: 404 });
      list(entity).splice(at, 1);
    },
  };
  return server;
}
const memory = () => { const map = new Map(); return { map, get: (key) => map.get(key) ?? null, set: (key, value) => map.set(key, value), remove: (key) => map.delete(key) }; };
let ids = 0;
const engine = (server, storage = memory()) => createSyncedRecords({ storage, scope: "user-1", remote: server.remote, newId: () => `id${++ids}`, entities: ["Task", "HabitLog"] });
const user = { $id: "user-1" };

test("a change becomes field-level changes, folded where safe", () => {
  const before = { Task: [{ id: "a", title: "A", status: "planned", updated_date: "1" }, { id: "b", title: "B" }] };
  const after = { Task: [{ id: "a", title: "A", status: "completed", updated_date: "2" }, { id: "c", title: "C" }] };
  assert.deepEqual(diffStores(before, after), [
    { entity: "Task", op: "update", recordId: "a", data: { status: "completed" } },
    { entity: "Task", op: "create", recordId: "c", data: { id: "c", title: "C" } },
    { entity: "Task", op: "delete", recordId: "b" },
  ]);
  const create = { changeId: "1", entity: "Task", op: "create", recordId: "x", data: { id: "x", title: "X" } };
  const update = { changeId: "2", entity: "Task", op: "update", recordId: "x", data: { status: "completed" } };
  const remove = { changeId: "3", entity: "Task", op: "delete", recordId: "x" };
  // An edit to something not sent yet joins it; created and deleted here: gone.
  assert.deepEqual(queueChange([create], update), [{ ...create, data: { id: "x", title: "X", status: "completed" } }]);
  assert.deepEqual(queueChange(queueChange([create], update), remove), []);
  // What is being sent right now is never changed.
  assert.deepEqual(queueChange([create], update, new Set(["1"])), [create, update]);
  assert.deepEqual(queueChange([create], remove, new Set(["1"])), [create, remove]);
  // Edits waiting for a deleted record are dropped; the delete is sent.
  const edit = { ...update, recordId: "y", changeId: "4" };
  assert.deepEqual(queueChange([edit], { ...remove, recordId: "y" }), [{ ...remove, recordId: "y" }]);
  assert.deepEqual(applyChanges({ Task: [{ id: "y", title: "Y" }] }, [{ entity: "Task", op: "update", recordId: "y", data: { title: "Z" } }]), { Task: [{ id: "y", title: "Z" }] });
  assert.equal(failureKind(new TypeError("Network request failed")), "offline");
  assert.deepEqual([401, 404, 409, 429, 503, 400, 403].map((code) => failureKind({ code })), ["session", "gone", "exists", "retry", "retry", "rejected", "rejected"]);
});

test("offline: changes show at once, wait, and reach the account when back online", async () => {
  const server = fakeServer({ Task: [{ id: "t1", title: "Read", status: "planned" }] });
  const records = engine(server);
  await records.sync();
  server.offline = true;
  const made = await records.createRecord("Task", user, { title: "Write", status: "planned" });
  await records.updateRecord("Task", "t1", { status: "completed" });
  assert.deepEqual((await records.listRecords("Task")).map((task) => [task.title, task.status]), [["Read", "completed"], ["Write", "planned"]]);
  assert.equal((await records.sync()).state, "offline");
  assert.equal(records.status().pending, 2);
  assert.equal(server.rows.Task.length, 1, "nothing reached the server");
  server.offline = false;
  const done = await records.sync();
  assert.equal(done.state, "synced");
  assert.equal(done.pending, 0);
  assert.deepEqual(server.rows.Task.map((task) => [task.id, task.title, task.status]), [["t1", "Read", "completed"], [made.id, "Write", "planned"]]);
});

test("another device's edits arrive, and different fields of one record both survive", async () => {
  const server = fakeServer({ Task: [{ id: "t1", title: "Read", status: "planned" }] });
  const records = engine(server);
  await records.sync();
  server.offline = true;
  await records.updateRecord("Task", "t1", { status: "completed" });
  // Meanwhile, on another phone: the title is changed and a task is added.
  server.rows.Task[0].title = "Read a chapter";
  server.rows.Task.push({ id: "w1", title: "From another phone", status: "planned" });
  server.offline = false;
  const seen = [];
  records.subscribe((event) => seen.push(event.dataChanged));
  await records.sync();
  assert.deepEqual(server.rows.Task[0], { id: "t1", title: "Read a chapter", status: "completed" });
  assert.deepEqual((await records.listRecords("Task")).map((task) => task.title), ["Read a chapter", "From another phone"]);
  assert.ok(seen.includes(true), "the screens are told to read again");
  const wrote = [];
  records.subscribe((event) => wrote.push(event.wrote));
  await records.updateRecord("Task", "t1", { title: "Read two chapters" });
  assert.deepEqual(wrote, [true], "a change made here is marked, to be sent soon");
});

test("an edit made while its record is being sent is not lost", async () => {
  const server = fakeServer({ Task: [] });
  const records = engine(server);
  await records.sync();
  const made = await records.createRecord("Task", user, { title: "Pray on time", status: "planned" });
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const create = server.remote.create;
  server.remote.create = async (...args) => { await gate; return create(...args); };
  const running = records.sync();
  await new Promise((resolve) => setTimeout(resolve, 0));
  await records.updateRecord("Task", made.id, { status: "completed" });
  release();
  await running;
  await records.sync();
  assert.equal(server.rows.Task[0].status, "completed");
  assert.equal(records.status().pending, 0);
});

test("the server's answers: gone, already there, refused, signed out", async () => {
  const server = fakeServer({ Task: [{ id: "t1", title: "A" }, { id: "t2", title: "B" }] });
  const records = engine(server);
  await records.sync();
  server.offline = true;
  await records.updateRecord("Task", "t1", { title: "A2" });
  await records.updateRecord("Task", "t2", { title: "B2" });
  await records.createRecord("Task", user, { title: "C" });
  server.offline = false;
  server.rows.Task.splice(0, 1); // t1 deleted on another phone
  server.fail.push({ match: (call) => call === "update Task t2", code: 400, message: "Invalid document structure" });
  const result = await records.sync();
  assert.equal(result.state, "synced", "one refused change does not hold the rest back");
  assert.equal(result.rejected, 1);
  assert.equal(records.rejectedChanges()[0].code, 400);
  assert.deepEqual(server.rows.Task.map((task) => task.title), ["B", "C"]);
  // Sent before, answer lost: the create is already there (409) and is done.
  const d = await records.createRecord("Task", user, { title: "D" });
  server.rows.Task.push({ id: d.id, title: "D" });
  assert.equal((await records.sync()).state, "synced");
  assert.equal(server.rows.Task.filter((task) => task.id === d.id).length, 1);
  // Signed out elsewhere (401): the change waits for the next sign-in.
  await records.createRecord("Task", user, { title: "E" });
  server.fail.push({ match: (call) => call.startsWith("create Task"), code: 401 });
  assert.equal((await records.sync()).state, "session", "kept until signed in again");
  assert.equal(records.status().pending, 1);
  assert.equal((await records.sync()).state, "synced");
  assert.ok(server.rows.Task.some((task) => task.title === "E"));
});

test("a restart keeps what was not sent; the first read needs the account once", async () => {
  const storage = memory();
  const server = fakeServer({ Task: [{ id: "t1", title: "A" }] });
  await engine(server, storage).sync();
  server.offline = true;
  const first = engine(server, storage);
  await first.updateRecord("Task", "t1", { title: "A2" });
  const again = engine(server, storage);
  assert.equal(again.status().pending, 1);
  assert.equal((await again.listRecords("Task"))[0].title, "A2");
  server.offline = false;
  await again.sync();
  assert.equal(server.rows.Task[0].title, "A2");
  // A new phone, offline: nothing to show yet.
  const fresh = fakeServer({ Task: [] });
  fresh.offline = true;
  await assert.rejects(() => engine(fresh).loadDayData("2026-12-07"), { code: "OFFLINE" });
  // Signing out clears this account's copy and its waiting changes.
  again.clear();
  assert.equal(storage.map.size, 0);
});

test("a change sent without reading back stays on screen; a read asked meanwhile still happens", async () => {
  const server = fakeServer({ Task: [] });
  const records = engine(server);
  await records.sync();
  const made = await records.createRecord("Task", user, { title: "Fajr walk", status: "planned" });
  server.calls.length = 0;
  await records.sync({ pullAfter: false });
  assert.deepEqual(server.calls, [`create Task ${made.id}`], "sent, nothing read");
  assert.deepEqual((await records.listRecords("Task")).map((task) => task.title), ["Fajr walk"]);
  // A full sync asked for while a send-only one runs is not lost, even when
  // another send-only call follows it.
  await records.updateRecord("Task", made.id, { status: "completed" });
  server.rows.Task.push({ id: "w2", title: "From another phone" });
  const sending = records.sync({ pullAfter: false });
  const full = records.sync();
  const sendingAgain = records.sync({ pullAfter: false });
  await Promise.all([sending, full, sendingAgain]);
  assert.ok(server.calls.includes("list Task"), "the account was read");
  assert.deepEqual((await records.listRecords("Task")).map((task) => [task.title, task.status ?? null]), [["Fajr walk", "completed"], ["From another phone", null]]);
});

test("the day's data comes newest first, as Appwrite's sorted queries gave it", async () => {
  const server = fakeServer({
    Task: [{ id: "a", status: "completed", updated_date: "2026-12-01" }, { id: "b", status: "completed", updated_date: "2026-12-05" }],
    HabitLog: [],
  });
  const records = createSyncedRecords({ storage: memory(), scope: "user-1", remote: server.remote, newId: () => `id${++ids}`, entities: ["Task", "HabitLog", "UserPreference", "DailyReview"] });
  server.rows.UserPreference = [{ id: "p2", updated_date: "2026-12-06", country: "Egypt" }, { id: "p1", updated_date: "2026-11-01", country: "Syria" }];
  server.rows.DailyReview = [{ id: "r1", created_date: "2026-12-01" }, { id: "r2", created_date: "2026-12-06" }];
  const day = await records.loadDayData("2026-12-07");
  assert.equal(day.preference.country, "Egypt");
  assert.deepEqual(day.doneTasks.map((task) => task.id), ["b", "a"]);
  assert.deepEqual(day.reviews.map((review) => review.id), ["r2", "r1"]);
});
