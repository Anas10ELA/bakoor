const todayDate = new Date();
const localDay = (offset = 0) => {
  const day = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() + offset, 12);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
};
const today = localDay(0);
// Demo habits have existed for two weeks, so the weekly continuity reads a
// real week instead of "1/21".
const habitsCreated = localDay(-14);

export const demoTasks = [
  {
    id: "task-study",
    title: "إعداد عرض للمشروع",
    status: "planned",
    category: "work",
    priority: "important",
    difficulty: "hard",
    energy_required: "high",
    scheduled_date: today,
    duration_minutes: 180,
    minimum_version: "إنجاز فقرة واحدة من العرض",
    minimum_duration_minutes: 15,
    is_deep_work: true,
  },
  {
    id: "task-room",
    title: "ترتيب غرفتي",
    status: "planned",
    category: "personal",
    priority: "important",
    difficulty: "light",
    energy_required: "low",
    scheduled_date: today,
    duration_minutes: 10,
    minimum_version: "ترتيب سطح المكتب فقط",
    minimum_duration_minutes: 5,
    is_deep_work: false,
  },
  {
    id: "task-gym",
    title: "الذهاب إلى النادي",
    description: "المدة تشمل الذهاب والتمرين والعودة",
    status: "planned",
    category: "health",
    priority: "important",
    difficulty: "hard",
    energy_required: "high",
    scheduled_date: today,
    duration_minutes: 120,
    minimum_version: "20 دقيقة مشي وتمارين خفيفة",
    minimum_duration_minutes: 20,
    is_deep_work: false,
  },
  {
    id: "task-book",
    title: "قراءة 10 صفحات من كتاب العادات",
    status: "planned",
    category: "growth",
    priority: "important",
    difficulty: "light",
    energy_required: "low",
    scheduled_date: today,
    duration_minutes: 20,
    minimum_version: "قراءة صفحتين",
    minimum_duration_minutes: 5,
    is_deep_work: false,
  },
  {
    id: "task-quran",
    title: "قراءة الورد القرآني",
    status: "planned",
    category: "worship",
    priority: "essential",
    difficulty: "light",
    energy_required: "low",
    scheduled_date: today,
    duration_minutes: 20,
    minimum_version: "قراءة صفحتين من القرآن",
    minimum_duration_minutes: 5,
    is_deep_work: false,
  },
];

export const demoBlocks = [
  {
    id: "block-breakfast",
    title: "إعداد الفطور وتناوله",
    block_type: "fixed",
    scheduled_date: today,
    start_time: "07:00",
    end_time: "07:45",
    duration_minutes: 45,
    is_locked: true,
    generated_by: "user",
    color_key: "amber",
    linked_task_id: "task-gym",
    linked_task_title: "الذهاب إلى النادي",
    relative_offset_minutes: 120,
  },
];

export const demoHabits = [
  { id: "habit-quran", title: "ورد قرآني", category: "worship", amount: 20, unit: "minutes", duration_minutes: 20, energy_required: "low", minimum_amount: 5, minimum_unit: "minutes", minimum_duration_minutes: 5, preferred_anchor: "after_fajr", repeat_days: [0, 1, 2, 3, 4, 5, 6], frequency_per_week: 7, completed_today: false, completion_count: 12, active: true, created_date: habitsCreated },
  { id: "habit-reading", title: "قراءة كتاب", category: "knowledge", amount: 10, unit: "pages", duration_minutes: 20, energy_required: "low", minimum_amount: 2, minimum_unit: "pages", minimum_duration_minutes: 5, preferred_anchor: "after_isha", repeat_days: [0, 1, 2, 3, 4, 5, 6], frequency_per_week: 7, completed_today: false, completion_count: 8, active: true, created_date: habitsCreated },
  { id: "habit-walk", title: "المشي", category: "health", amount: 30, unit: "minutes", duration_minutes: 30, energy_required: "medium", minimum_amount: 10, minimum_unit: "minutes", minimum_duration_minutes: 10, preferred_anchor: "after_asr", repeat_days: [0, 1, 2, 3, 4, 5, 6], frequency_per_week: 7, completed_today: false, completion_count: 5, active: true, created_date: habitsCreated },
];

// A believable past week: most days done, some at the minimum, a few missed
// (yesterday's walk is missed so "log yesterday" can be tried).
const demoWeek = [
  ["habit-quran", -6, 20, "minutes"], ["habit-quran", -5, 20, "minutes"], ["habit-quran", -4, 5, "minutes"], ["habit-quran", -3, 20, "minutes"], ["habit-quran", -2, 20, "minutes"], ["habit-quran", -1, 15, "minutes"],
  ["habit-reading", -6, 10, "pages"], ["habit-reading", -4, 2, "pages"], ["habit-reading", -3, 10, "pages"], ["habit-reading", -1, 10, "pages"],
  ["habit-walk", -5, 30, "minutes"], ["habit-walk", -3, 10, "minutes"], ["habit-walk", -2, 30, "minutes"],
];
const demoTargets = { "habit-quran": [20, 5], "habit-reading": [10, 2], "habit-walk": [30, 10] };
export const demoHabitLogs = [
  ...demoWeek.map(([habitId, offset, amount, unit]) => ({
    id: `habit-log-${habitId}-${offset}`,
    habit_id: habitId,
    log_date: localDay(offset),
    actual_amount: amount,
    actual_unit: unit,
    actual_duration_minutes: unit === "minutes" ? amount : amount * 2,
    completed_target: amount >= demoTargets[habitId][0],
    used_minimum: amount < demoTargets[habitId][0] && amount >= demoTargets[habitId][1],
    note: "",
  })),
  { id: "habit-log-reading-demo", habit_id: "habit-reading", log_date: today, actual_amount: 10, actual_unit: "pages", actual_duration_minutes: 18, completed_target: true, used_minimum: false, note: "" },
];
export const demoGoals = [];
export const demoReviews = [];
export const demoPreferences = [
  {
    id: "preference-demo",
    display_name: "مستخدم بكور",
    language: "ar",
    city: "Cairo",
    country: "Egypt",
    timezone: "Africa/Cairo",
    calculation_method: 5,
    theme: "auto",
    day_start_time: "04:00",
    day_end_time: "23:00",
    sleep_start_time: "22:30",
    commitment_type: "none",
    commitment_start_time: "08:00",
    commitment_end_time: "15:00",
    commute_minutes: 0,
    reserve_breakfast: false,
    breakfast_time: "07:00",
    breakfast_duration_minutes: 30,
    reserve_lunch: false,
    lunch_time: "14:30",
    lunch_duration_minutes: 30,
    reserve_dinner: false,
    dinner_time: "20:30",
    dinner_duration_minutes: 30,
    reserve_family_time: false,
    family_time: "19:00",
    family_duration_minutes: 60,
    peak_energy_anchor: "after_fajr",
    low_energy_anchor: "after_isha",
    planning_style: "balanced",
    target_buffer_minutes: 90,
    deep_work_session_minutes: 90,
    profile_version: 1,
    evening_planning_enabled: true,
    evening_planning_offset_minutes: 30,
    onboarding_complete: true,
  },
];

// Sample prayer times for the demo only (Cairo in late autumn), so evening
// scenarios happen at realistic hours instead of summer times.
export const fallbackPrayerTimes = {
  Fajr: "04:47",
  Sunrise: "06:16",
  Dhuhr: "11:42",
  Asr: "14:38",
  Maghrib: "16:59",
  Isha: "18:19",
};

export const initialDemoState = {
  tasks: demoTasks,
  blocks: demoBlocks,
  habits: demoHabits,
  habitLogs: demoHabitLogs,
  goals: demoGoals,
  reviews: demoReviews,
  preferences: demoPreferences,
};
