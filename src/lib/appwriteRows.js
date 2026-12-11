// The app's records in Appwrite (docs/native-app-plan.md §2.2): the same nine
// tables and fields as the website's Base44 entities, so a record moves
// between the two unchanged. Shared by the app (mobile/) and tested in Node;
// no browser or React Native APIs here.

export const APPWRITE_DATABASE = "bakoor";

// Entity name -> Appwrite table id and its columns (base44/entities/*.jsonc;
// tests/appwriteRows.test.mjs checks the lists still match those files).
export const APPWRITE_TABLES = Object.freeze({
  UserPreference: {
    id: "user_preference",
    columns: ["display_name", "avatar_key", "language", "city", "country", "timezone", "location_source", "latitude", "longitude", "calculation_method", "latitude_adjustment_method", "asr_school", "prayer_rules", "theme", "day_start_time", "day_end_time", "sleep_start_time", "sleep_wake_time", "sleep_duration_minutes", "sleep_latency_minutes", "wake_offset_before_fajr", "commitment_type", "commitment_start_time", "commitment_end_time", "commute_minutes", "reserve_breakfast", "breakfast_time", "breakfast_duration_minutes", "reserve_lunch", "lunch_time", "lunch_duration_minutes", "reserve_dinner", "dinner_time", "dinner_duration_minutes", "reserve_family_time", "family_time", "family_duration_minutes", "peak_energy_anchor", "low_energy_anchor", "planning_style", "target_buffer_minutes", "deep_work_session_minutes", "profile_version", "evening_planning_enabled", "evening_planning_offset_minutes", "last_planned_date", "last_plan_variant", "onboarding_complete"],
    json: ["prayer_rules"],
  },
  Task: {
    id: "task",
    columns: ["title", "description", "status", "category", "priority", "difficulty", "energy_required", "scheduled_date", "start_time", "end_time", "duration_minutes", "actual_minutes", "period_anchor", "time_block_id", "goal_id", "minimum_version", "minimum_duration_minutes", "suggested_from_task_id", "recurrence_key", "intention", "is_deep_work"],
  },
  TimeBlock: {
    id: "time_block",
    columns: ["title", "block_type", "scheduled_date", "start_time", "end_time", "duration_minutes", "prayer_anchor", "anchor_offset_minutes", "energy_level", "is_locked", "flexibility_minutes", "repeat_days", "color_key", "source_task_id", "source_segment_index", "generated_by", "linked_task_id", "linked_task_title", "relative_offset_minutes"],
  },
  Habit: {
    id: "habit",
    columns: ["title", "category", "amount", "unit", "duration_minutes", "energy_required", "minimum_amount", "minimum_unit", "minimum_duration_minutes", "preferred_anchor", "repeat_days", "frequency_per_week", "completed_today", "completion_count", "active", "habit_type", "break_plan", "break_why", "habit_identity", "habit_setup"],
  },
  HabitLog: {
    id: "habit_log",
    columns: ["habit_id", "log_date", "actual_amount", "actual_unit", "actual_duration_minutes", "completed_target", "used_minimum", "note"],
  },
  Goal: {
    id: "goal",
    columns: ["title", "area", "outcome", "status", "target_date", "weekly_minutes"],
  },
  DailyReview: {
    id: "daily_review",
    columns: ["review_date", "energy_level", "focus_quality", "deep_work_minutes", "planned_tasks", "completed_tasks", "completion_rate", "gratitude", "deferred_reason", "balance", "tomorrow_adjustment"],
    json: ["balance"],
  },
  // Revisions never change (Base44: update false): no update permission.
  DayPlan: {
    id: "day_plan",
    columns: ["plan_date", "operation_id", "parent_ids", "revision", "event", "snapshot"],
    json: ["event", "snapshot"],
    rights: ["read", "delete"],
  },
  // The sender reads their own note; the admins team reads, changes and
  // removes all of them (a table-wide permission set in Appwrite).
  Feedback: {
    id: "feedback",
    columns: ["message", "category", "language", "screen", "app_version"],
    rights: ["read"],
  },
});

function table(entity) {
  const found = APPWRITE_TABLES[entity];
  if (!found) throw new Error("APPWRITE_UNKNOWN_ENTITY");
  return found;
}

export const tableId = (entity) => table(entity).id;

// Appwrite gives a row's creator every right unless permissions are passed,
// so every create passes these: the owner only, with the table's own rights.
export function rowPermissions(entity, userId) {
  const id = String(userId || "");
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/.test(id)) throw new Error("APPWRITE_USER_REQUIRED");
  return (table(entity).rights || ["read", "update", "delete"]).map((right) => `${right}("user:${id}")`);
}

// A website record -> the row's data: only the table's columns (Base44's own
// id, dates and owner are left out; Appwrite keeps its own), nested objects
// as JSON text. `undefined` is left out; null clears a column.
export function toRow(entity, record) {
  const { columns, json = [] } = table(entity);
  const data = {};
  for (const column of columns) {
    const value = record?.[column];
    if (value === undefined) continue;
    data[column] = json.includes(column) && value !== null && typeof value !== "string" ? JSON.stringify(value) : value;
  }
  return data;
}

function parseJson(value) {
  if (typeof value !== "string") return value ?? null;
  try { return JSON.parse(value); } catch { return null; }
}

// A row -> the record shape the website's logic expects: `id` and
// `created_date`/`updated_date`, nested objects parsed back.
export function fromRow(entity, row) {
  const { columns, json = [] } = table(entity);
  const record = { id: row?.$id, created_date: row?.$createdAt, updated_date: row?.$updatedAt };
  for (const column of columns) {
    if (!row || !(column in row)) continue;
    record[column] = json.includes(column) ? parseJson(row[column]) : row[column];
  }
  return record;
}
