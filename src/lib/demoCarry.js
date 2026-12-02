// Launch batch 1 (2026-12-02): what a visitor built in the demo on this
// device — their own habits, today's and later tasks, and their fixed
// blocks — offered once to the account they then create or sign in to.
// Before this, all of it stayed behind in the demo (bakoor-demo-state-v5).
// The sample items the demo starts with are never carried.
import { initialDemoState } from "../data/demoData.js";

export const DEMO_STATE_KEY = "bakoor-demo-state-v5";
export const carryFlagKey = (userId) => `bakoor-demo-carry-v1:${userId}`;

const SEED_IDS = new Set(["tasks", "blocks", "habits"].flatMap((key) => (initialDemoState[key] || []).map((item) => item.id)));
// Fields the server sets, and the demo's own counters.
const STRIP = ["id", "created_date", "updated_date", "created_by", "created_by_id", "is_sample", "completed_today", "completion_count", "actual_minutes"];

const clean = (record) => Object.fromEntries(Object.entries(record || {}).filter(([key, value]) => !STRIP.includes(key) && value !== undefined));
const key = (value) => String(value || "").trim().replace(/\s+/g, " ").toLowerCase();

export function readDemoState(storage) {
  try {
    const value = JSON.parse(storage?.getItem(DEMO_STATE_KEY) || "null");
    return value && typeof value === "object" ? value : null;
  } catch { return null; }
}

// Already in the account: the same habit title, the same task on the same
// date, the same block at the same time — so a retry never doubles anything.
export function findInAccount(type, payload, account = {}) {
  if (type === "habit") return (account.habits || []).find((item) => item.active !== false && key(item.title) === key(payload.title)) || null;
  if (type === "task") return (account.tasks || []).find((item) => key(item.title) === key(payload.title) && (item.scheduled_date || "") === (payload.scheduled_date || "")) || null;
  if (type === "block") return (account.blocks || []).find((item) => key(item.title) === key(payload.title) && (item.scheduled_date || "") === (payload.scheduled_date || "") && item.start_time === payload.start_time) || null;
  return null;
}
export const alreadyInAccount = (type, payload, account) => Boolean(findInAccount(type, payload, account));

// What to offer. Each entry keeps its demo id as `from` (to re-link a block
// to its task after the task gets its account id) and the record to create.
export function demoCarryOver(state, { today, account = {} } = {}) {
  const empty = { habits: [], tasks: [], blocks: [] };
  if (!state || !today) return empty;
  const own = (item) => item && item.id && !SEED_IDS.has(item.id) && String(item.title || "").trim();
  const ahead = (date) => !date || date >= today;
  const habits = (state.habits || [])
    .filter((item) => own(item) && item.active !== false)
    .map((item) => ({ from: item.id, record: { ...clean(item), completed_today: false, completion_count: 0 } }))
    .filter(({ record }) => !alreadyInAccount("habit", record, account));
  const tasks = (state.tasks || [])
    .filter((item) => own(item) && !["completed", "cancelled"].includes(item.status) && ahead(item.scheduled_date))
    .map((item) => ({ from: item.id, record: { ...clean(item), status: "planned" } }))
    .filter(({ record }) => !alreadyInAccount("task", record, account));
  const blocks = (state.blocks || [])
    // Only blocks the visitor set themselves; blocks the planner made for a task are rebuilt.
    .filter((item) => own(item) && (item.generated_by || "user") === "user" && !item.source_task_id && item.start_time && item.end_time && (ahead(item.scheduled_date) || (item.repeat_days || []).length))
    .map((item) => ({ from: item.id, record: clean(item) }))
    .filter(({ record }) => !alreadyInAccount("block", record, account));
  return { habits, tasks, blocks };
}

export const carryCount = (offer) => (offer?.habits?.length || 0) + (offer?.tasks?.length || 0) + (offer?.blocks?.length || 0);

// A block linked to a carried task follows the task's new id; a link to
// anything else (a sample task) is dropped rather than left dangling.
export function relinkBlock(record, newIds) {
  if (!record.linked_task_id) return record;
  const id = newIds.get(record.linked_task_id);
  if (id) return { ...record, linked_task_id: id };
  const { linked_task_id, linked_task_title, relative_offset_minutes, ...rest } = record;
  return rest;
}

export function readCarryFlag(storage, userId) {
  try { return storage?.getItem(carryFlagKey(userId)) || ""; } catch { return ""; }
}

// "done": carried (the demo starts fresh next time); "declined": asked once, kept.
export function writeCarryFlag(storage, userId, value) {
  try {
    storage?.setItem(carryFlagKey(userId), value);
    if (value === "done") storage?.removeItem(DEMO_STATE_KEY);
  } catch { /* asked again next time */ }
}
