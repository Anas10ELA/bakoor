import { createLocalRecords, demoStartStore } from "@/lib/localRecords";
import { EXPORT_COLLECTIONS, collectAccountExport } from "@/lib/accountExport";
import { createAccountSync } from "./accountSync";

// The in-browser preview of the app (`npx expo start --web`), used only to
// compare its screens with the website side by side while building them.
// It never reaches Appwrite or a real account: a guest, and records kept in
// this browser (like the website's demo, which also starts empty). Metro
// picks this file instead of backend.js on the web only; the phone app
// never contains it.
const KEY = "bakoor-app-preview-v1";
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const write = (store) => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* this visit only */ } };
const guest = { $id: "preview-guest", name: "ضيف", email: "preview@bakoor.local" };
let counter = 0;
export const newId = () => `p${Date.now().toString(36)}${(counter++).toString(36)}`;

export async function currentUser() { const store = read(); if (store.signedOut) return null; if (store.demo) return DEMO_USER; accountSync.open(guest.$id); return guest; }
export async function signIn() { const store = read(); delete store.signedOut; delete store.demo; write(store); accountSync.open(guest.$id); return guest; }
export const signUp = signIn;
export async function sendEmailCode() { return guest.$id; }
export const confirmEmailCode = signIn;
// Google in the preview: the same guest (no real account, no Google page).
export const signInWithGoogle = signIn;
export async function signOut() { const store = read(); if (store.demo) { delete store.demo; write({ ...store, signedOut: true }); return; } accountSync.close({ forget: true }); write({ ...store, signedOut: true }); }

export async function signInAgain() { accountSync.close(); write({ ...read(), signedOut: true }); }

// Letter U in the preview: the guest's records above play the account on
// the server, and the screens work on a copy of it, as on the phone. To see
// the app offline, run in the browser console:
//   localStorage.setItem("bakoor-app-preview-offline", "1")   (and removeItem to reconnect)
const OFFLINE_KEY = "bakoor-app-preview-offline";
const net = () => { if (localStorage.getItem(OFFLINE_KEY) === "1") throw new TypeError("Network request failed"); };
const missing = () => Object.assign(new Error("Row not found"), { code: 404 });
const previewServer = {
  list: async (entity) => { net(); return read()[entity] || []; },
  create: async (entity, record) => {
    net();
    const store = read();
    if ((store[entity] || []).some((item) => item.id === record.id)) throw Object.assign(new Error("Row already exists"), { code: 409 });
    const at = new Date().toISOString();
    write({ ...store, [entity]: [...(store[entity] || []), { ...record, created_date: at, updated_date: at }] });
  },
  update: async (entity, id, changes) => {
    net();
    const store = read();
    if (!(store[entity] || []).some((item) => item.id === id)) throw missing();
    write({ ...store, [entity]: store[entity].map((item) => (item.id === id ? { ...item, ...changes, updated_date: new Date().toISOString() } : item)) });
  },
  remove: async (entity, id) => {
    net();
    const store = read();
    if (!(store[entity] || []).some((item) => item.id === id)) throw missing();
    write({ ...store, [entity]: store[entity].filter((item) => item.id !== id) });
  },
};
const local = {
  get: (key) => { try { return localStorage.getItem(key); } catch { return null; } },
  set: (key, value) => { try { localStorage.setItem(key, value); } catch { /* this visit only */ } },
  remove: (key) => { try { localStorage.removeItem(key); } catch { /* nothing kept */ } },
};
const accountSync = createAccountSync({ storage: local, remoteFor: () => previewServer, newId });
export const { syncNow, useSyncStatus, onAccountChange, rejectedChanges, clearRejected } = accountSync;
export const syncStatus = accountSync.status;

const demoKey = "bakoor-app-preview-demo-v1";
const readDemo = () => { try { return JSON.parse(localStorage.getItem(demoKey) || "{}"); } catch { return {}; } };
const demoRecords = createLocalRecords({ read: readDemo, write: (store) => { try { localStorage.setItem(demoKey, JSON.stringify(store)); } catch { /* this visit only */ } }, newId });
const records = () => (read().demo ? demoRecords : accountSync.records());

// The demo (letter Q), as on the phone: the website's samples, kept apart.
export const DEMO_USER = Object.freeze({ $id: "demo", name: "", email: "", demo: true });
export async function startDemo() {
  try { if (!localStorage.getItem(demoKey)) localStorage.setItem(demoKey, JSON.stringify(demoStartStore())); } catch { /* this visit only */ }
  const store = read(); delete store.signedOut; write({ ...store, demo: true });
  return DEMO_USER;
}
export function demoStore() { try { return localStorage.getItem(demoKey) ? readDemo() : null; } catch { return null; } }
export function clearDemo() { try { localStorage.removeItem(demoKey); } catch { /* nothing kept */ } }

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

// Letter R in the preview: the export reads this browser's records; a note is
// kept here too (nothing reaches the operator from the preview).
const ENTITY_NAMES = Object.fromEntries(EXPORT_COLLECTIONS.map(([, name]) => [name, name]));
export async function exportAccount() {
  const isDemo = Boolean(read().demo);
  const store = isDemo ? readDemo() : read();
  return collectAccountExport({ entities: ENTITY_NAMES, list: (name) => store[name] || [], user: isDemo ? null : { id: guest.$id, email: guest.email, full_name: guest.name }, demo: isDemo });
}
export async function sendFeedback(user, record) {
  if (read().demo) throw Object.assign(new Error("DEMO"), { code: "DEMO" });
  return createLocalRecords({ read, write, newId }).createRecord("Feedback", user, { ...record, app_version: "preview" });
}
