import { Account, Client, ID, OAuthProvider, Query, TablesDB } from "react-native-appwrite";
import * as WebBrowser from "expo-web-browser";
import { newOAuthState, oauthCallback, readOAuthReturn } from "@/lib/oauthReturn";
import { createLocalRecords, demoStartStore } from "@/lib/localRecords";
import { storage } from "./prayerTimes";
import { APPWRITE_DATABASE, fromRow, rowPermissions, tableId, toRow } from "@/lib/appwriteRows";
import { createDayPlanRepository, taskProgress } from "@/lib/dayMemory";
import { EXPORT_COLLECTIONS, collectAccountExport } from "@/lib/accountExport";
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
  if (demo) return DEMO_USER;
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
  if (demo) { leaveDemo(); return; }
  try { await account.deleteSession({ sessionId: "current" }); } catch { /* already out */ }
}

// Records in the website's shape (id, created_date, fields), read and written
// through the shared mapping, so the website's logic works on them as is.
async function remoteListRecords(entity, queries = []) {
  const result = await tables.listRows({ databaseId: APPWRITE_DATABASE, tableId: tableId(entity), queries: [...queries, Query.limit(200)] });
  return result.rows.map((row) => fromRow(entity, row));
}

async function remoteCreateRecord(entity, user, record) {
  const row = await tables.createRow({
    databaseId: APPWRITE_DATABASE,
    tableId: tableId(entity),
    rowId: ID.unique(),
    data: toRow(entity, record),
    permissions: rowPermissions(entity, user.$id),
  });
  return fromRow(entity, row);
}

async function remoteUpdateRecord(entity, id, changes) {
  const row = await tables.updateRow({ databaseId: APPWRITE_DATABASE, tableId: tableId(entity), rowId: id, data: toRow(entity, changes) });
  return fromRow(entity, row);
}

const remoteTasksFor = (date) => remoteListRecords("Task", [Query.equal("scheduled_date", date), Query.orderAsc("$createdAt")]);

// Everything one day needs, read together (the website's own data, shape for
// shape): settings, open tasks, habits and the day's logs, booked times.
const OPEN_TASK = ["inbox", "planned", "in_progress", "deferred"];
// Besides the open work: the latest completed tasks (their real minutes teach
// the planner and the task helper) and the recent day reviews (which plan
// level Bakoor recommends), as on the website.
async function remoteLoadDayData(date) {
  const [preferences, tasks, habits, habitLogs, blocks, doneTasks, reviews] = await Promise.all([
    remoteListRecords("UserPreference", [Query.orderDesc("$updatedAt")]),
    remoteListRecords("Task", [Query.equal("status", OPEN_TASK), Query.orderAsc("$createdAt")]),
    remoteListRecords("Habit", [Query.orderAsc("$createdAt")]),
    remoteListRecords("HabitLog", [Query.equal("log_date", date)]),
    remoteListRecords("TimeBlock", [Query.orderAsc("$createdAt")]),
    remoteListRecords("Task", [Query.equal("status", "completed"), Query.orderDesc("$updatedAt")]),
    remoteListRecords("DailyReview", [Query.orderDesc("$createdAt")]),
  ]);
  return { preference: preferences[0] || null, tasks, habits, habitLogs, blocks, doneTasks, reviews };
}

async function remoteSavePreference(user, existing, changes) {
  return existing?.id ? remoteUpdateRecord("UserPreference", existing.id, changes) : remoteCreateRecord("UserPreference", user, changes);
}

// The day's plan: immutable revisions (DayPlan), the website's own
// repository on top of Appwrite rows.
function remoteDayPlanRepository(user) {
  return createDayPlanRepository({
    list: (date) => remoteListRecords("DayPlan", [Query.equal("plan_date", date), Query.orderAsc("$createdAt")]),
    create: (payload) => remoteCreateRecord("DayPlan", user, payload),
  });
}

const remoteNewId = () => ID.unique();

// What a saved day means for its tasks and habits (the website's
// syncDayPlan): task status and minutes, and one HabitLog per habit result.
async function remoteSyncDay(user, snapshot, date, data) {
  for (const update of taskProgress(snapshot, data.tasks, date)) {
    const task = data.tasks.find((item) => item.id === update.id);
    if (Object.entries(update.changes).every(([key, value]) => (key === "actual_minutes" ? Number(task?.[key] || 0) : task?.[key]) === value)) continue;
    await remoteUpdateRecord("Task", update.id, update.changes);
  }
  for (const payload of Object.values(snapshot.habit_results || {})) {
    if (payload.log_date !== date) continue;
    const [existing] = await remoteListRecords("HabitLog", [Query.equal("habit_id", payload.habit_id), Query.equal("log_date", payload.log_date)]);
    if (existing && Object.entries(payload).every(([key, value]) => existing[key] === value)) continue;
    if (existing) await remoteUpdateRecord("HabitLog", existing.id, payload);
    else await remoteCreateRecord("HabitLog", user, payload);
  }
}

// The habits tab (letter M): the habits and the week's results.
async function remoteHabitWeek(dates) {
  const [habits, logs] = await Promise.all([
    remoteListRecords("Habit", [Query.orderAsc("$createdAt")]),
    remoteListRecords("HabitLog", [Query.equal("log_date", dates)]),
  ]);
  return { habits, logs };
}

// A result logged outside the day's plan: one HabitLog per habit and day.
async function remoteSaveHabitLog(user, payload) {
  const [existing] = await remoteListRecords("HabitLog", [Query.equal("habit_id", payload.habit_id), Query.equal("log_date", payload.log_date)]);
  return existing ? remoteUpdateRecord("HabitLog", existing.id, payload) : remoteCreateRecord("HabitLog", user, payload);
}

async function remoteDeleteRecord(entity, id) {
  await tables.deleteRow({ databaseId: APPWRITE_DATABASE, tableId: tableId(entity), rowId: id });
}

// «جرّب بلا حساب» (letter Q, the website's demo): the same calls on records
// kept on this phone (MMKV), starting from the website's samples. Leaving
// keeps them, so what was built can be carried into the account made next.
const DEMO_KEY = "bakoor-demo-v1";
const DEMO_ON_KEY = "bakoor-demo-on-v1";
export const DEMO_USER = Object.freeze({ $id: "demo", name: "", email: "", demo: true });
const readDemo = () => { try { return JSON.parse(storage.getString(DEMO_KEY) || "{}"); } catch { return {}; } };
const demoRecords = createLocalRecords({ read: readDemo, write: (store) => storage.set(DEMO_KEY, JSON.stringify(store)), newId: () => ID.unique() });
let demo = storage.getString(DEMO_ON_KEY) === "1";

export async function startDemo() {
  if (!storage.getString(DEMO_KEY)) storage.set(DEMO_KEY, JSON.stringify(demoStartStore()));
  storage.set(DEMO_ON_KEY, "1");
  demo = true;
  return DEMO_USER;
}
function leaveDemo() {
  storage.remove(DEMO_ON_KEY);
  demo = false;
}
// What the demo holds now (null once carried or never opened).
export function demoStore() {
  return storage.getString(DEMO_KEY) ? readDemo() : null;
}
export function clearDemo() {
  storage.remove(DEMO_KEY);
}

const remote = {
  createRecord: remoteCreateRecord, updateRecord: remoteUpdateRecord, deleteRecord: remoteDeleteRecord,
  habitWeek: remoteHabitWeek, saveHabitLog: remoteSaveHabitLog, tasksFor: remoteTasksFor, loadDayData: remoteLoadDayData,
  savePreference: remoteSavePreference, dayPlanRepository: remoteDayPlanRepository, syncDay: remoteSyncDay, newId: remoteNewId,
};
const records = () => (demo ? demoRecords : remote);
export const createRecord = (...args) => records().createRecord(...args);
export const updateRecord = (...args) => records().updateRecord(...args);
export const deleteRecord = (...args) => records().deleteRecord(...args);
export const habitWeek = (...args) => records().habitWeek(...args);
export const saveHabitLog = (...args) => records().saveHabitLog(...args);
export const tasksFor = (...args) => records().tasksFor(...args);
export const loadDayData = (...args) => records().loadDayData(...args);
export const savePreference = (...args) => records().savePreference(...args);
export const dayPlanRepository = (...args) => records().dayPlanRepository(...args);
export const syncDay = (...args) => records().syncDay(...args);
export const newId = () => records().newId();

// «حسابي» › بياناتك والدعم (letter R, the website's SettingsView).
const fail = (code) => Object.assign(new Error(code), { code });
const offlineAware = (error) => (/network|failed to fetch/i.test(String(error?.message || "")) ? fail("OFFLINE") : error);
const ENTITY_NAMES = Object.fromEntries(EXPORT_COLLECTIONS.map(([, name]) => [name, name]));

// Every row of a table the person can read, page by page (the export must be
// complete or not made at all).
async function remoteListAll(entity) {
  const all = [];
  for (let cursor = null; ;) {
    const queries = [Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])];
    const result = await tables.listRows({ databaseId: APPWRITE_DATABASE, tableId: tableId(entity), queries });
    all.push(...result.rows.map((row) => fromRow(entity, row)));
    if (result.rows.length < 100) return all;
    cursor = result.rows[result.rows.length - 1].$id;
  }
}

// «تنزيل بياناتي»: the website's file (bakoor-account-export v1), fresh from
// Appwrite; in the demo, the demo's own records.
export async function exportAccount(user) {
  if (demo) {
    const store = readDemo();
    return collectAccountExport({ entities: ENTITY_NAMES, list: (name) => (name === "DayPlan" ? [] : store[name] || []), user: null, demo: true });
  }
  try {
    return await collectAccountExport({ entities: ENTITY_NAMES, list: (name) => remoteListAll(name), user: { id: user.$id, email: user.email, full_name: user.name } });
  } catch (error) {
    throw offlineAware(error);
  }
}

// «أرسل ملاحظة» and «احذف حسابي»: a Feedback row only the sender (and the
// admins team) can read. The demo has no account to send from.
export async function sendFeedback(user, record) {
  if (demo || user?.demo) throw fail("DEMO");
  try {
    await tables.createRow({
      databaseId: APPWRITE_DATABASE,
      tableId: tableId("Feedback"),
      rowId: ID.unique(),
      data: toRow("Feedback", { ...record, app_version: `android-${app.expo.version}` }),
      permissions: rowPermissions("Feedback", user.$id),
    });
  } catch (error) {
    throw offlineAware(error);
  }
}
