import { APPWRITE_DATABASE, APPWRITE_TABLES, fromRow, rowPermissions, tableId, toRow } from "@/lib/appwriteRows";

// The website's records in Appwrite, in the shape it uses today from Base44
// (docs/website-move-plan.md, W1): `entities.X.list(sort, limit, skip)`,
// `filter(where, sort, limit, skip)`, `create`, `update`, `delete`, with
// records as `{ id, created_date, updated_date, ...fields }`. So App.jsx and
// listAllRecords (reliability.js) work unchanged on either platform.
// No browser API here: `tables` is Appwrite's TablesDB (or a fake in tests),
// `Query` its query builder, `userId` gives the signed-in account's id.

const SYSTEM_FIELDS = Object.freeze({ id: "$id", created_date: "$createdAt", updated_date: "$updatedAt" });
const DEFAULT_LIMIT = 100;
const ROW_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/;

function columnFor(entity, field) {
  if (SYSTEM_FIELDS[field]) return SYSTEM_FIELDS[field];
  if (APPWRITE_TABLES[entity].columns.includes(field)) return field;
  throw Object.assign(new Error("APPWRITE_UNKNOWN_FIELD"), { field });
}

// Base44's sort: "created_date", "-created_date", or any field. Rows with the
// same value are then ordered by id, so pages by offset never skip or repeat.
export function sortQueries(entity, sort, Query) {
  const text = String(sort || "created_date");
  const descending = text.startsWith("-");
  const column = columnFor(entity, descending ? text.slice(1) : text);
  const order = descending ? Query.orderDesc(column) : Query.orderAsc(column);
  return column === "$id" ? [order] : [order, Query.orderAsc("$id")];
}

function pageQueries(limit, skip, Query) {
  const size = Number.isInteger(limit) && limit > 0 ? limit : DEFAULT_LIMIT;
  return [Query.limit(size), ...(Number.isInteger(skip) && skip > 0 ? [Query.offset(skip)] : [])];
}

// `{ habit_id, log_date }` -> equal queries; an array matches any of its values.
export function whereQueries(entity, where, Query) {
  return Object.entries(where || {}).filter(([, value]) => value !== undefined).map(([field, value]) => Query.equal(columnFor(entity, field), Array.isArray(value) ? value : [value]));
}

// Appwrite's errors carry the HTTP status as `code`; the website reads
// `status` (reliability.js isExpiredSession, offlineSnapshot.js looksOffline).
export function withStatus(error) {
  if (error && typeof error === "object" && error.status == null && Number.isFinite(error.code) && error.code > 0) {
    try { error.status = error.code; } catch { /* frozen: left as is */ }
  }
  return error;
}

async function call(work) {
  try { return await work(); } catch (error) { throw withStatus(error); }
}

export function createAppwriteEntities({ tables, Query, newId, userId, databaseId = APPWRITE_DATABASE }) {
  const entity = (name) => {
    const where = { databaseId, tableId: tableId(name) };
    // A bad field is a rejected promise, like any other failure.
    const read = (queries) => call(async () => (await tables.listRows({ ...where, queries: queries() })).rows.map((row) => fromRow(name, row)));
    return Object.freeze({
      list: (sort, limit, skip) => read(() => [...sortQueries(name, sort, Query), ...pageQueries(limit, skip, Query)]),
      filter: (match, sort, limit, skip) => read(() => [...whereQueries(name, match, Query), ...sortQueries(name, sort, Query), ...pageQueries(limit, skip, Query)]),
      // A record's own id is kept when it is a valid row id (moving records
      // from Base44, or the phone's ids); otherwise Appwrite gets a new one.
      create: (record) => call(async () => {
        const rowId = ROW_ID.test(String(record?.id ?? "")) ? record.id : newId();
        const permissions = rowPermissions(name, await userId());
        return fromRow(name, await tables.createRow({ ...where, rowId, data: toRow(name, record), permissions }));
      }),
      update: (id, changes) => call(async () => {
        const data = toRow(name, changes);
        const row = Object.keys(data).length ? await tables.updateRow({ ...where, rowId: id, data }) : await tables.getRow({ ...where, rowId: id });
        return fromRow(name, row);
      }),
      delete: (id) => call(async () => { await tables.deleteRow({ ...where, rowId: id }); }),
    });
  };
  return Object.freeze(Object.fromEntries(Object.keys(APPWRITE_TABLES).map((name) => [name, entity(name)])));
}
