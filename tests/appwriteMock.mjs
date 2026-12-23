// A fake Appwrite for the browser suites (the website's accounts moved from
// Base44 to Appwrite on 2026-12-13, docs/website-move-plan.md). It answers
// the page's calls to https://fra.cloud.appwrite.io/v1 inside one Playwright
// context: the signed-in account (GET /account), sign-out, and the nine
// tables' rows (list with equal/limit/offset/order queries, get, create,
// update, delete), kept in memory. No request leaves the test machine, no
// real account or production row is read or written.
//
//   const cloud = await mockAppwrite(context, { user, records: { UserPreference: [preference] } });
//   cloud.writes      -> [{ method, entity, id, record }] in the website's record shape
//   cloud.created("Habit"), cloud.all("Task")
//   intercept({ method, entity, id, record, path, url, queries, offset }) may return
//     { status, message, type } to answer with an Appwrite error instead.
import { APPWRITE_DATABASE, APPWRITE_TABLES, fromRow, tableId, toRow } from "../src/lib/appwriteRows.js";

export const APPWRITE_ENDPOINT = "https://fra.cloud.appwrite.io/v1";
// What accountClient.js notes in localStorage after a sign-in.
export const SESSION_KEY = "bakoor-session-v1";

const ENTITY_BY_TABLE = Object.fromEntries(Object.keys(APPWRITE_TABLES).map((name) => [tableId(name), name]));

// The page believes an account is signed in (Appwrite's own cookie is faked
// by answering GET /account).
export async function signInPage(context, userId) {
  // Once per context: after a sign-out the page stays signed out.
  await context.addInitScript(([key, id]) => {
    if (localStorage.getItem("test-session-seeded")) return;
    localStorage.setItem("test-session-seeded", "1");
    localStorage.setItem(key, JSON.stringify({ userId: id, mark: "test-mark" }));
  }, [SESSION_KEY, userId]);
}

const appwriteUser = (user) => ({
  $id: user.id,
  $createdAt: user.created_date || "2026-10-01T08:00:00.000+00:00",
  $updatedAt: user.created_date || "2026-10-01T08:00:00.000+00:00",
  name: user.full_name || "",
  email: user.email || "",
  emailVerification: user.email_verified !== false,
  status: true,
  labels: [],
  prefs: {},
});

// The fields a request sends, in the website's record shape (no id or dates).
const dataRecord = (entity, data) => {
  const record = fromRow(entity, data || {});
  delete record.id;
  delete record.created_date;
  delete record.updated_date;
  return record;
};

const appwriteError = (status, message = "test error", type = "general_unknown") => ({ status, contentType: "application/json", body: JSON.stringify({ message, code: status, type, version: "test" }) });

function parseQueries(url) {
  const queries = [];
  for (const [key, value] of url.searchParams) {
    if (!key.startsWith("queries")) continue;
    try { queries.push(JSON.parse(value)); } catch { /* not a query */ }
  }
  return queries;
}

function applyQueries(rows, queries) {
  let result = rows.slice();
  for (const query of queries.filter((item) => item.method === "equal")) {
    result = result.filter((row) => query.values.some((value) => row[query.attribute] === value));
  }
  const orders = queries.filter((item) => item.method === "orderAsc" || item.method === "orderDesc");
  if (orders.length) {
    result.sort((a, b) => {
      for (const order of orders) {
        const left = a[order.attribute] ?? "";
        const right = b[order.attribute] ?? "";
        if (left === right) continue;
        const sign = left < right ? -1 : 1;
        return order.method === "orderAsc" ? sign : -sign;
      }
      return 0;
    });
  }
  const total = result.length;
  const offset = queries.find((item) => item.method === "offset")?.values?.[0] || 0;
  const limit = queries.find((item) => item.method === "limit")?.values?.[0] || 25;
  return { total, rows: result.slice(offset, offset + limit) };
}

// deleteAccount: fake the delete-account function (functions/delete-account):
// "ok" deletes every row and the account, "fail" answers 500 and deletes
// nothing. Left out, the function is not deployed (404), as today.
export async function mockAppwrite(context, { user = null, records = {}, intercept = null, deleteAccount = null } = {}) {
  let signedIn = user;
  let clock = 0;
  const stamp = () => new Date(Date.UTC(2026, 9, 1, 8, 0, clock++)).toISOString().replace("Z", "+00:00");
  const store = new Map(Object.keys(APPWRITE_TABLES).map((name) => [name, new Map()]));
  const put = (entity, record) => {
    const now = stamp();
    const row = { $id: String(record.id), $tableId: tableId(entity), $databaseId: APPWRITE_DATABASE, $createdAt: record.created_date || now, $updatedAt: record.updated_date || now, $permissions: [], ...toRow(entity, record) };
    store.get(entity).set(row.$id, row);
    return row;
  };
  for (const [entity, list] of Object.entries(records)) for (const record of list) put(entity, record);
  const writes = [];
  const requests = [];
  const executions = [];

  await context.route(`${APPWRITE_ENDPOINT}/**`, async (route) => {
    const request = route.request();
    const origin = request.headers().origin || "*";
    const cors = { "access-control-allow-origin": origin, "access-control-allow-credentials": "true", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS", "access-control-expose-headers": "*" };
    const reply = (options) => route.fulfill({ ...options, headers: { ...cors, ...(options.headers || {}) } });
    const json = (body, status = 200) => reply({ status, contentType: "application/json", body: JSON.stringify(body) });
    if (request.method() === "OPTIONS") return reply({ status: 204 });

    const url = new URL(request.url());
    const path = url.pathname.replace(/^\/v1/, "");
    const method = request.method();
    const body = (() => { try { return request.postDataJSON() || {}; } catch { return {}; } })();
    const rowsMatch = path.match(/^\/tablesdb\/([^/]+)\/tables\/([^/]+)\/rows(?:\/([^/]+))?$/);
    const entity = rowsMatch ? ENTITY_BY_TABLE[decodeURIComponent(rowsMatch[2])] : null;
    const id = rowsMatch?.[3] ? decodeURIComponent(rowsMatch[3]) : (method === "POST" ? body.rowId : undefined);
    const record = entity && body.data ? dataRecord(entity, body.data) : null;
    requests.push({ method, path, entity, id });

    const queries = parseQueries(url);
    const custom = intercept ? await intercept({ method, path, url, entity, id, record, body, queries, offset: queries.find((item) => item.method === "offset")?.values?.[0] || 0 }) : undefined;
    if (custom) return reply(appwriteError(custom.status, custom.message, custom.type));

    if (path === "/account" && method === "GET") {
      return signedIn ? json(appwriteUser(signedIn)) : reply(appwriteError(401, "User (role: guests) missing scope (account)", "general_unauthorized_scope"));
    }
    if (path.startsWith("/account/sessions") && method === "DELETE") { signedIn = null; return reply({ status: 204, body: "" }); }
    if (path === "/functions/delete-account/executions" && method === "POST" && deleteAccount) {
      if (!signedIn) return reply(appwriteError(401, "User (role: guests) missing scope (execute)", "general_unauthorized_scope"));
      executions.push({ functionId: "delete-account", body });
      const ok = deleteAccount === "ok";
      let total = 0;
      if (ok) {
        for (const [entity, table] of store) { total += table.size; for (const rowId of table.keys()) writes.push({ method: "delete", entity, id: rowId, record: null }); table.clear(); }
        signedIn = null;
      }
      const answer = ok ? { ok: true, total } : { ok: false, code: "ROW_DELETE_FAILED" };
      return json({ $id: `exec-${executions.length}`, functionId: "delete-account", trigger: "http", status: "completed", requestMethod: "POST", requestPath: "/", requestHeaders: [], responseStatusCode: ok ? 200 : 500, responseBody: JSON.stringify(answer), responseHeaders: [], logs: "", errors: "", duration: 0.1 }, 201);
    }
    if (!rowsMatch || !entity) return reply(appwriteError(404, `not faked: ${method} ${path}`, "general_route_not_found"));
    if (!signedIn) return reply(appwriteError(401, "User (role: guests) missing scope", "general_unauthorized_scope"));

    const table = store.get(entity);
    if (method === "GET" && !id) return json(applyQueries([...table.values()], queries));
    if (method === "GET") return table.has(id) ? json(table.get(id)) : reply(appwriteError(404, "Row not found", "row_not_found"));
    if (method === "POST") {
      if (table.has(id)) return reply(appwriteError(409, "Row already exists", "row_already_exists"));
      const row = put(entity, { ...record, id });
      row.$permissions = body.permissions || [];
      writes.push({ method: "create", entity, id, record });
      return json(row, 201);
    }
    if (method === "PATCH" || method === "PUT") {
      if (!table.has(id)) return reply(appwriteError(404, "Row not found", "row_not_found"));
      const row = { ...table.get(id), ...body.data, $updatedAt: stamp() };
      table.set(id, row);
      writes.push({ method: "update", entity, id, record });
      return json(row);
    }
    if (method === "DELETE") {
      table.delete(id);
      writes.push({ method: "delete", entity, id, record: null });
      return reply({ status: 204, body: "" });
    }
    return reply(appwriteError(405, "not faked", "general_not_implemented"));
  });

  if (user) await signInPage(context, user.id);
  return {
    writes,
    requests,
    executions,
    created: (entity) => writes.filter((write) => write.method === "create" && write.entity === entity).map((write) => write.record),
    all: (entity) => [...store.get(entity).values()].map((row) => fromRow(entity, row)),
    signOutServer: () => { signedIn = null; },
    signInServer: (next) => { signedIn = next; },
  };
}
