import { Account, Client, ID, OAuthProvider, Query, TablesDB } from "react-native-appwrite";
import * as WebBrowser from "expo-web-browser";
import { newOAuthState, oauthCallback, readOAuthReturn } from "@/lib/oauthReturn";
import { APPWRITE_DATABASE, fromRow, rowPermissions, tableId, toRow } from "@/lib/appwriteRows";
import { createDayPlanRepository, taskProgress } from "@/lib/dayMemory";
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

// «المتابعة عبر Google» (letter P): Appwrite's page in the phone's secure
// browser, back to appwrite-callback-bakoor:// with a token for this sign-in
// only (`state`), exchanged for the session. Google must be switched on in
// Appwrite (Auth → Google, with the owner's Google Cloud client).
export async function signInWithGoogle() {
  const callback = oauthCallback(APPWRITE_PROJECT);
  const state = newOAuthState();
  const url = account.createOAuth2Token({ provider: OAuthProvider.Google, success: callback, failure: callback, state });
  const result = await WebBrowser.openAuthSessionAsync(String(url), callback);
  const back = readOAuthReturn(result, { state, callback });
  if (back.issue) throw Object.assign(new Error(back.issue), { type: back.issue });
  await account.createSession({ userId: back.userId, secret: back.secret });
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

// Everything one day needs, read together (the website's own data, shape for
// shape): settings, open tasks, habits and the day's logs, booked times.
const OPEN_TASK = ["inbox", "planned", "in_progress", "deferred"];
// Besides the open work: the latest completed tasks (their real minutes teach
// the planner and the task helper) and the recent day reviews (which plan
// level Bakoor recommends), as on the website.
export async function loadDayData(date) {
  const [preferences, tasks, habits, habitLogs, blocks, doneTasks, reviews] = await Promise.all([
    listRecords("UserPreference", [Query.orderDesc("$updatedAt")]),
    listRecords("Task", [Query.equal("status", OPEN_TASK), Query.orderAsc("$createdAt")]),
    listRecords("Habit", [Query.orderAsc("$createdAt")]),
    listRecords("HabitLog", [Query.equal("log_date", date)]),
    listRecords("TimeBlock", [Query.orderAsc("$createdAt")]),
    listRecords("Task", [Query.equal("status", "completed"), Query.orderDesc("$updatedAt")]),
    listRecords("DailyReview", [Query.orderDesc("$createdAt")]),
  ]);
  return { preference: preferences[0] || null, tasks, habits, habitLogs, blocks, doneTasks, reviews };
}

export async function savePreference(user, existing, changes) {
  return existing?.id ? updateRecord("UserPreference", existing.id, changes) : createRecord("UserPreference", user, changes);
}

// The day's plan: immutable revisions (DayPlan), the website's own
// repository on top of Appwrite rows.
export function dayPlanRepository(user) {
  return createDayPlanRepository({
    list: (date) => listRecords("DayPlan", [Query.equal("plan_date", date), Query.orderAsc("$createdAt")]),
    create: (payload) => createRecord("DayPlan", user, payload),
  });
}

export const newId = () => ID.unique();

// What a saved day means for its tasks and habits (the website's
// syncDayPlan): task status and minutes, and one HabitLog per habit result.
export async function syncDay(user, snapshot, date, data) {
  for (const update of taskProgress(snapshot, data.tasks, date)) {
    const task = data.tasks.find((item) => item.id === update.id);
    if (Object.entries(update.changes).every(([key, value]) => (key === "actual_minutes" ? Number(task?.[key] || 0) : task?.[key]) === value)) continue;
    await updateRecord("Task", update.id, update.changes);
  }
  for (const payload of Object.values(snapshot.habit_results || {})) {
    if (payload.log_date !== date) continue;
    const [existing] = await listRecords("HabitLog", [Query.equal("habit_id", payload.habit_id), Query.equal("log_date", payload.log_date)]);
    if (existing && Object.entries(payload).every(([key, value]) => existing[key] === value)) continue;
    if (existing) await updateRecord("HabitLog", existing.id, payload);
    else await createRecord("HabitLog", user, payload);
  }
}

// The habits tab (letter M): the habits and the week's results.
export async function habitWeek(dates) {
  const [habits, logs] = await Promise.all([
    listRecords("Habit", [Query.orderAsc("$createdAt")]),
    listRecords("HabitLog", [Query.equal("log_date", dates)]),
  ]);
  return { habits, logs };
}

// A result logged outside the day's plan: one HabitLog per habit and day.
export async function saveHabitLog(user, payload) {
  const [existing] = await listRecords("HabitLog", [Query.equal("habit_id", payload.habit_id), Query.equal("log_date", payload.log_date)]);
  return existing ? updateRecord("HabitLog", existing.id, payload) : createRecord("HabitLog", user, payload);
}

export async function deleteRecord(entity, id) {
  await tables.deleteRow({ databaseId: APPWRITE_DATABASE, tableId: tableId(entity), rowId: id });
}
