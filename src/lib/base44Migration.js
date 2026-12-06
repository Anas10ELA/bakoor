import { EXPORT_COLLECTIONS, EXPORT_FORMAT, EXPORT_VERSION } from "./accountExport.js";
import { rowPermissions, tableId, toRow } from "./appwriteRows.js";

// Moving a Base44 account to Appwrite (letter Q, docs/native-app-plan.md
// §2.2): the website's «نزّل بياناتي» file (accountExport.js) becomes the
// rows to create for the person's Appwrite account. Each row keeps its Base44
// id, so the links between records (task.goal_id, time_block.source_task_id,
// habit_log.habit_id, day_plan.parent_ids…) stay right. Pure: the script
// (scripts/migrate-base44.mjs) does the reading and the writing.

// Appwrite's rule for a row id.
const ROW_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,35}$/;

// Written in this order: what others point to first, the settings last (the
// app reads the most recently changed preference).
const ORDER = ["Goal", "Habit", "Task", "TimeBlock", "HabitLog", "DailyReview", "DayPlan", "UserPreference"];

export function readAccountExport(document) {
  if (!document || document.format !== EXPORT_FORMAT) throw new Error("MIGRATION_NOT_AN_EXPORT");
  if (document.version !== EXPORT_VERSION) throw new Error("MIGRATION_UNKNOWN_VERSION");
  if (document.demo) throw new Error("MIGRATION_DEMO_EXPORT");
  const byEntity = {};
  for (const [key, entity] of EXPORT_COLLECTIONS) {
    const list = document.data?.[key];
    if (!Array.isArray(list)) throw new Error("MIGRATION_MISSING_COLLECTION");
    byEntity[entity] = list;
  }
  return byEntity;
}

const stamp = (record) => String(record?.updated_date || record?.created_date || "");

// → { rows: [{ entity, table, rowId, data, permissions }], skipped: [{ entity, id, reason }], counts }
export function migrationRows(document, userId) {
  const byEntity = readAccountExport(document);
  rowPermissions("Task", userId); // a valid Appwrite user id, even for an empty file
  const rows = [];
  const skipped = [];
  const counts = {};
  for (const entity of ORDER) {
    let list = byEntity[entity];
    // One settings record per account: the latest.
    if (entity === "UserPreference" && list.length > 1) {
      const latest = [...list].sort((a, b) => stamp(b).localeCompare(stamp(a)))[0];
      for (const record of list) if (record !== latest) skipped.push({ entity, id: record?.id ?? null, reason: "olderPreference" });
      list = [latest];
    }
    const seen = new Set();
    for (const record of list) {
      const id = record?.id == null ? "" : String(record.id);
      if (!ROW_ID.test(id)) { skipped.push({ entity, id: record?.id ?? null, reason: "badId" }); continue; }
      if (seen.has(id)) { skipped.push({ entity, id, reason: "duplicate" }); continue; }
      seen.add(id);
      const data = toRow(entity, record);
      // Keep the record's own dates (Appwrite accepts them from a server key),
      // so the order of tasks and plans stays as it was.
      if (record.created_date) data.$createdAt = record.created_date;
      if (record.updated_date) data.$updatedAt = record.updated_date;
      rows.push({ entity, table: tableId(entity), rowId: id, data, permissions: rowPermissions(entity, userId) });
      counts[entity] = (counts[entity] || 0) + 1;
    }
  }
  return { rows, skipped, counts };
}
