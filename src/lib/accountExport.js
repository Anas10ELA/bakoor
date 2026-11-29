// A complete, readable copy of one account's data, downloaded as JSON.
// Records are read fresh from the server (every page, every collection,
// including the full DayPlan history), never from the partial on-screen state,
// so the file is either complete or not produced at all.

export const EXPORT_FORMAT = "bakoor-account-export";
export const EXPORT_VERSION = 1;

// [key in the file, Base44 entity name]
export const EXPORT_COLLECTIONS = [
  ["preferences", "UserPreference"],
  ["tasks", "Task"],
  ["timeBlocks", "TimeBlock"],
  ["habits", "Habit"],
  ["habitLogs", "HabitLog"],
  ["goals", "Goal"],
  ["dailyReviews", "DailyReview"],
  ["dayPlans", "DayPlan"],
];

// `list(entity)` returns every record of that entity for the signed-in user
// (e.g. listAllRecords); a failure of any collection fails the export.
export async function collectAccountExport({ entities, list, user, now = new Date(), demo = false }) {
  if (!entities || typeof list !== "function") throw new Error("EXPORT_UNAVAILABLE");
  const lists = await Promise.all(EXPORT_COLLECTIONS.map(([, name]) => {
    const entity = entities[name];
    if (!entity) throw new Error("EXPORT_UNAVAILABLE");
    return list(entity, name);
  }));
  const data = {};
  const counts = {};
  EXPORT_COLLECTIONS.forEach(([key], index) => {
    const records = lists[index];
    if (!Array.isArray(records)) throw new Error("EXPORT_INVALID_COLLECTION");
    data[key] = records;
    counts[key] = records.length;
  });
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exported_at: now.toISOString(),
    demo,
    account: user ? { id: user.id ?? null, email: user.email ?? null, full_name: user.full_name ?? null } : null,
    counts,
    data,
  };
}

export function exportRecordCount(document) {
  return Object.values(document?.counts || {}).reduce((sum, value) => sum + (Number(value) || 0), 0);
}

export function exportFileName(now = new Date(), demo = false) {
  const pad = (value) => String(value).padStart(2, "0");
  const day = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return `${demo ? "bakoor-demo-data" : "bakoor-data"}-${day}.json`;
}

// Starts a browser download of the document. Returns the file name.
export function downloadJson(document, fileName, env = globalThis) {
  const blob = new env.Blob([JSON.stringify(document, null, 2)], { type: "application/json" });
  const url = env.URL.createObjectURL(blob);
  try {
    const link = env.document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.rel = "noopener";
    env.document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    // Give the browser a moment to start the download before releasing it.
    env.setTimeout(() => env.URL.revokeObjectURL(url), 1000);
  }
  return fileName;
}
