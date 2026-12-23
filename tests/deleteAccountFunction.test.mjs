import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";

register("./aliasHooks.mjs", import.meta.url);
const { DATABASE_ID, TABLE_IDS, deleteAccount, ownedBy } = await import("../functions/delete-account/src/deleteAccount.js");
const { DELETE_ACCOUNT_FUNCTION, deleteOrRequest, deletionErrorKey, runAccountDeletion } = await import("../src/lib/accountDeletion.js");
const { APPWRITE_TABLES } = await import("../src/lib/appwriteRows.js");
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// Query as node-appwrite builds it, enough for the fake to page.
const Query = {
  limit: (n) => JSON.stringify({ method: "limit", values: [n] }),
  cursorAfter: (id) => JSON.stringify({ method: "cursorAfter", values: [id] }),
};
const perms = (uid) => [`read("user:${uid}")`, `update("user:${uid}")`, `delete("user:${uid}")`];
const notFound = () => Object.assign(new Error("Row not found"), { code: 404 });

// A database where `asUser` sees what row security lets `viewer` read and
// `asServer` sees everything (the ephemeral key).
function fakeAppwrite(rowsByTable, { viewer, users = new Set([viewer]), visibleToViewer = (row) => row.$permissions.some((p) => p.includes(`"user:${viewer}"`)) } = {}) {
  const tables = new Map(Object.entries(rowsByTable).map(([table, rows]) => [table, rows.map((row) => ({ ...row }))]));
  const calls = { list: [], deleteRow: [], deleteUser: [] };
  const asUser = {
    listRows: async ({ databaseId, tableId, queries }) => {
      assert.equal(databaseId, DATABASE_ID);
      calls.list.push({ tableId, queries });
      if (!users.has(viewer)) throw Object.assign(new Error("Unauthorized"), { code: 401 });
      const parsed = queries.map((query) => JSON.parse(query));
      const limit = parsed.find((query) => query.method === "limit").values[0];
      const after = parsed.find((query) => query.method === "cursorAfter")?.values[0];
      const visible = (tables.get(tableId) || []).filter(visibleToViewer);
      const start = after ? visible.findIndex((row) => row.$id === after) + 1 : 0;
      return { total: visible.length, rows: visible.slice(start, start + limit) };
    },
  };
  const asServer = {
    tables: {
      deleteRow: async ({ databaseId, tableId, rowId }) => {
        assert.equal(databaseId, DATABASE_ID);
        calls.deleteRow.push(`${tableId}/${rowId}`);
        const rows = tables.get(tableId) || [];
        const at = rows.findIndex((row) => row.$id === rowId);
        if (at < 0) throw notFound();
        rows.splice(at, 1);
      },
    },
    users: {
      delete: async ({ userId }) => {
        calls.deleteUser.push(userId);
        if (!users.delete(userId)) throw Object.assign(new Error("User not found"), { code: 404 });
      },
    },
  };
  // Account.get on the session: the viewer, while their account exists.
  const whoAmI = async () => { if (!users.has(viewer)) throw Object.assign(new Error("Unauthorized"), { code: 401 }); return { $id: viewer }; };
  return { tables, users, calls, asUser, asServer, whoAmI };
}

test("the function's nine tables are the apps' nine tables", () => {
  assert.deepEqual([...TABLE_IDS].sort(), Object.values(APPWRITE_TABLES).map((table) => table.id).sort());
  assert.equal(TABLE_IDS.length, 9);
});

test("deletes every row of the caller in every table, then the account; nobody else's", async () => {
  const rowsByTable = Object.fromEntries(TABLE_IDS.map((table) => [table, [
    { $id: `${table}-mine`, $permissions: perms("u1") },
    { $id: `${table}-theirs`, $permissions: perms("u2") },
  ]]));
  const db = fakeAppwrite(rowsByTable, { viewer: "u1", users: new Set(["u1", "u2"]) });
  const result = await deleteAccount({ userId: "u1", whoAmI: db.whoAmI, asUser: db.asUser, asServer: db.asServer, Query });
  assert.equal(result.total, 9);
  for (const table of TABLE_IDS) {
    assert.equal(result.deleted[table], 1, table);
    assert.deepEqual(db.tables.get(table).map((row) => row.$id), [`${table}-theirs`], table);
  }
  assert.deepEqual(db.calls.deleteUser, ["u1"]);
  assert.deepEqual([...db.users], ["u2"]);
  assert.ok(db.calls.deleteRow.length === 9 && db.calls.deleteRow.every((id) => id.endsWith("-mine")));
});

test("Feedback rows (the person may only read them) go too, with the function's key", async () => {
  const feedback = [{ $id: "f1", $permissions: [`read("user:u1")`] }, { $id: "f2", $permissions: [`read("team:admins")`] }];
  // An admin sees every note through the team's table-wide right, but only
  // notes whose permissions name them are theirs.
  const db = fakeAppwrite({ feedback }, { viewer: "u1", visibleToViewer: () => true });
  const result = await deleteAccount({ userId: "u1", whoAmI: db.whoAmI, asUser: db.asUser, asServer: db.asServer, Query });
  assert.equal(result.deleted.feedback, 1);
  assert.deepEqual(db.tables.get("feedback").map((row) => row.$id), ["f2"]);
});

test("pages through many rows", async () => {
  const task = Array.from({ length: 250 }, (_, i) => ({ $id: `t${String(i).padStart(3, "0")}`, $permissions: perms("u1") }));
  const db = fakeAppwrite({ task }, { viewer: "u1" });
  const result = await deleteAccount({ userId: "u1", whoAmI: db.whoAmI, asUser: db.asUser, asServer: db.asServer, Query });
  assert.equal(result.deleted.task, 250);
  assert.equal(db.tables.get("task").length, 0);
  assert.equal(db.calls.list.filter((call) => call.tableId === "task").length, 3);
});

test("safe to run again: rows or an account already gone count as done", async () => {
  const db = fakeAppwrite({ habit: [{ $id: "h1", $permissions: perms("u1") }] }, { viewer: "u1" });
  // The row disappears between listing and deleting (another try running).
  const deleteRow = db.asServer.tables.deleteRow;
  db.asServer.tables.deleteRow = async (args) => { await deleteRow(args); throw notFound(); };
  const first = await deleteAccount({ userId: "u1", whoAmI: db.whoAmI, asUser: db.asUser, asServer: db.asServer, Query });
  assert.equal(first.deleted.habit, 0);
  assert.equal(db.tables.get("habit").length, 0);
  // The account is gone, so a second try has no session: refused, nothing deleted.
  await assert.rejects(deleteAccount({ userId: "u1", whoAmI: db.whoAmI, asUser: db.asUser, asServer: db.asServer, Query }), { code: "NOT_SIGNED_IN", status: 401 });
  // And if only the account deletion is repeated, a missing account is fine.
  const again = fakeAppwrite({}, { viewer: "u1", users: new Set(["u1"]) });
  again.asServer.users.delete = async () => { throw Object.assign(new Error("User not found"), { code: 404 }); };
  assert.equal((await deleteAccount({ userId: "u1", whoAmI: again.whoAmI, asUser: again.asUser, asServer: again.asServer, Query })).total, 0);
});

test("refuses without a caller, and stops (account kept) when a row cannot be deleted", async () => {
  const db = fakeAppwrite({ task: [{ $id: "t1", $permissions: perms("u1") }] }, { viewer: "u1" });
  for (const userId of ["", null, undefined, "../u1", "a".repeat(40)]) {
    await assert.rejects(deleteAccount({ userId, whoAmI: db.whoAmI, asUser: db.asUser, asServer: db.asServer, Query }), { code: "NOT_SIGNED_IN" });
  }
  assert.equal(db.calls.list.length, 0);
  db.asServer.tables.deleteRow = async () => { throw Object.assign(new Error("boom"), { code: 500 }); };
  await assert.rejects(deleteAccount({ userId: "u1", whoAmI: db.whoAmI, asUser: db.asUser, asServer: db.asServer, Query }), { code: "ROW_DELETE_FAILED", status: 500 });
  assert.deepEqual(db.calls.deleteUser, [], "the account stays, so the person can try again");
});

test("a row is the caller's only when its permissions name them exactly", () => {
  assert.equal(ownedBy({ $permissions: perms("u1") }, "u1"), true);
  assert.equal(ownedBy({ $permissions: perms("u10") }, "u1"), false);
  assert.equal(ownedBy({ $permissions: [`read("team:admins")`] }, "u1"), false);
  assert.equal(ownedBy({}, "u1"), false);
});

test("main.js takes the caller from Appwrite's headers only, and stores no key", () => {
  const main = read("functions/delete-account/src/main.js");
  assert.match(main, /header\("x-appwrite-user-id"\)/);
  assert.match(main, /header\("x-appwrite-user-jwt"\)/);
  assert.match(main, /header\("x-appwrite-key"\)/);
  assert.doesNotMatch(main, /req\.body|bodyJson|bodyText/, "nothing from the request body");
  assert.doesNotMatch(main, /process\.env\.[A-Z_]*KEY/, "no stored API key");
  const config = JSON.parse(read("appwrite.config.json"));
  const fn = config.functions.find((entry) => entry.$id === DELETE_ACCOUNT_FUNCTION);
  assert.ok(fn, "in appwrite.config.json");
  assert.deepEqual(fn.execute, ["users"]);
  assert.deepEqual([...fn.scopes].sort(), ["rows.read", "rows.write", "users.write"]);
  assert.equal(fn.path, "functions/delete-account");
  assert.equal(fn.entrypoint, "src/main.js");
  assert.deepEqual(fn.vars, []);
});

// The apps' side (src/lib/accountDeletion.js).
const execution = (status, body) => ({ status: "completed", responseStatusCode: status, responseBody: JSON.stringify(body) });

test("the apps run the function synchronously and send nothing about the account", async () => {
  const calls = [];
  const functions = { createExecution: async (params) => { calls.push(params); return execution(200, { ok: true, total: 3 }); } };
  assert.deepEqual(await runAccountDeletion(functions), { ok: true, total: 3 });
  assert.deepEqual(calls, [{ functionId: "delete-account", async: false }]);
});

test("the apps tell apart: not deployed, offline, signed out, failed", async () => {
  const throwing = (error) => ({ createExecution: async () => { throw error; } });
  const returning = (value) => ({ createExecution: async () => value });
  await assert.rejects(runAccountDeletion(throwing(Object.assign(new Error("Function not found"), { code: 404, type: "function_not_found" }))), { code: "UNAVAILABLE" });
  await assert.rejects(runAccountDeletion(throwing(Object.assign(new Error("x"), { code: 400, type: "build_not_ready" }))), { code: "UNAVAILABLE" });
  await assert.rejects(runAccountDeletion(throwing(new TypeError("Failed to fetch"))), { code: "OFFLINE" });
  await assert.rejects(runAccountDeletion(throwing(Object.assign(new Error("x"), { code: 401 }))), { code: "NOT_SIGNED_IN" });
  await assert.rejects(runAccountDeletion(returning(execution(401, { ok: false, code: "NOT_SIGNED_IN" }))), { code: "NOT_SIGNED_IN" });
  await assert.rejects(runAccountDeletion(returning(execution(500, { ok: false, code: "ROW_DELETE_FAILED" }))), { code: "FAILED" });
  await assert.rejects(runAccountDeletion(returning({ status: "failed", responseStatusCode: 500, responseBody: "" })), { code: "FAILED" });
  await assert.rejects(runAccountDeletion(returning({ status: "completed", responseStatusCode: 200, responseBody: "not json" })), { code: "FAILED" });
  assert.equal(deletionErrorKey({ code: "OFFLINE" }), "deleteOffline");
  assert.equal(deletionErrorKey({ code: "NOT_SIGNED_IN" }), "deleteSignedOut");
  assert.equal(deletionErrorKey({ code: "FAILED" }), "deleteFailed");
  assert.equal(deletionErrorKey({ code: "DEMO" }), "noteDemoBody");
});

test("not deployed yet: the old request goes instead; any other failure sends nothing", async () => {
  let requests = 0;
  const request = async () => { requests += 1; };
  assert.equal(await deleteOrRequest({ run: async () => ({ ok: true }), request }), "deleted");
  assert.equal(requests, 0);
  assert.equal(await deleteOrRequest({ run: async () => { throw Object.assign(new Error("x"), { code: "UNAVAILABLE" }); }, request }), "requested");
  assert.equal(requests, 1);
  await assert.rejects(deleteOrRequest({ run: async () => { throw Object.assign(new Error("x"), { code: "OFFLINE" }); }, request }), { code: "OFFLINE" });
  assert.equal(requests, 1);
});

test("both apps wire «احذف حسابي الآن» to the function, then forget the device", () => {
  const sheet = read("src/components/AccountDeleteSheet.jsx");
  assert.match(sheet, /deleteOrRequest\(\{ run: onDelete, request: /);
  assert.match(sheet, /disabled=\{!understood \|\| sending\}/);
  assert.match(read("src/api/accountClient.js"), /deleteAccount: \(\) => runAccountDeletion\(functions\)/);
  const app = read("src/App.jsx");
  assert.match(app, /onDeleteAccount=\{isDemo \? null : deleteAccount\}/);
  assert.match(app, /const leaveDeletedAccount = \(\) => \{[\s\S]*?clearOfflineSnapshot\(store\);[\s\S]*?clearDeletedAccountDevice\(store, user\?\.id[\s\S]*?account\.auth\.logout/);
  const phone = read("mobile/src/SupportSheets.js");
  assert.match(phone, /deleteOrRequest\(\{ run: onDelete, request \}\)/);
  assert.match(phone, /disabled=\{!understood\}/);
  assert.match(read("mobile/src/AccountScreen.js"), /<DeleteAccountSheet onDelete=\{\(\) => deleteAccount\(user\)\}/);
  const backend = read("mobile/src/backend.js");
  assert.match(backend, /export async function deleteAccount\(user\) \{\n  if \(demo \|\| user\?\.demo\) throw fail\("DEMO"\);/);
  const i18n = read("src/lib/i18n.js");
  for (const name of ["deleteWorking", "deleteDoneTitle", "deleteDoneBody", "deleteDoneLeave", "deleteOffline", "deleteFailed", "deleteSignedOut"]) {
    assert.equal((i18n.match(new RegExp(`\\b${name}:`, "g")) || []).length, 2, name);
  }
});

test("a deleted account leaves nothing of it on the website's device, the carry-over answer included", async () => {
  const { clearDeletedAccountDevice } = await import("../src/lib/signOut.js");
  const data = new Map([["bakoor-demo-carry-v1:u1", "done"], ["bakoor-demo-carry-v1:u2", "done"], ["bakoor-prayer-cache-v1", "{}"], ["bakoor-theme", "day"]]);
  const storage = { get length() { return data.size; }, key: (i) => [...data.keys()][i] ?? null, removeItem: (key) => data.delete(key) };
  clearDeletedAccountDevice(storage, "u1");
  assert.deepEqual([...data.keys()].sort(), ["bakoor-demo-carry-v1:u2", "bakoor-theme"]);
});

test("a request naming one account with another account's session deletes nothing", async () => {
  const rows = { task: [{ $id: "victim-task", $permissions: perms("victim") }, { $id: "own-task", $permissions: perms("attacker") }] };
  const db = fakeAppwrite(rows, { viewer: "attacker", users: new Set(["attacker", "victim"]) });
  await assert.rejects(deleteAccount({ userId: "victim", whoAmI: db.whoAmI, asUser: db.asUser, asServer: db.asServer, Query }), { code: "NOT_SIGNED_IN", status: 401 });
  assert.deepEqual(db.calls.list, []);
  assert.deepEqual(db.calls.deleteRow, []);
  assert.deepEqual(db.calls.deleteUser, []);
  assert.deepEqual([...db.users].sort(), ["attacker", "victim"]);
  assert.match(read("functions/delete-account/src/main.js"), /const whoAmI = \(\) => new Account\(session\)\.get\(\);/);
});
