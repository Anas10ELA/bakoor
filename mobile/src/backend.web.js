import { createDayPlanRepository, taskProgress } from "@/lib/dayMemory";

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

export async function currentUser() { return read().signedOut ? null : guest; }
export async function signIn() { const store = read(); delete store.signedOut; write(store); return guest; }
export const signUp = signIn;
export async function sendEmailCode() { return guest.$id; }
export const confirmEmailCode = signIn;
// Google in the preview: the same guest (no real account, no Google page).
export const signInWithGoogle = signIn;
export async function signOut() { write({ ...read(), signedOut: true }); }

const matches = (record, filter) => Object.entries(filter).every(([key, value]) => (Array.isArray(value) ? value.includes(record[key]) : record[key] === value));

export async function listRecords(entity, filter = {}) {
  return (read()[entity] || []).filter((record) => matches(record, filter));
}

export async function createRecord(entity, user, record) {
  const store = read();
  const now = new Date().toISOString();
  const created = { ...record, id: newId(), created_date: now, updated_date: now };
  store[entity] = [...(store[entity] || []), created];
  write(store);
  return created;
}

export async function updateRecord(entity, id, changes) {
  const store = read();
  let updated = null;
  store[entity] = (store[entity] || []).map((record) => (record.id === id ? (updated = { ...record, ...changes, updated_date: new Date().toISOString() }) : record));
  write(store);
  return updated;
}

export async function deleteRecord(entity, id) {
  const store = read();
  store[entity] = (store[entity] || []).filter((record) => record.id !== id);
  write(store);
}

export async function habitWeek(dates) {
  const [habits, logs] = await Promise.all([listRecords("Habit"), listRecords("HabitLog", { log_date: dates })]);
  return { habits, logs };
}

export async function saveHabitLog(user, payload) {
  const [existing] = await listRecords("HabitLog", { habit_id: payload.habit_id, log_date: payload.log_date });
  return existing ? updateRecord("HabitLog", existing.id, payload) : createRecord("HabitLog", user, payload);
}

const OPEN_TASK = ["inbox", "planned", "in_progress", "deferred"];
export const tasksFor = (date) => listRecords("Task", { scheduled_date: date });

export async function loadDayData(date) {
  const [preferences, tasks, habits, habitLogs, blocks, doneTasks, reviews] = await Promise.all([
    listRecords("UserPreference"),
    listRecords("Task", { status: OPEN_TASK }),
    listRecords("Habit"),
    listRecords("HabitLog", { log_date: date }),
    listRecords("TimeBlock"),
    listRecords("Task", { status: "completed" }),
    listRecords("DailyReview"),
  ]);
  return { preference: preferences.at(-1) || null, tasks, habits, habitLogs, blocks, doneTasks, reviews };
}

export async function savePreference(user, existing, changes) {
  return existing?.id ? updateRecord("UserPreference", existing.id, changes) : createRecord("UserPreference", user, changes);
}

export function dayPlanRepository(user) {
  return createDayPlanRepository({
    list: (date) => listRecords("DayPlan", { plan_date: date }),
    create: (payload) => createRecord("DayPlan", user, payload),
  });
}

export async function syncDay(user, snapshot, date, data) {
  for (const update of taskProgress(snapshot, data.tasks, date)) await updateRecord("Task", update.id, update.changes);
  for (const payload of Object.values(snapshot.habit_results || {})) {
    if (payload.log_date !== date) continue;
    const [existing] = await listRecords("HabitLog", { habit_id: payload.habit_id, log_date: payload.log_date });
    if (existing) await updateRecord("HabitLog", existing.id, payload);
    else await createRecord("HabitLog", user, payload);
  }
}
