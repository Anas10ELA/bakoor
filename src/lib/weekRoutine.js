// «أسبوعي» and the templates on the phone (letter N): what the website's
// WeeklyRoutine, HabitsView's copyDay and Dashboard's previewFork/addBlueprint
// do, as plain functions, so the app and the tests share them. The website's
// own components are unchanged.

import { ALL_DAYS, ANCHOR_ORDER, blueprintUrl, forkPreview, habitFromItem, itemDays, previewHabits, readBlueprintHash, taskFromItem } from "./blueprint.js";
import { buildDayPath, buildHabitTasks, buildProfileTimeBlocks, taskDuplicatesHabit } from "./dayPath.js";

// The website: a shared link opens there for anyone, and in the app where it
// is installed and allowed to open the site's links.
export const SITE_ORIGIN = "https://6b16e555003b8d554288.appwrite.network";

// The week from its first day (Saturday in Arabic, as on the website).
export const weekOrder = (weekStartsOn = 6) => [...ALL_DAYS.slice(weekStartsOn), ...ALL_DAYS.slice(0, weekStartsOn)];

// A habit's weekdays; none saved means every day.
export function habitDays(habit) {
  return Array.isArray(habit?.repeat_days) && habit.repeat_days.length ? habit.repeat_days.map(Number) : ALL_DAYS;
}

// One weekday of the week view: its active habits, their minutes, and the
// habits grouped by the prayer they follow.
export function weekDay(habits = [], day) {
  const list = habits.filter((habit) => habit.active !== false && habitDays(habit).includes(day));
  return {
    habits: list,
    minutes: list.reduce((sum, habit) => sum + (Number(habit.duration_minutes) || 0), 0),
    groups: ANCHOR_ORDER
      .map((anchor) => ({ anchor, habits: list.filter((habit) => (ANCHOR_ORDER.includes(habit.preferred_anchor) ? habit.preferred_anchor : "flexible") === anchor) }))
      .filter((group) => group.habits.length),
  };
}

// «السبت، الاثنين» in the week's order, or null for every day.
export function habitDaysList(habit, order = weekOrder()) {
  const days = itemDays({ days: habit?.repeat_days });
  return days ? order.filter((day) => days.includes(day)) : null;
}

// «انسخ هذا اليوم إلى…»: a day's own habits (not the every-day ones, already
// there) get the chosen days too. The changes to save, one per habit.
export function copyDayChanges(habits = [], from, toDays = []) {
  const changes = [];
  for (const habit of habits.filter((item) => item.active !== false)) {
    const days = habitDays(habit);
    if (!days.includes(from) || days.length === 7) continue;
    const next = [...new Set([...days, ...toDays.map(Number)])].filter((day) => day >= 0 && day <= 6).sort((a, b) => a - b);
    if (next.length === days.length) continue;
    changes.push({ id: habit.id, changes: { repeat_days: next, frequency_per_week: next.length } });
  }
  return changes;
}

// The template in a link: the website's address («…/#bp=…») or the app's
// own («bakoor://…#bp=…»); null for anything else.
export function blueprintFromUrl(url) {
  const text = String(url || "");
  const at = text.indexOf("#");
  return at < 0 ? null : readBlueprintHash(text.slice(at));
}

export const shareUrl = (blueprint) => blueprintUrl(SITE_ORIGIN, blueprint);

// Where each template item would land in this person's day (the website's
// previewFork): the planner itself, in memory, with the items as habits.
// `data` is the day's data (useDay's), `timings` that date's prayer times.
export function forkPreviewFor(items, { date, today, data, timings, preference = null, rules, dayStart = "04:00", dayEnd = "23:00", language = "ar" }) {
  const habits = data?.habits || [];
  const plan = timings && data
    ? buildDayPath({
        tasks: [...(data.tasks || []), ...buildHabitTasks(habits, data.habitLogs || [], date, language), ...buildHabitTasks(previewHabits(items, language), [], date, language)],
        blocks: [...(data.blocks || []), ...buildProfileTimeBlocks(preference || {}, timings, date, language)],
        timings,
        dayStart,
        dayEnd,
        date,
        language,
        profile: preference || {},
        notBefore: null,
        today,
        prayerRules: rules,
      })
    : null;
  const preview = forkPreview(items, { plan, existingHabits: habits, isDuplicate: taskDuplicatesHabit });
  // Without prayer times nothing can be placed yet: keep all but duplicates.
  return plan ? preview : preview.map((item) => (item.status === "outside" ? { ...item, status: "fits", on: true } : item));
}

// What «أضف» saves (the website's addBlueprint): habits for the week as it
// is («week», each item on its days) or on chosen weekdays («weekly»);
// tasks on one date otherwise, each after its prayer.
export function blueprintRecords(items = [], when = { mode: "weekly", days: ALL_DAYS }, language = "ar") {
  const weekly = when.mode === "weekly" || when.mode === "week";
  return items.map((item) => (weekly
    ? { entity: "Habit", record: habitFromItem(item, language, when.mode === "week" ? (itemDays(item) || ALL_DAYS) : when.days) }
    : { entity: "Task", record: taskFromItem(item, when.date, language) }));
}
