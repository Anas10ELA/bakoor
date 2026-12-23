import { Account, Client, Functions, ID, OAuthProvider, Query, TablesDB } from "react-native-appwrite";
import * as WebBrowser from "expo-web-browser";
import { newOAuthState, oauthCallback, readOAuthReturn } from "@/lib/oauthReturn";
import { createLocalRecords, demoStartStore } from "@/lib/localRecords";
import { storage } from "./prayerTimes";
import { APPWRITE_DATABASE, fromRow, rowPermissions, tableId, toRow } from "@/lib/appwriteRows";
import { failureKind } from "@/lib/offlineSync";
import { createAccountSync } from "./accountSync";
import { EXPORT_COLLECTIONS, collectAccountExport } from "@/lib/accountExport";
import { runAccountDeletion } from "@/lib/accountDeletion";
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
const functions = new Functions(client);

// Sign-in: the session is kept by the Appwrite package on the phone, and
// the person is remembered (letter U), so the app opens without a
// connection; only a session Appwrite refuses (401) asks for sign-in again.
const USER_KEY = "bakoor-user-v1";
const rememberedUser = () => { try { return JSON.parse(storage.getString(USER_KEY) || "null"); } catch { return null; } };
function signedIn(user) {
  storage.set(USER_KEY, JSON.stringify({ $id: user.$id, name: user.name || "", email: user.email || "", $createdAt: user.$createdAt || null }));
  openAccount(user.$id);
  return user;
}

export async function currentUser() {
  if (demo) return DEMO_USER;
  try {
    return signedIn(await account.get());
  } catch (error) {
    const kept = rememberedUser();
    if (failureKind(error) === "session" || !kept) { storage.remove(USER_KEY); return null; }
    openAccount(kept.$id);
    return kept;
  }
}

export async function signIn(email, password) {
  await account.createEmailPasswordSession({ email, password });
  return signedIn(await account.get());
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
  return signedIn(await account.get());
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
  return signedIn(await account.get());
}

// Signing out forgets this account's copy on the phone and anything not
// sent yet (AccountScreen warns first, and tries to send it).
export async function signOut() {
  if (demo) { leaveDemo(); return; }
  try { await account.deleteSession({ sessionId: "current" }); } catch { /* already out, or offline */ }
  accountSync.close({ forget: true });
  storage.remove(USER_KEY);
}

// A session Appwrite no longer accepts (ended from another device): back
// to sign-in, keeping what was not sent for when the same account returns.
export async function signInAgain() {
  accountSync.close();
  storage.remove(USER_KEY);
}

// The account, usable offline (letter U, src/lib/offlineSync.js): a copy on
// the phone (MMKV) that every screen reads and writes at once; changes are
// sent to Appwrite in order when there is a connection, then the account is
// read again so edits from the person's other phones arrive (the website
// is still on Base44, a separate account, until it moves to Appwrite). Records keep the website's shape
// (id, created_date, fields) through the shared row mapping.
const PLAN_DAYS_KEPT = 21;
const row = (entity) => ({ databaseId: APPWRITE_DATABASE, tableId: tableId(entity) });
const daysAgo = (days) => { const at = new Date(Date.now() - days * 86400000); return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, "0")}-${String(at.getDate()).padStart(2, "0")}`; };

function appwriteRemote(userId) {
  return {
    // Day plans are revisions of each day: the recent weeks are enough here.
    list: (entity) => remoteListAll(entity, entity === "DayPlan" ? [Query.greaterThanEqual("plan_date", daysAgo(PLAN_DAYS_KEPT))] : []),
    create: (entity, record) => tables.createRow({ ...row(entity), rowId: record.id, data: toRow(entity, record), permissions: rowPermissions(entity, userId) }),
    update: async (entity, id, changes) => {
      const data = toRow(entity, changes);
      if (Object.keys(data).length) await tables.updateRow({ ...row(entity), rowId: id, data });
    },
    remove: (entity, id) => tables.deleteRow({ ...row(entity), rowId: id }),
  };
}

const mmkv = { get: (key) => storage.getString(key) ?? null, set: (key, value) => storage.set(key, value), remove: (key) => storage.remove(key) };
const accountSync = createAccountSync({ storage: mmkv, remoteFor: appwriteRemote, newId: () => ID.unique() });
const openAccount = (userId) => accountSync.open(userId);
export const { syncNow, useSyncStatus, onAccountChange, rejectedChanges, clearRejected } = accountSync;
export const syncStatus = accountSync.status;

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

const records = () => (demo ? demoRecords : accountSync.records());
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
async function remoteListAll(entity, filters = []) {
  const all = [];
  for (let cursor = null; ;) {
    const queries = [...filters, Query.limit(100), ...(cursor ? [Query.cursorAfter(cursor)] : [])];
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

// «احذف حسابي الآن» (src/lib/accountDeletion.js): what this phone has not
// sent goes first, so the function deletes it with the rest and nothing
// arrives after the account is gone; then the function deletes the account
// and its rows. AccountScreen signs out after (signOut forgets the copy).
export async function deleteAccount(user) {
  if (demo || user?.demo) throw fail("DEMO");
  await syncNow().catch(() => {});
  return runAccountDeletion(functions);
}
