// «احذف حسابي» at once (docs/play-store.md §5): the signed-in person's rows in
// all nine tables, then their Appwrite account. No Appwrite package here, so
// tests/deleteAccountFunction.test.mjs runs it on fakes; main.js wires it.
//
// Who is deleted comes only from Appwrite's own header (x-appwrite-user-id),
// never from the request body. The rows are found with the person's own
// session (x-appwrite-user-jwt), so the function sees only what they can
// see; a row is deleted only if its permissions name that person. Deleting
// uses the function's ephemeral key (x-appwrite-key), because a person may
// not delete their own Feedback rows or their account with their session.
// Safe to run again: a row or account that is already gone counts as done.

export const DATABASE_ID = "bakoor";

// The nine tables (src/lib/appwriteRows.js APPWRITE_TABLES; the test checks
// the two lists match). The account itself goes last.
export const TABLE_IDS = Object.freeze(["task", "time_block", "habit_log", "habit", "goal", "daily_review", "day_plan", "user_preference", "feedback"]);

const PAGE = 100;
const USER_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/;

export class DeletionError extends Error {
  constructor(code, status, cause) {
    super(code);
    this.code = code;
    this.status = status;
    if (cause) this.cause = cause;
  }
}

const gone = (error) => Number(error?.code) === 404;

// A row belongs to the person when one of its permissions names them, as
// every row the apps create does (rowPermissions: read("user:<id>"), ...).
export function ownedBy(row, userId) {
  const mark = `"user:${userId}"`;
  return Array.isArray(row?.$permissions) && row.$permissions.some((permission) => String(permission).includes(mark));
}

// Every row of one table the person can read and owns, page by page.
async function ownedRows(asUser, tableId, userId, Query) {
  const ids = [];
  for (let cursor = null; ;) {
    const queries = [Query.limit(PAGE), ...(cursor ? [Query.cursorAfter(cursor)] : [])];
    const { rows = [] } = await asUser.listRows({ databaseId: DATABASE_ID, tableId, queries });
    for (const row of rows) if (ownedBy(row, userId)) ids.push(row.$id);
    if (rows.length < PAGE) return ids;
    cursor = rows[rows.length - 1].$id;
  }
}

// asUser: TablesDB on the person's JWT, and whoAmI (Account.get on the same
// JWT); asServer: TablesDB and Users on the ephemeral key. Returns how many
// rows went from each table.
export async function deleteAccount({ userId, whoAmI, asUser, asServer, Query, log = () => {} }) {
  const id = String(userId || "");
  if (!USER_ID.test(id)) throw new DeletionError("NOT_SIGNED_IN", 401);
  // The session must be that same person's: a request that names one
  // account and carries another account's session deletes nothing.
  let me;
  try { me = await whoAmI(); } catch (error) { throw new DeletionError("NOT_SIGNED_IN", 401, error); }
  if (me?.$id !== id) throw new DeletionError("NOT_SIGNED_IN", 401);
  const deleted = {};
  for (const tableId of TABLE_IDS) {
    let ids;
    try {
      ids = await ownedRows(asUser, tableId, id, Query);
    } catch (error) {
      // The account is already gone (a retry after success), or the
      // session ended: nothing more this run can do as that person.
      if (Number(error?.code) === 401) throw new DeletionError("NOT_SIGNED_IN", 401, error);
      throw new DeletionError("LIST_FAILED", 500, error);
    }
    let count = 0;
    for (const rowId of ids) {
      try {
        await asServer.tables.deleteRow({ databaseId: DATABASE_ID, tableId, rowId });
        count += 1;
      } catch (error) {
        if (!gone(error)) throw new DeletionError("ROW_DELETE_FAILED", 500, error);
      }
    }
    deleted[tableId] = count;
  }
  try {
    await asServer.users.delete({ userId: id });
  } catch (error) {
    if (!gone(error)) throw new DeletionError("USER_DELETE_FAILED", 500, error);
  }
  const total = Object.values(deleted).reduce((sum, count) => sum + count, 0);
  log(`deleted account ${id}: ${total} rows`);
  return { deleted, total };
}
