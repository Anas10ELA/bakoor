import { Account, Client, ID, Query, TablesDB } from "react-native-appwrite";
import { APPWRITE_DATABASE, fromRow, rowPermissions, tableId, toRow } from "@/lib/appwriteRows";
import app from "../app.json";

// Appwrite for the app (docs/native-app-plan.md §2.2). The endpoint and
// project id are not secrets. Appwrite accepts the app's requests only from a
// platform registered with the app's package name (app.json android.package).
export const APPWRITE_ENDPOINT = "https://fra.cloud.appwrite.io/v1";
export const APPWRITE_PROJECT = "bakoor";
const packageName = app.expo.android?.package || app.expo.ios?.bundleIdentifier || "";

const client = new Client().setEndpoint(APPWRITE_ENDPOINT).setProject(APPWRITE_PROJECT);
if (packageName) client.setPlatform(packageName);
const account = new Account(client);
const tables = new TablesDB(client);

// Sign-in: the session is kept by the Appwrite package on the phone.
export async function currentUser() {
  try { return await account.get(); } catch { return null; }
}

export async function signIn(email, password) {
  await account.createEmailPasswordSession({ email, password });
  return account.get();
}

export async function signUp(email, password, name) {
  await account.create({ userId: ID.unique(), email, password, name });
  return signIn(email, password);
}

// A six-digit code by email (Appwrite's email OTP); returns the user id the
// code belongs to, for confirmEmailCode.
export async function sendEmailCode(email) {
  const token = await account.createEmailToken({ userId: ID.unique(), email });
  return token.userId;
}

export async function confirmEmailCode(userId, code) {
  await account.createSession({ userId, secret: code });
  return account.get();
}

export async function signOut() {
  try { await account.deleteSession({ sessionId: "current" }); } catch { /* already out */ }
}

// Records in the website's shape (id, created_date, fields), read and written
// through the shared mapping, so the website's logic works on them as is.
export async function listRecords(entity, queries = []) {
  const result = await tables.listRows({ databaseId: APPWRITE_DATABASE, tableId: tableId(entity), queries: [...queries, Query.limit(200)] });
  return result.rows.map((row) => fromRow(entity, row));
}

export async function createRecord(entity, user, record) {
  const row = await tables.createRow({
    databaseId: APPWRITE_DATABASE,
    tableId: tableId(entity),
    rowId: ID.unique(),
    data: toRow(entity, record),
    permissions: rowPermissions(entity, user.$id),
  });
  return fromRow(entity, row);
}

export async function updateRecord(entity, id, changes) {
  const row = await tables.updateRow({ databaseId: APPWRITE_DATABASE, tableId: tableId(entity), rowId: id, data: toRow(entity, changes) });
  return fromRow(entity, row);
}

export const tasksFor = (date) => listRecords("Task", [Query.equal("scheduled_date", date), Query.orderAsc("$createdAt")]);
