import { createDayPlanRepository, taskProgress } from "@/lib/dayMemory";
import { initialDemoState } from "../data/demoData.js";

// Records kept on the device, in the website's shape, behind the same calls
// as the app's Appwrite backend (mobile/src/backend.js): the app's demo
// («جرّب بلا حساب», letter Q, in MMKV) and the in-browser preview (in
// localStorage). `read()` returns the whole store ({ Task: [...], ... }),
// `write(store)` keeps it. No browser or React Native API here.
const OPEN_TASK = ["inbox", "planned", "in_progress", "deferred"];

// Newest first by a date field; among equal (or missing) dates, the one
// added last comes first.
const newest = (list, key) => [...list].reverse().sort((a, b) => String(b[key] || "").localeCompare(String(a[key] || "")));

const matches = (record, filter) => Object.entries(filter).every(([key, value]) => (Array.isArray(value) ? value.includes(record[key]) : record[key] === value));

export function createLocalRecords({ read, write, newId }) {
  const listRecords = async (entity, filter = {}) => (read()[entity] || []).filter((record) => matches(record, filter));
  const createRecord = async (entity, user, record) => {
    const store = read();
    const now = new Date().toISOString();
    const created = { ...record, id: newId(), created_date: now, updated_date: now };
    store[entity] = [...(store[entity] || []), created];
    write(store);
    return created;
  };
  const updateRecord = async (entity, id, changes) => {
    const store = read();
    let updated = null;
    store[entity] = (store[entity] || []).map((record) => (record.id === id ? (updated = { ...record, ...changes, updated_date: new Date().toISOString() }) : record));
    write(store);
    return updated;
  };
  const deleteRecord = async (entity, id) => {
    const store = read();
    store[entity] = (store[entity] || []).filter((record) => record.id !== id);
    write(store);
  };
  const saveHabitLog = async (user, payload) => {
    const [existing] = await listRecords("HabitLog", { habit_id: payload.habit_id, log_date: payload.log_date });
    return existing ? updateRecord("HabitLog", existing.id, payload) : createRecord("HabitLog", user, payload);
  };
  return {
    listRecords,
    createRecord,
    updateRecord,
    deleteRecord,
    saveHabitLog,
    newId,
    tasksFor: (date) => listRecords("Task", { scheduled_date: date }),
    habitWeek: async (dates) => {
      const [habits, logs] = await Promise.all([listRecords("Habit"), listRecords("HabitLog", { log_date: dates })]);
      return { habits, logs };
    },
    loadDayData: async (date) => {
      const [preferences, tasks, habits, habitLogs, blocks, doneTasks, reviews] = await Promise.all([
        listRecords("UserPreference"),
        listRecords("Task", { status: OPEN_TASK }),
        listRecords("Habit"),
        listRecords("HabitLog", { log_date: date }),
        listRecords("TimeBlock"),
        listRecords("Task", { status: "completed" }),
        listRecords("DailyReview"),
      ]);
      // In the order Appwrite's queries gave them: the latest settings, the
      // latest completed tasks and reviews first.
      return { preference: newest(preferences, "updated_date")[0] || null, tasks, habits, habitLogs, blocks, doneTasks: newest(doneTasks, "updated_date"), reviews: newest(reviews, "created_date") };
    },
    savePreference: (user, existing, changes) => (existing?.id ? updateRecord("UserPreference", existing.id, changes) : createRecord("UserPreference", user, changes)),
    dayPlanRepository: (user) => createDayPlanRepository({
      list: (date) => listRecords("DayPlan", { plan_date: date }),
      create: (payload) => createRecord("DayPlan", user, payload),
    }),
    syncDay: async (user, snapshot, date, data) => {
      for (const update of taskProgress(snapshot, data.tasks, date)) await updateRecord("Task", update.id, update.changes);
      for (const payload of Object.values(snapshot.habit_results || {})) {
        if (payload.log_date === date) await saveHabitLog(user, payload);
      }
    },
  };
}

// The demo's first store: the website's own samples (a few tasks, a fixed
// block, three habits with a believable week, Cairo's settings), by entity.
// Their ids are kept, so «انقلها إلى حسابي» never carries them (demoCarry.js).
export function demoStartStore() {
  const copy = (list) => (list || []).map((record) => ({ ...record }));
  return {
    UserPreference: copy(initialDemoState.preferences),
    Task: copy(initialDemoState.tasks),
    TimeBlock: copy(initialDemoState.blocks),
    Habit: copy(initialDemoState.habits),
    HabitLog: copy(initialDemoState.habitLogs),
    Goal: copy(initialDemoState.goals),
    DailyReview: copy(initialDemoState.reviews),
    DayPlan: [],
  };
}

// The demo store in the shape the website's carry-over reads.
export function demoCarryState(store) {
  if (!store) return null;
  return { tasks: store.Task || [], blocks: store.TimeBlock || [], habits: store.Habit || [] };
}
