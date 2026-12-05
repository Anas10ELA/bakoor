import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { getLocalDate } from "@/lib/dayPath";
import { refreshMonths } from "./prayerTimes";
import { readInputs, syncReminders } from "./reminders";

// The daily renewal (docs/native-app-plan.md §3): about twice a day, when
// the system allows, Android wakes Bakoor briefly to fetch a missing month
// of prayer times and schedule the week again, so the adhan keeps arriving
// even if the app is not opened for days. Defined at start-up, as the task
// manager requires.
export const REMINDER_TASK = "bakoor-reminders";

TaskManager.defineTask(REMINDER_TASK, async () => {
  try {
    const inputs = readInputs();
    if (inputs?.request) await refreshMonths(inputs.request, getLocalDate()).catch(() => 0);
    await syncReminders();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

export async function keepRenewing() {
  try {
    if (await TaskManager.isTaskRegisteredAsync(REMINDER_TASK)) return;
    await BackgroundTask.registerTaskAsync(REMINDER_TASK, { minimumInterval: 12 * 60 });
  } catch { /* scheduled on each open instead */ }
}

export async function stopRenewing() {
  try { if (await TaskManager.isTaskRegisteredAsync(REMINDER_TASK)) await BackgroundTask.unregisterTaskAsync(REMINDER_TASK); } catch { /* not registered */ }
}
