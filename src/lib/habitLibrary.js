// Ready-made awrad and habits that can be added with one tap. Each one is a
// complete Habit record (same fields the habit form writes), placed in its
// natural period between prayers through `preferred_anchor`. Morning and
// evening adhkar are not here: the day path already reserves them after Fajr
// and Asr.
//
// Titles are stored in Arabic (like every built-in title) and shown in
// English through i18n's known titles.

const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];

export const HABIT_LIBRARY = [
  { key: "quran", group: "wird", title: "ورد قرآني", category: "worship", amount: 4, unit: "pages", duration_minutes: 20, energy_required: "low", minimum_amount: 1, minimum_duration_minutes: 5, preferred_anchor: "after_fajr" },
  { key: "duha", group: "wird", title: "صلاة الضحى", category: "worship", amount: 4, unit: "rakahs", duration_minutes: 10, energy_required: "low", minimum_amount: 2, minimum_duration_minutes: 5, preferred_anchor: "morning" },
  { key: "istighfar", group: "wird", title: "الاستغفار", category: "worship", amount: 100, unit: "repetitions", duration_minutes: 5, energy_required: "low", minimum_amount: 33, minimum_duration_minutes: 5, preferred_anchor: "flexible" },
  { key: "hifz", group: "wird", title: "مراجعة حفظ القرآن", category: "worship", amount: 15, unit: "minutes", duration_minutes: 15, energy_required: "medium", minimum_amount: 5, minimum_duration_minutes: 5, preferred_anchor: "after_maghrib" },
  { key: "witr", group: "wird", title: "الوتر", category: "worship", amount: 3, unit: "rakahs", duration_minutes: 10, energy_required: "low", minimum_amount: 1, minimum_duration_minutes: 5, preferred_anchor: "after_isha" },
  { key: "walk", group: "habit", title: "المشي", category: "health", amount: 30, unit: "minutes", duration_minutes: 30, energy_required: "medium", minimum_amount: 10, minimum_duration_minutes: 10, preferred_anchor: "after_asr" },
  { key: "reading", group: "habit", title: "قراءة كتاب", category: "knowledge", amount: 10, unit: "pages", duration_minutes: 20, energy_required: "low", minimum_amount: 2, minimum_duration_minutes: 5, preferred_anchor: "after_isha" },
  { key: "family", group: "habit", title: "وقت مع العائلة", category: "family", amount: 30, unit: "minutes", duration_minutes: 30, energy_required: "low", minimum_amount: 10, minimum_duration_minutes: 10, preferred_anchor: "after_maghrib" },
];

// Suggested for a brand-new account: one wird and one habit.
export const WELCOME_DEFAULTS = ["quran", "walk"];

const normalize = (value) => String(value || "").trim().replace(/\s+/g, " ");

export function libraryItem(key) {
  return HABIT_LIBRARY.find((item) => item.key === key) || null;
}

// True when the person already has a habit with this preset's title.
export function libraryItemAdded(item, habits = []) {
  return habits.some((habit) => normalize(habit.title) === normalize(item.title));
}

export function availableLibraryItems(habits = []) {
  return HABIT_LIBRARY.filter((item) => !libraryItemAdded(item, habits));
}

// The Habit record written for a preset.
export function habitFromLibrary(item) {
  return {
    title: item.title,
    category: item.category,
    amount: item.amount,
    unit: item.unit,
    duration_minutes: item.duration_minutes,
    energy_required: item.energy_required,
    minimum_amount: Math.min(item.amount, item.minimum_amount),
    minimum_unit: item.unit,
    minimum_duration_minutes: Math.min(item.duration_minutes, item.minimum_duration_minutes),
    preferred_anchor: item.preferred_anchor,
    repeat_days: EVERY_DAY,
    frequency_per_week: 7,
    completed_today: false,
    completion_count: 0,
    active: true,
  };
}

// Sleep goals offered on the welcome screen, in minutes.
export const SLEEP_GOALS = [420, 450, 480, 510];
