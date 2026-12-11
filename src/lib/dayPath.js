import { localizeMinimumVersion, localizeTitle, t } from "@/lib/i18n";
import { JUMUAH_AFTER_ADHAN, jumuahDay, ramadanDay } from "./prayerRules.js";
import { inferTaskIcon } from "@/lib/taskIcons";
import { habitLogCountsAsDone } from "@/lib/habitOutcome";
import { DAY_MINUTES, dayEndMinutes, minuteOnPlanDate, minuteToClock, prayerMinutes } from "@/lib/dayClock";

export { activeDay, crossesMidnight, dayEndMinutes, minuteOnPlanDate, prayerMinutes, validDayBounds } from "@/lib/dayClock";

const energyRank = { low: 1, medium: 2, high: 3 };

export const prayerDurations = {
  Fajr: 45,
  Dhuhr: 40,
  Asr: 40,
  Maghrib: 35,
  Isha: 40,
};

const prayerLabelKeys = {
  Fajr: "prayerFajr",
  Dhuhr: "prayerDhuhr",
  Asr: "prayerAsr",
  Maghrib: "prayerMaghrib",
  Isha: "prayerIsha",
};

export function timeToMinutes(value) {
  const match = String(value || "").match(/(\d{1,2}):(\d{2})/);
  if (!match) return 0;
  return Number(match[1]) * 60 + Number(match[2]);
}

// True for a real HH:MM clock value. timeToMinutes() reads anything else as
// 00:00, so callers that must not invent a midnight check this first.
export function isClockValue(value) {
  const match = String(value || "").match(/(\d{1,2}):(\d{2})/);
  return Boolean(match) && Number(match[1]) < 24 && Number(match[2]) < 60;
}

// A minute on the plan date's axis as a clock. Minutes past midnight (a day
// that ends at 02:00 reaches minute 1560) read as the next morning's time.
export function minutesToTime(value) {
  return minuteToClock(value);
}

export function getLocalDate(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

// From the calendar fields of `now`, so a zoned clock view (the city's
// clock) gives the city's tomorrow, not the device's.
export function getTomorrowDate(now = new Date()) {
  return nextDateAfter(getLocalDate(now));
}

// The day after a given YYYY-MM-DD date (not after the device clock), so a
// task deferred from tomorrow's plan really moves to the day after tomorrow.
export function nextDateAfter(date) {
  const [year, month, day] = String(date).split("-").map(Number);
  if (!year || !month || !day) return nextDateAfter(getLocalDate(new Date()));
  return getLocalDate(new Date(year, month - 1, day + 1, 12));
}

export function minuteOfDay(now = new Date()) {
  return now.getHours() * 60 + now.getMinutes();
}

// Unfinished tasks from earlier days carry into today, including deferred
// ones whose target day has passed: a deferral must never lose a task.
export function taskBelongsToDate(task, date, today = getLocalDate()) {
  if (["completed", "cancelled"].includes(task.status)) return false;
  if (!task.scheduled_date) return true;
  if (task.scheduled_date === date) return true;
  return date === today && task.scheduled_date < today;
}

// True when a task is shown today only because its own day already passed.
export function isOverdueTask(task, today = getLocalDate()) {
  if (["completed", "cancelled"].includes(task?.status)) return false;
  return Boolean(task?.scheduled_date && task.scheduled_date < today);
}

// Overdue tasks grouped for the "welcome back" review: how many days were
// missed and which tasks are waiting, oldest first.
export function summarizeOverdue(tasks = [], today = getLocalDate()) {
  const overdue = tasks
    .filter((task) => !task.is_habit && isOverdueTask(task, today))
    .sort((a, b) => String(a.scheduled_date).localeCompare(String(b.scheduled_date)));
  const oldest = overdue[0]?.scheduled_date || null;
  const daysAway = oldest ? Math.max(1, Math.round((dateNoon(today) - dateNoon(oldest)) / 86400000)) : 0;
  return {
    tasks: overdue,
    count: overdue.length,
    minutes: overdue.reduce((sum, task) => sum + roundToFive(task.duration_minutes), 0),
    oldest,
    daysAway,
  };
}

function dateNoon(date) {
  const [year, month, day] = String(date).split("-").map(Number);
  return new Date(year, month - 1, day, 12).getTime();
}

// "Keep only what matters": the overdue tasks that fit a share of today's
// free time, essential first, then the oldest. An essential task that does
// not fit whole is still kept when its minimum version fits (it is listed in
// `keepMinimum`), so the most important task is never the one pushed away
// day after day. The rest go to the caller to move to tomorrow or drop.
export function pickOverdueToKeep(overdueTasks = [], availableMinutes = 0, share = 0.7) {
  const priorityRank = { essential: 3, important: 2, optional: 1 };
  const budget = Math.max(0, Math.floor(availableMinutes * share));
  const keep = [];
  const keepMinimum = [];
  const release = [];
  let used = 0;
  [...overdueTasks]
    .sort((a, b) => (priorityRank[b.priority] || 2) - (priorityRank[a.priority] || 2)
      || String(a.scheduled_date || "").localeCompare(String(b.scheduled_date || "")))
    .forEach((task) => {
      const minutes = roundToFive(task.duration_minutes);
      if (task.priority !== "optional" && used + minutes <= budget) {
        keep.push(task);
        used += minutes;
        return;
      }
      const minimum = minimumMinutesFor(task);
      if (task.priority === "essential" && used + minimum <= budget) {
        keep.push(task);
        keepMinimum.push(task);
        used += minimum;
        return;
      }
      release.push(task);
    });
  return { keep, keepMinimum, release, usedMinutes: used, budget };
}

// Minutes of a task's minimum version: its own minimum, else 20 minutes,
// never more than the full task.
function minimumMinutesFor(task) {
  return Math.min(
    roundToFive(task.duration_minutes),
    roundToFive(task.minimum_duration_minutes || Math.min(20, Number(task.duration_minutes || 30)))
  );
}

// Unfinished one-off tasks from before `targetDate` (today's and older), the
// ones "prepare tomorrow" offers to move. Moving changes the same record's
// date; it never creates a copy.
export function unfinishedBefore(tasks = [], targetDate = getTomorrowDate()) {
  return tasks
    .filter((task) => !task.is_habit && !["completed", "cancelled"].includes(task.status) && task.scheduled_date && task.scheduled_date < targetDate)
    .sort((a, b) => String(b.scheduled_date).localeCompare(String(a.scheduled_date)));
}

export function normalizeRecurrenceKey(title) {
  return String(title || "")
    .trim()
    .toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Words that say how much or link words, not what the task is: numbers,
// units and small connecting words ("10 صفحات من", "20 min of").
const INTENT_NOISE = new Set([
  // Arabic small words
  "من", "في", "على", "الى", "إلى", "عن", "مع", "ثم", "او", "أو", "و", "حتى", "بعد", "قبل", "كل", "يوم", "اليوم", "يومي", "يوميا",
  // Arabic units (after "ال" is removed)
  "صفحة", "صفحات", "ص", "دقيقة", "دقائق", "د", "ساعة", "ساعات", "س", "مرة", "مرات", "ركعة", "ركعات", "ركعتين", "اية", "آية", "ايات", "آيات",
  "جزء", "اجزاء", "أجزاء", "حزب", "احزاب", "أحزاب", "ربع", "نصف", "كيلو", "كم", "كلم", "خطوة", "خطوات", "كوب", "أكواب", "اكواب",
  // English
  "of", "the", "a", "an", "to", "for", "in", "on", "with", "at", "and", "or", "my", "daily", "today",
  "page", "pages", "min", "mins", "minute", "minutes", "hour", "hours", "h", "m", "time", "times", "rep", "reps", "km", "step", "steps",
]);

function intentWords(title) {
  return [...new Set(normalizeRecurrenceKey(title)
    .split(" ")
    .map((word) => word.replace(/^ال(?=\p{L}{2,})/u, ""))
    .filter((word) => word && !/^\p{N}+$/u.test(word) && !INTENT_NOISE.has(word)))];
}

// A one-off task that repeats a habit already in the day is the same intent.
// Numbers, units and small words are ignored ("قراءة 10 صفحات من كتاب" reads
// as "قراءة كتاب"). Then:
// - a one-word habit ("قراءة") matches only a task with exactly that word, so
//   "قراءة العقد" or "مذاكرة الفيزياء" stay real tasks;
// - a longer habit ("ورد قرآني") matches a task holding all its words plus at
//   most one more ("قراءة الورد القرآني").
export function taskDuplicatesHabit(taskTitle, habitTitle) {
  return intentMatches(intentWords(taskTitle), intentWords(habitTitle));
}

function intentMatches(task, habit) {
  if (!task.length || !habit.length || habit.join("").length < 3) return false;
  if (habit.length === 1) return task.length === 1 && task[0] === habit[0];
  const taskSet = new Set(task);
  return habit.every((word) => taskSet.has(word)) && task.length - habit.length <= 1;
}

function weekdayForDate(date) {
  const [year, month, day] = String(date).split("-").map(Number);
  return new Date(year, month - 1, day, 12).getDay();
}

export function habitBelongsToDate(habit, date) {
  if (habit.active === false) return false;
  const repeatDays = Array.isArray(habit.repeat_days) && habit.repeat_days.length
    ? habit.repeat_days.map(Number)
    : [0, 1, 2, 3, 4, 5, 6];
  return repeatDays.includes(weekdayForDate(date));
}

export function buildHabitTasks(habits = [], habitLogs = [], date = getLocalDate(), language = "ar") {
  const logsForDate = habitLogs.filter((log) => log.log_date === date);
  // Only a minimum or full result takes a habit off the day's plan; a partial
  // result keeps it scheduled so the person can still reach the minimum.
  const isDone = (habit) => logsForDate.some((log) => log.habit_id === habit.id && habitLogCountsAsDone(log, habit));
  const partialAmount = (habit) => logsForDate
    .filter((log) => log.habit_id === habit.id)
    .reduce((max, log) => Math.max(max, Number(log.actual_amount || 0)), 0);
  // A habit to break (post-beta batch 3) is never booked in the day.
  return habits
    .filter((habit) => habit.habit_type !== "break")
    .filter((habit) => habitBelongsToDate(habit, date) && !isDone(habit))
    .map((habit) => {
      const amount = Number(habit.amount || 1);
      const minimumAmount = Math.min(amount, Number(habit.minimum_amount || 1));
      // A known unit is translated; one the person typed is shown as written.
      const unitKey = `habitUnit_${habit.unit}`;
      const unit = t(language, unitKey) === unitKey ? String(habit.unit || "") : t(language, unitKey);
      return {
        id: `habit-${habit.id}-${date}`,
        // Shown in the person's language (stored titles are Arabic); habit_title keeps the stored one.
        title: `${localizeTitle(habit.title, language)} · ${amount} ${unit}`,
        description: t(language, "habitScheduledDescription"),
        status: "planned",
        category: habit.category || "personal",
        priority: habit.category === "worship" ? "essential" : "important",
        difficulty: habit.energy_required === "high" ? "hard" : habit.energy_required === "medium" ? "medium" : "light",
        energy_required: habit.energy_required || "low",
        scheduled_date: date,
        duration_minutes: Number(habit.duration_minutes || 20),
        minimum_version: t(language, "habitMinimumTarget", { value: minimumAmount, unit }),
        minimum_duration_minutes: Number(habit.minimum_duration_minutes || 5),
        preferred_anchor: habit.preferred_anchor || "flexible",
        recurrence_key: `habit-${habit.id}`,
        source_habit_id: habit.id,
        habit_title: habit.title,
        habit_target_amount: amount,
        habit_minimum_amount: minimumAmount,
        habit_partial_amount: partialAmount(habit),
        habit_unit: habit.unit,
        is_habit: true,
        is_deep_work: false,
      };
    });
}

function profileRange(id, title, start, end, date, language, blockType = "fixed") {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end - start < 5 || start < 0 || end > 1440) return null;
  return {
    id: `profile-${id}-${date}`,
    title,
    subtitle: t(language, "fingerprintFixedSubtitle"),
    block_type: blockType,
    scheduled_date: date,
    start_time: minutesToTime(start),
    end_time: minutesToTime(end),
    duration_minutes: end - start,
    is_locked: true,
    generated_by: "profile",
    color_key: "profile",
  };
}

function placeProfileReservation({ id, title, start, duration, direction = "forward", date, language }, occupied, dayStart, dayEnd) {
  for (let offset = 0; offset <= 360; offset += 5) {
    const candidates = direction === "backward"
      ? [start - offset, start + offset]
      : [start + offset, start - offset];
    for (const candidate of candidates) {
      const end = candidate + duration;
      if (candidate < dayStart || end > dayEnd) continue;
      if (occupied.some((block) => overlaps(candidate, end, block))) continue;
      return profileRange(id, title, candidate, end, date, language, "profile");
    }
  }
  return null;
}

export function buildProfileTimeBlocks(profile = {}, timings = {}, date = getLocalDate(), language = "ar") {
  if (!profile || profile.onboarding_complete === false) return [];
  const sacred = buildSacredBlocks(timings, language);
  const dayStart = timeToMinutes(profile.day_start_time || "04:00");
  // Reservations (meals, commute, family) stay before midnight.
  const dayEnd = Math.min(DAY_MINUTES, dayEndMinutes(dayStart, profile.day_end_time || "23:00"));
  const reservations = [];
  const occupied = [...sacred];
  const addReservation = (options) => {
    const block = placeProfileReservation({ ...options, date, language }, occupied, dayStart, dayEnd);
    if (!block) return;
    reservations.push(block);
    occupied.push({ start: timeToMinutes(block.start_time), end: timeToMinutes(block.end_time) });
  };

  const commitmentType = profile.commitment_type || "none";
  const commitmentStart = Math.max(dayStart, timeToMinutes(profile.commitment_start_time || "08:00"));
  const commitmentEnd = Math.min(dayEnd, timeToMinutes(profile.commitment_end_time || "15:00"));
  const commute = Math.max(0, Number(profile.commute_minutes || 0));
  if (commitmentType !== "none" && commitmentEnd > commitmentStart && commute > 0) {
    addReservation({ id: "commute-to", title: t(language, "fingerprintCommuteTo"), start: commitmentStart - commute, duration: commute, direction: "backward" });
    addReservation({ id: "commute-from", title: t(language, "fingerprintCommuteFrom"), start: commitmentEnd, duration: commute });
  }

  [
    ["breakfast", "fingerprintBreakfast"],
    ["lunch", "fingerprintLunch"],
    ["dinner", "fingerprintDinner"],
  ].forEach(([meal, labelKey]) => {
    if (!profile[`reserve_${meal}`]) return;
    addReservation({
      id: meal,
      title: t(language, labelKey),
      start: timeToMinutes(profile[`${meal}_time`]),
      duration: Math.max(10, Number(profile[`${meal}_duration_minutes`] || 30)),
    });
  });

  if (profile.reserve_family_time) {
    addReservation({
      id: "family",
      title: t(language, "fingerprintFamilyBlock"),
      start: timeToMinutes(profile.family_time || "19:00"),
      duration: Math.max(15, Number(profile.family_duration_minutes || 60)),
    });
  }

  const commitmentBlocks = [];
  if (commitmentType !== "none" && commitmentEnd > commitmentStart) {
    const blockers = occupied
      .filter((block) => block.end > commitmentStart && block.start < commitmentEnd)
      .sort((a, b) => a.start - b.start);
    let cursor = commitmentStart;
    let segment = 1;
    blockers.forEach((block) => {
      if (block.start - cursor >= 5) {
        const entry = profileRange(
          `commitment-${segment}`,
          t(language, `fingerprintCommitmentBlock_${commitmentType}`),
          cursor,
          Math.min(block.start, commitmentEnd),
          date,
          language,
          "profile"
        );
        if (entry) commitmentBlocks.push(entry);
        segment += 1;
      }
      cursor = Math.max(cursor, block.end);
    });
    if (commitmentEnd - cursor >= 5) {
      const entry = profileRange(
        `commitment-${segment}`,
        t(language, `fingerprintCommitmentBlock_${commitmentType}`),
        cursor,
        commitmentEnd,
        date,
        language,
        "profile"
      );
      if (entry) commitmentBlocks.push(entry);
    }
  }

  return [...reservations, ...commitmentBlocks].sort((a, b) => timeToMinutes(a.start_time) - timeToMinutes(b.start_time));
}

// Suggestions for a future day from finished history only. A task that is
// still open (planned, deferred or in progress) is never offered as a new
// copy: it is either already in the target day or listed by
// unfinishedBefore() to be moved, so accepting a suggestion cannot create a
// second record of the same task.
export function buildTaskSuggestions(tasks = [], targetDate = getTomorrowDate(), limit = 5) {
  const keyOf = (task) => task.recurrence_key || normalizeRecurrenceKey(task.title);
  const isOpen = (task) => !["completed", "cancelled"].includes(task.status);
  const targetKeys = new Set(
    tasks
      .filter((task) => taskBelongsToDate(task, targetDate) || (isOpen(task) && (!task.scheduled_date || task.scheduled_date < targetDate)))
      .map(keyOf)
  );
  const groups = new Map();

  tasks
    .filter((task) => !task.is_habit && task.status !== "cancelled" && (!task.scheduled_date || task.scheduled_date < targetDate))
    .forEach((task) => {
      const key = keyOf(task);
      if (!key || targetKeys.has(key)) return;
      const current = groups.get(key) || { key, items: [] };
      current.items.push(task);
      groups.set(key, current);
    });

  return Array.from(groups.values())
    .map(({ key, items }) => {
      const sorted = [...items].sort((a, b) => String(b.scheduled_date || b.created_date || "").localeCompare(String(a.scheduled_date || a.created_date || "")));
      const latest = sorted[0];
      const measured = items.filter((item) => item.status === "completed").map((item) => Number(item.actual_minutes || 0)).filter((value) => value > 0);
      const learnedDuration = measured.length
        ? Math.round(measured.reduce((sum, value) => sum + value, 0) / measured.length / 5) * 5
        : Number(latest.duration_minutes || 30);
      return {
        key,
        source: latest,
        occurrenceCount: items.length,
        suggestedDuration: Math.max(5, learnedDuration),
      };
    })
    .sort((a, b) => b.occurrenceCount - a.occurrenceCount || String(b.source.scheduled_date || "").localeCompare(String(a.source.scheduled_date || "")))
    .slice(0, limit);
}

export function recommendPlanVariant({ profile = {}, reviews = [], date = getLocalDate() } = {}) {
  const recent = reviews
    .filter((review) => review.review_date && review.review_date < date)
    .sort((a, b) => String(b.review_date).localeCompare(String(a.review_date)))
    .slice(0, 3);
  const averageCompletion = recent.length
    ? Math.round(recent.reduce((sum, review) => sum + Number(review.completion_rate || 0), 0) / recent.length)
    : null;
  const lowEnergyDays = recent.filter((review) => review.energy_level === "low").length;
  const style = profile?.planning_style || "balanced";

  if (recent.length >= 2 && averageCompletion < 55) {
    return { id: "minimum", reasonKey: "recommendLowCompletion", averageCompletion, reviewCount: recent.length };
  }
  if (recent.length >= 2 && lowEnergyDays >= 2) {
    return { id: "minimum", reasonKey: "recommendLowEnergy", averageCompletion, reviewCount: recent.length };
  }
  if (style === "gentle") {
    return { id: "minimum", reasonKey: "recommendGentleProfile", averageCompletion, reviewCount: recent.length };
  }
  if (style === "ambitious" && recent.length >= 2 && averageCompletion >= 75) {
    return { id: "full", reasonKey: "recommendStrongHistory", averageCompletion, reviewCount: recent.length };
  }
  if (style === "ambitious") {
    return { id: "full", reasonKey: "recommendAmbitiousProfile", averageCompletion, reviewCount: recent.length };
  }
  return { id: "balanced", reasonKey: "recommendBalancedDefault", averageCompletion, reviewCount: recent.length };
}

function roundToFive(value) {
  return Math.max(5, Math.round(Number(value || 30) / 5) * 5);
}

// Prayer blocks plus the morning and evening adhkar. A prayer without a valid
// time is left out rather than drawn at 00:00. With `date` and `rules`
// (src/lib/prayerRules.js): Friday's Dhuhr is «صلاة الجمعة», and Ramadan adds
// «السحور», «الإفطار» and «التراويح». Prayers keep their own times.
export function buildSacredBlocks(timings = {}, language = "ar", { date = null, rules = null } = {}) {
  // Minutes on the plan date's axis: an Isha after midnight reads as 1440+.
  const minutes = prayerMinutes(timings);
  const blocks = Object.keys(prayerDurations).filter((key) => minutes[key] !== null).map((key) => {
    const start = minutes[key];
    const duration = prayerDurations[key];
    return {
      id: `prayer-${key}`,
      title: language === "ar" ? `${t(language, "prayer")} ${t(language, prayerLabelKeys[key])}` : `${t(language, prayerLabelKeys[key])} ${t(language, "prayer")}`,
      subtitle: t(language, "fromAdhan", { duration }),
      kind: "prayer",
      icon: "prayer",
      start,
      end: start + duration,
      duration,
      locked: true,
      color: "prayer",
    };
  });

  // Friday: from leaving for the mosque until after the prayer.
  if (jumuahDay(date, rules)) {
    const dhuhr = blocks.find((block) => block.id === "prayer-Dhuhr");
    if (dhuhr) {
      const lead = Number(rules.jumuah.lead) || 0;
      Object.assign(dhuhr, {
        title: t(language, "jumuahTitle"),
        subtitle: t(language, lead ? "jumuahSubtitleLead" : "jumuahSubtitle", { lead }),
        start: dhuhr.start - lead,
        end: dhuhr.start + JUMUAH_AFTER_ADHAN,
        duration: lead + JUMUAH_AFTER_ADHAN,
        jumuah: true,
      });
    }
  }

  const fajr = blocks.find((block) => block.id === "prayer-Fajr");
  const asr = blocks.find((block) => block.id === "prayer-Asr");
  // Ramadan: suhoor ends at the imsak (10 minutes before Fajr); iftar follows
  // the Maghrib prayer (dates at the adhan, then the prayer, then the meal);
  // taraweeh follows Isha. Each stops short of the next prayer.
  if (ramadanDay(date, rules)) {
    const maghrib = blocks.find((block) => block.id === "prayer-Maghrib");
    const isha = blocks.find((block) => block.id === "prayer-Isha");
    const ramadanBlock = (id, titleKey, subtitleKey, icon, start, end) => (end - start >= 10 ? {
      id, title: t(language, titleKey), subtitle: t(language, subtitleKey), kind: "adhkar", icon,
      start, end, duration: end - start, locked: true, color: "worship", ramadan: true,
    } : null);
    const extra = [
      fajr && ramadanBlock("ramadan-suhoor", "suhoorTitle", "suhoorSubtitle", "meal", fajr.start - 40, fajr.start - 10),
      maghrib && ramadanBlock("ramadan-iftar", "iftarTitle", "iftarSubtitle", "meal", maghrib.end, Math.min(maghrib.end + 30, isha ? isha.start : maghrib.end + 30)),
      isha && ramadanBlock("ramadan-taraweeh", "taraweehTitle", "taraweehSubtitle", "quran", isha.end, isha.end + 60),
    ].filter(Boolean);
    blocks.push(...extra);
  }
  if (fajr) blocks.push({
      id: "adhkar-morning",
      title: t(language, "morningAdhkarTitle"),
      subtitle: t(language, "morningFollows"),
      kind: "adhkar",
      icon: "quran",
      start: fajr.end,
      end: fajr.end + 15,
      duration: 15,
      locked: true,
      color: "worship",
    });
  if (asr) blocks.push({
      id: "adhkar-evening",
      title: t(language, "eveningAdhkarTitle"),
      subtitle: t(language, "eveningFollows"),
      kind: "adhkar",
      icon: "quran",
      start: asr.end,
      end: asr.end + 15,
      duration: 15,
      locked: true,
      color: "worship",
    });

  return blocks.sort((a, b) => a.start - b.start);
}

// A day that runs past midnight can reach the next morning's Fajr (a night
// shift until 06:00). That Fajr is reserved too, from the next day's times.
// Without them the planner does not guess (the dashboard waits for them).
export function nextMorningFajr(timings = {}, dayEnd = 0, language = "ar") {
  const fajr = buildSacredBlocks(timings, language).find((block) => block.id === "prayer-Fajr");
  if (!fajr || fajr.start + DAY_MINUTES >= dayEnd) return [];
  return [{ ...fajr, id: "prayer-Fajr-next", start: fajr.start + DAY_MINUTES, end: fajr.end + DAY_MINUTES }];
}

// Returns the first prayer block that a start–end range overlaps, or null.
export function findPrayerConflict(start, end, timings = {}, language = "ar") {
  if (!timings || !Object.keys(prayerDurations).some((key) => timings[key])) return null;
  return buildSacredBlocks(timings, language)
    .filter((block) => block.kind === "prayer")
    .find((block) => overlaps(start, end, block)) || null;
}

// «حجز وقت بنفسي» (2026-11-30): what booking start–end gives once the day is
// built — the prayers it crosses, and the pieces the timeline shows (the same
// cut as normalizeUserBlocks). No pieces: nothing is left outside the prayer.
export function bookingAroundPrayers(start, end, timings = {}, language = "ar", options = {}) {
  if (!timings || !Object.keys(prayerDurations).some((key) => timings[key])) return { prayers: [], pieces: [{ start, end }] };
  const prayers = buildSacredBlocks(timings, language, options).filter((block) => block.kind === "prayer");
  return { prayers: prayers.filter((block) => overlaps(start, end, block)), pieces: splitAroundPrayers(start, end, prayers) };
}

// Cuts a range around prayer blocks so a personal block never covers a prayer.
// Pieces shorter than five minutes are dropped.
export function splitAroundPrayers(start, end, prayers = []) {
  const pieces = [];
  let cursor = start;
  prayers
    .filter((block) => overlaps(start, end, block))
    .sort((a, b) => a.start - b.start)
    .forEach((block) => {
      if (block.start - cursor >= 5) pieces.push({ start: cursor, end: Math.min(block.start, end) });
      cursor = Math.max(cursor, block.end);
    });
  if (end - cursor >= 5) pieces.push({ start: cursor, end });
  return pieces;
}

function normalizeUserBlocks(block, language, prayers) {
  const start = timeToMinutes(block.start_time);
  const end = timeToMinutes(block.end_time);
  return splitAroundPrayers(start, end, prayers).map((piece, index) => ({
    ...normalizeUserBlock(block, language, piece.start, piece.end),
    id: index === 0 ? `fixed-${block.id}` : `fixed-${block.id}-${index + 1}`,
    ...(piece.start !== start || piece.end !== end ? { trimmedForPrayer: true } : {}),
  }));
}

// A reservation added into an already approved day (e.g. from a free-time
// pill), shaped exactly as the planner would place it, at given minutes.
export function reservationBlock(block, language, start, end) {
  return normalizeUserBlock(block, language, start, end);
}

function normalizeUserBlock(block, language, start = timeToMinutes(block.start_time), end = timeToMinutes(block.end_time)) {
  return {
    id: `fixed-${block.id}`,
    sourceId: block.id,
    title: localizeTitle(block.title, language),
    subtitle: block.subtitle || t(language, "fixedByYou"),
    kind: "fixed",
    icon: inferTaskIcon(block.title, "personal", block.block_type),
    start,
    end,
    duration: Math.max(5, end - start),
    locked: true,
    color: "fixed",
    linkedTaskId: block.linked_task_id,
    linkedTaskTitle: block.linked_task_title,
    relativeOffset: Number(block.relative_offset_minutes || 0),
  };
}

function overlaps(start, end, block) {
  return start < block.end && end > block.start;
}

function freeRanges(dayStart, dayEnd, occupied) {
  const sorted = occupied
    .filter((block) => block.end > dayStart && block.start < dayEnd)
    .sort((a, b) => a.start - b.start);
  const ranges = [];
  let cursor = dayStart;
  sorted.forEach((block) => {
    if (block.start > cursor) ranges.push({ start: cursor, end: block.start });
    cursor = Math.max(cursor, block.end);
  });
  if (cursor < dayEnd) ranges.push({ start: cursor, end: dayEnd });
  return ranges;
}

function occupiedMinutes(dayStart, dayEnd, blocks) {
  const ranges = blocks
    .map((block) => ({ start: Math.max(dayStart, block.start), end: Math.min(dayEnd, block.end) }))
    .filter((range) => range.end > range.start)
    .sort((a, b) => a.start - b.start);
  if (!ranges.length) return 0;
  let total = 0;
  let current = { ...ranges[0] };
  ranges.slice(1).forEach((range) => {
    if (range.start <= current.end) {
      current.end = Math.max(current.end, range.end);
      return;
    }
    total += current.end - current.start;
    current = { ...range };
  });
  return total + current.end - current.start;
}

// The five prayers as minutes on the plan date's axis, for the energy model
// only. Where a high-latitude day has no Fajr, Maghrib or Isha, a nearby
// estimate keeps the energy windows sensible; it is never shown or reserved
// as a prayer time (buildSacredBlocks leaves that prayer out). Planning is
// blocked without verified times, so all-missing reads as 0, as before.
function prayerAxis(timings) {
  const minutes = prayerMinutes(timings);
  const dhuhr = minutes.Dhuhr ?? 0;
  const asr = minutes.Asr ?? (minutes.Dhuhr !== null ? dhuhr + 200 : 0);
  const maghrib = minutes.Maghrib ?? (minutes.Asr !== null || minutes.Dhuhr !== null ? asr + 150 : 0);
  return {
    fajr: minutes.Fajr ?? (minutes.Dhuhr !== null ? Math.max(0, dhuhr - 420) : 0),
    dhuhr,
    asr,
    maghrib,
    isha: minutes.Isha ?? (minutes.Dhuhr !== null ? Math.min(DAY_MINUTES - 60, maghrib + 90) : 0),
  };
}

function energyAnchorRange(anchor, timings) {
  const { fajr, dhuhr, asr, maghrib, isha } = prayerAxis(timings);
  const ranges = {
    after_fajr: [fajr + prayerDurations.Fajr + 15, Math.min(dhuhr - 20, fajr + 240)],
    morning: [Math.max(fajr + 150, 8 * 60), dhuhr - 20],
    after_dhuhr: [dhuhr + prayerDurations.Dhuhr, Math.min(asr - 20, dhuhr + 180)],
    after_asr: [asr + prayerDurations.Asr + 15, maghrib - 15],
    evening: [maghrib + prayerDurations.Maghrib, isha - 15],
    after_isha: [isha + prayerDurations.Isha, isha + prayerDurations.Isha + 150],
  };
  const range = ranges[anchor];
  return range && range[1] > range[0] ? range : null;
}

function inEnergyRange(minute, range) {
  return Boolean(range && minute >= range[0] && minute < range[1]);
}

function energyAt(minute, timings, profile = {}) {
  const { fajr, dhuhr, asr, maghrib, isha } = prayerAxis(timings);
  const peakRange = energyAnchorRange(profile.peak_energy_anchor, timings);
  const lowRange = energyAnchorRange(profile.low_energy_anchor, timings);
  if (inEnergyRange(minute, lowRange)) return "low";
  if (inEnergyRange(minute, peakRange)) return "high";
  if (peakRange) {
    if (minute >= isha + prayerDurations.Isha) return "low";
    return "medium";
  }
  if (minute >= fajr + 60 && minute < dhuhr - 20) return "high";
  if (minute >= asr + prayerDurations.Asr + 15 && minute < maghrib - 15) return "medium";
  if (minute >= isha + prayerDurations.Isha) return "low";
  return "low";
}

function linkedEarliest(task, fixedBlocks) {
  const link = fixedBlocks.find((block) =>
    (block.linkedTaskId && block.linkedTaskId === task.id) ||
    (block.linkedTaskTitle && block.linkedTaskTitle === task.title)
  );
  return link ? link.start + link.relativeOffset : null;
}

// The prayer a task follows: a habit's own anchor, or a one-day task's
// period_anchor when it names a prayer. "morning" is the Task entity's default
// (every task has it), so it never anchors a task.
const TASK_PRAYER_ANCHORS = new Set(["after_fajr", "after_dhuhr", "after_asr", "after_maghrib", "after_isha"]);
export function taskAnchor(task) {
  if (task?.preferred_anchor) return task.preferred_anchor;
  return TASK_PRAYER_ANCHORS.has(task?.period_anchor) ? task.period_anchor : null;
}

function preferredAnchorEarliest(task, timings) {
  const anchor = taskAnchor(task);
  if (!anchor || anchor === "flexible") return null;
  // A habit tied to a prayer that has no time today has no anchor.
  const anchorPrayer = { after_fajr: "Fajr", morning: "Fajr", after_dhuhr: "Dhuhr", after_asr: "Asr", after_maghrib: "Maghrib", after_isha: "Isha" }[anchor];
  if (anchorPrayer && prayerMinutes(timings)[anchorPrayer] === null) return null;
  const { fajr, dhuhr, asr, maghrib, isha } = prayerAxis(timings);
  const anchors = {
    after_fajr: fajr + prayerDurations.Fajr + 15,
    morning: fajr + prayerDurations.Fajr + 15,
    after_dhuhr: dhuhr + prayerDurations.Dhuhr,
    after_asr: asr + prayerDurations.Asr + 15,
    after_maghrib: maghrib + prayerDurations.Maghrib,
    after_isha: isha + prayerDurations.Isha,
  };
  return Number.isFinite(anchors[anchor]) ? anchors[anchor] : null;
}

// Measured durations of finished tasks, grouped by recurrence key. Built once
// per plan instead of scanning every task for every task placed.
function buildLearningIndex(allTasks = []) {
  const index = new Map();
  allTasks.forEach((candidate) => {
    if (candidate.status !== "completed" || !(Number(candidate.actual_minutes || 0) > 0)) return;
    const key = candidate.recurrence_key || normalizeRecurrenceKey(candidate.title);
    if (!index.has(key)) index.set(key, []);
    index.get(key).push(Number(candidate.actual_minutes));
  });
  return index;
}

function taskLearning(task, learningIndex) {
  const key = task.recurrence_key || normalizeRecurrenceKey(task.title);
  const samples = learningIndex.get(key) || [];
  if (!samples.length) return { sampleCount: 0, expectedMinutes: Number(task.duration_minutes || 30) };
  const expectedMinutes = Math.max(5, Math.round(samples.reduce((sum, value) => sum + value, 0) / samples.length / 5) * 5);
  return { sampleCount: samples.length, expectedMinutes };
}

function candidateScore(start, duration, task, timings, earliest, profile) {
  const offered = energyAt(start, timings, profile);
  const required = task.energy_required || "medium";
  const difference = energyRank[offered] - energyRank[required];
  let score = difference === 0 ? 36 : difference > 0 ? 22 : -32 * Math.abs(difference);
  const axis = prayerAxis(timings);
  const fajr = axis.fajr;
  const dhuhrEnd = axis.dhuhr + prayerDurations.Dhuhr;
  const asrEnd = axis.asr + prayerDurations.Asr + 15;
  if (start < fajr) score -= 100;
  if (required === "high") score -= start / 120;
  if (required === "low" && start >= dhuhrEnd) score += 10;
  if (task.category === "worship" && (Math.abs(start - dhuhrEnd) <= 30 || Math.abs(start - asrEnd) <= 30)) score += 18;
  if (earliest !== null) score -= Math.abs(start - earliest) / 4;
  if (task.start_time) score -= Math.abs(start - timeToMinutes(task.start_time)) / 6;
  score -= duration / 1000;
  return score;
}

// `notBefore` is a hard lower bound (a later session of the same task must
// follow the earlier one); `earliest` is a soft target the score pulls toward.
function bestStart(duration, task, occupied, timings, dayStart, dayEnd, earliest = null, profile = {}, notBefore = null) {
  const ranges = freeRanges(dayStart, dayEnd, occupied);
  const candidates = [];
  ranges.forEach((range) => {
    const first = Math.max(range.start, earliest ?? dayStart, notBefore ?? dayStart);
    for (let start = Math.ceil(first / 5) * 5; start + duration <= range.end; start += 5) {
      candidates.push({ start, score: candidateScore(start, duration, task, timings, earliest, profile) });
    }
  });
  if (!candidates.length) return null;
  // One pass for the best start instead of sorting every candidate.
  let best = candidates[0];
  candidates.forEach((candidate) => {
    if (candidate.score > best.score || (candidate.score === best.score && candidate.start < best.start)) best = candidate;
  });
  let alternative = null;
  candidates.forEach((candidate) => {
    if (Math.abs(candidate.start - best.start) < 30) return;
    if (!alternative || candidate.score > alternative.score || (candidate.score === alternative.score && candidate.start < alternative.start)) alternative = candidate;
  });
  return {
    start: best.start,
    rawScore: best.score,
    alternativeStart: alternative?.start ?? null,
    alternativeDelta: alternative ? Math.max(0, Math.round(best.score - alternative.score)) : null,
  };
}

function buildDecision(task, start, offeredEnergy, earliest, profile, learning, placement, language) {
  const requiredEnergy = task.energy_required || "medium";
  const difference = energyRank[offeredEnergy] - energyRank[requiredEnergy];
  const energyMatched = difference === 0;
  const peakProtected = requiredEnergy === "high" && offeredEnergy === "high";
  const factors = [];
  let fitScore = 58;

  if (energyMatched) {
    fitScore += 20;
    factors.push(t(language, "decisionFactorEnergyMatch", { energy: t(language, requiredEnergy) }));
  } else if (difference > 0) {
    fitScore += 10;
    factors.push(t(language, "decisionFactorEnergySurplus"));
  } else {
    fitScore -= 12 * Math.abs(difference);
    factors.push(t(language, "decisionFactorEnergyCompromise"));
  }
  if (peakProtected) {
    fitScore += 8;
    factors.push(t(language, "decisionFactorPeak"));
  }
  if (earliest !== null) {
    const anchorDistance = Math.abs(start - earliest);
    fitScore += anchorDistance <= 15 ? 10 : anchorDistance <= 45 ? 6 : 2;
    factors.push(t(language, "decisionFactorAnchor"));
  }
  if (task.category === "worship") {
    fitScore += 6;
    factors.push(t(language, "decisionFactorPrayer"));
  }
  factors.push(t(language, "decisionFactorFixed"));

  if (learning.sampleCount > 0) {
    fitScore += Math.min(6, learning.sampleCount * 2);
    factors.push(t(language, "decisionFactorLearned", { value: learning.expectedMinutes, count: learning.sampleCount }));
  } else {
    factors.push(t(language, "decisionFactorEstimateNew", { value: Number(task.duration_minutes || 30) }));
  }
  if (task.__minimum) {
    fitScore += 5;
    factors.push(t(language, "decisionFactorMinimum"));
  }

  return {
    fitScore: Math.max(35, Math.min(98, Math.round(fitScore))),
    confidence: learning.sampleCount >= 3 ? "high" : learning.sampleCount > 0 ? "medium" : "profile",
    factors,
    energyMatched,
    peakProtected,
    requiredEnergy,
    offeredEnergy,
    userEstimate: Number(task.duration_minutes || 30),
    learnedEstimate: learning.expectedMinutes,
    learningSamples: learning.sampleCount,
    alternativeStart: placement.alternativeStart,
    alternativeDelta: placement.alternativeDelta,
    profileAnchor: profile?.peak_energy_anchor || "after_fajr",
  };
}

const DEEP_WORK_BREAK_MINUTES = 15;

// The first minute tasks may start at. For today, that is five minutes from
// now (rounded up to five); never before the day's start.
export function planningStartMinute(dayStart, dayEnd, notBefore = null) {
  if (!Number.isFinite(notBefore) || notBefore === null) return dayStart;
  const fromNow = Math.ceil((notBefore + 5) / 5) * 5;
  return Math.min(Math.max(dayStart, dayEnd), Math.max(dayStart, fromNow));
}

// The current minute to plan from, when the plan's day is under way: today,
// or yesterday's day that is still running after midnight (1440 + minutes).
// A future day is planned from its start (null).
export function planningNotBefore(planDate, now = new Date()) {
  const minute = minuteOnPlanDate(planDate, now);
  if (minute < 0) return null;
  if (!Number.isFinite(minute)) return null;
  return Math.floor(minute);
}

// Late in the day the app must ask, never decide: "finish the rest of today"
// or "prepare tomorrow". It is late once Isha has ended, or when less than an
// hour of the day is left.
export function lateDayState({ minute, timings = {}, dayEnd = "23:00", dayStart = "04:00" } = {}) {
  const end = typeof dayEnd === "number" ? dayEnd : dayEndMinutes(dayStart, dayEnd);
  const remainingMinutes = Math.max(0, end - minute);
  const isha = prayerMinutes(timings).Isha;
  const ishaEnd = isha !== null ? isha + prayerDurations.Isha : null;
  const afterIsha = ishaEnd !== null && minute >= ishaEnd;
  const shortDay = remainingMinutes < 60;
  return { late: afterIsha || shortDay, afterIsha, shortDay, remainingMinutes };
}

function taskChunks(task, profile = {}) {
  const total = roundToFive(task.duration_minutes);
  const sessionLimit = Math.max(30, Math.min(120, roundToFive(profile.deep_work_session_minutes || 90)));
  if (!task.is_deep_work || total <= sessionLimit) return [total];
  const chunks = [];
  let remaining = total;
  while (remaining > 0) {
    const size = Math.min(sessionLimit, remaining);
    chunks.push(size);
    remaining -= size;
  }
  return chunks;
}

function placementReason(task, offeredEnergy, earliest, language) {
  if (task.is_habit && task.preferred_anchor && task.preferred_anchor !== "flexible") return t(language, "reasonHabitAnchor");
  if (earliest !== null) return t(language, "reasonLinkedBlock");
  if (task.category === "worship") return t(language, "reasonNearPrayer");
  if (task.energy_required === "high" && offeredEnergy === "high") return t(language, "reasonDeepWindow");
  if ((task.energy_required || "medium") === offeredEnergy) return t(language, "reasonEnergyMatch");
  return t(language, "reasonBestAvailable");
}

function rescuePriority(task, currentEnergy) {
  const priorityWeight = { essential: 30, important: 20, optional: 10 }[task?.priority] || 20;
  const preferredOrder = {
    low: { low: 3, medium: 2, high: 1 },
    medium: { medium: 3, low: 2, high: 1 },
    high: { high: 3, medium: 2, low: 1 },
  }[currentEnergy] || { medium: 3, low: 2, high: 1 };
  return priorityWeight + (preferredOrder[task?.energy_required || "medium"] || 1);
}

function firstRescueStart(duration, occupied, earliest, dayEnd) {
  const ranges = freeRanges(earliest, dayEnd, occupied);
  for (const range of ranges) {
    const start = Math.ceil(range.start / 5) * 5;
    if (start + duration <= range.end) return start;
  }
  return null;
}

export function rescueRemainingDay({
  schedule = [],
  tasks = [],
  completedIds = new Set(),
  currentMinute = 0,
  dayStart = 0,
  dayEnd = 1440,
  currentEnergy = "medium",
  useMinimum = false,
  language = "ar",
} = {}) {
  const completed = completedIds instanceof Set ? completedIds : new Set(completedIds);
  const taskById = new Map(tasks.map((task) => [task.id, task]));
  const preserved = schedule.filter((block) => block.kind !== "task" || completed.has(block.id));
  const remainingGroups = new Map();

  schedule
    .filter((block) => block.kind === "task" && !completed.has(block.id))
    .forEach((block) => {
      const key = block.sourceId || block.id;
      const current = remainingGroups.get(key) || { key, blocks: [] };
      current.blocks.push(block);
      remainingGroups.set(key, current);
    });

  const candidates = Array.from(remainingGroups.values())
    .map((group) => ({ ...group, task: taskById.get(group.key) }))
    .sort((a, b) => rescuePriority(b.task, currentEnergy) - rescuePriority(a.task, currentEnergy));

  const occupied = preserved.map((block) => ({ ...block }));
  const planned = [];
  const unscheduled = [];
  const earliest = Math.ceil(Math.max(dayStart, currentMinute + 5) / 5) * 5;
  let minimumCount = 0;
  let savedMinutes = 0;

  candidates.forEach(({ key, blocks: groupBlocks, task }) => {
    const originalMinutes = groupBlocks.reduce((sum, block) => sum + block.duration, 0);
    const minimumDescription = task?.minimum_version?.trim()
      ? localizeMinimumVersion(task.minimum_version.trim(), language)
      : t(language, "automaticMinimum");
    const minimumMinutes = Math.min(
      originalMinutes,
      roundToFive(task?.minimum_duration_minutes || Math.min(20, originalMinutes))
    );
    const durations = useMinimum ? [minimumMinutes] : groupBlocks.map((block) => block.duration);
    let groupPlaced = 0;

    durations.forEach((duration, index) => {
      const start = firstRescueStart(duration, occupied, earliest, dayEnd);
      if (start === null) return;
      const base = groupBlocks[Math.min(index, groupBlocks.length - 1)];
      const isMinimum = useMinimum;
      const entry = {
        ...base,
        id: isMinimum ? `task-${key}-minimum` : base.id,
        start,
        end: start + duration,
        duration,
        recovered: true,
        isMinimum,
        minimumVersion: isMinimum ? minimumDescription : undefined,
        originalMinutes: isMinimum ? originalMinutes : undefined,
        unscheduledMinutes: isMinimum ? Math.max(0, originalMinutes - duration) : undefined,
        subtitle: isMinimum ? minimumDescription : t(language, "reasonEnergyRescue"),
        placementReason: isMinimum ? t(language, "reasonMinimumRescue") : t(language, "reasonEnergyRescue"),
      };
      planned.push(entry);
      occupied.push({ ...entry, end: entry.end + 5 });
      groupPlaced += duration;
    });

    const requestedMinutes = useMinimum ? minimumMinutes : originalMinutes;
    if (groupPlaced < requestedMinutes) {
      unscheduled.push({ taskId: key, title: groupBlocks[0]?.title || task?.title, duration: requestedMinutes - groupPlaced });
    }
    if (groupPlaced === 0) {
      return;
    }
    if (useMinimum) {
      minimumCount += 1;
      savedMinutes += Math.max(0, originalMinutes - groupPlaced);
    }
  });

  return {
    schedule: [...preserved, ...planned].sort((a, b) => a.start - b.start || Number(b.locked) - Number(a.locked)),
    changedCount: planned.length,
    minimumCount,
    savedMinutes,
    unscheduled,
  };
}

export function buildDayPath({
  tasks = [],
  learningTasks = tasks,
  blocks = [],
  timings = {},
  dayStart = "04:00",
  dayEnd = "23:00",
  date = getLocalDate(),
  language = "ar",
  profile = {},
  notBefore = null,
  today = getLocalDate(),
  learningIndex = null,
  nextTimings = null,
  // Clock changes on this date in the plan's zone (zonedTime.clockChanges).
  // A skipped hour (clocks go forward) does not exist, so nothing is placed
  // in it; a repeated hour leaves the wall-clock plan as it is.
  clockChanges = [],
  // Competitive batch C1: Friday and Ramadan (src/lib/prayerRules.js).
  prayerRules = null,
} = {}) {
  const learned = learningIndex || buildLearningIndex(learningTasks);
  const startBoundary = timeToMinutes(dayStart);
  // A day may end after midnight (02:00 reads as 1560).
  const endBoundary = dayEndMinutes(startBoundary, dayEnd);
  // When planning the day that is already under way, tasks are only placed
  // from now on. Prayers and fixed blocks stay on the timeline as they are.
  const planFrom = planningStartMinute(startBoundary, endBoundary, notBefore);
  // The next morning's Fajr comes only from the next day's own verified times;
  // today's times are never reused for another date.
  const sacred = [...buildSacredBlocks(timings, language, { date, rules: prayerRules }), ...(nextTimings ? nextMorningFajr(nextTimings, endBoundary, language) : [])];
  // Every prayer that has a time protects its block, also when another prayer
  // could not be calculated (high latitudes).
  const prayers = sacred.filter((item) => item.kind === "prayer");
  const fixed = blocks
    .filter((block) => block.start_time && block.end_time && block.generated_by !== "zayd" && !block.source_task_id && (!block.scheduled_date || block.scheduled_date === date))
    .flatMap((block) => normalizeUserBlocks(block, language, prayers));
  const skipped = (Array.isArray(clockChanges) ? clockChanges : [])
    .filter((change) => Number.isFinite(change?.atMinute) && change.shift > 0)
    .map((change) => ({ id: `clock-change-${change.atMinute}`, start: change.atMinute, end: change.atMinute + change.shift, kind: "clock" }));
  const occupied = [...sacred, ...fixed, ...skipped];
  const planned = [];
  const unscheduled = [];

  const { kept, duplicates } = splitHabitDuplicates(tasks.filter((task) => taskBelongsToDate(task, date, today)), language);
  const activeTasks = kept
    .map((task) => ({
      task,
      earliest: linkedEarliest(task, fixed) ?? preferredAnchorEarliest(task, timings),
      learning: taskLearning(task, learned),
    }))
    .sort((a, b) => {
      const linkedDifference = Number(b.earliest !== null) - Number(a.earliest !== null);
      if (linkedDifference) return linkedDifference;
      return (energyRank[b.task.energy_required] || 2) - (energyRank[a.task.energy_required] || 2) ||
        Number(Boolean(b.task.is_deep_work)) - Number(Boolean(a.task.is_deep_work));
    });

  // High-energy deep work is not placed after Isha: a session that does not
  // fit before it is listed as unscheduled instead of landing at 22:00.
  const ishaStart = prayerMinutes(timings).Isha;
  const deepEnd = ishaStart !== null ? Math.min(endBoundary, ishaStart) : endBoundary;
  // Deep-work blocks keep a 15-minute break on both sides from other deep work.
  const deepOccupied = () => occupied.map((block) => (block.deep ? { start: block.start - DEEP_WORK_BREAK_MINUTES, end: block.end } : block));

  activeTasks.forEach(({ task, earliest, learning }) => {
    const chunks = taskChunks(task, profile);
    const isDeep = Boolean(task.is_deep_work);
    const highDeep = isDeep && (task.energy_required || "medium") === "high";
    let previousEnd = null;
    chunks.forEach((duration, index) => {
      // Session n+1 starts only after session n and its break, so sessions
      // stay in order ("2 of 4" never comes before "1 of 4").
      const after = previousEnd === null ? null : previousEnd + DEEP_WORK_BREAK_MINUTES;
      if (index > 0 && previousEnd === null) {
        unscheduled.push({ taskId: task.id, title: localizeTitle(task.title, language), duration });
        return;
      }
      const placement = bestStart(
        duration,
        task,
        isDeep ? deepOccupied() : occupied,
        timings,
        planFrom,
        highDeep ? deepEnd : endBoundary,
        index === 0 ? earliest : after,
        profile,
        after
      );
      if (placement === null) {
        previousEnd = null;
        unscheduled.push({ taskId: task.id, title: localizeTitle(task.title, language), duration });
        return;
      }
      const start = placement.start;
      previousEnd = start + duration;
      const offeredEnergy = energyAt(start, timings, profile);
      // A task tied to a prayer that could only fit much later is flagged, so
      // the person sees it did not fit in that window. That includes a window
      // that had already passed when the plan was built (Maghrib at 21:00).
      const anchor = taskAnchor(task);
      const anchorMissed = index === 0 && earliest !== null && anchor && anchor !== "flexible" && start - earliest > 60;
      const reason = anchorMissed
        ? t(language, earliest < planFrom ? "reasonAnchorPassed" : "reasonAnchorOverflow", { anchor: t(language, `habitAnchor_${anchor}`) })
        : placementReason(task, offeredEnergy, earliest, language);
      const entry = {
        id: `task-${task.id}-${index + 1}`,
        sourceId: task.id,
        title: localizeTitle(task.title, language),
        subtitle: chunks.length > 1
          ? `${t(language, "sessionOf", { current: index + 1, total: chunks.length })} · ${reason}`
          : reason,
        kind: "task",
        icon: inferTaskIcon(task.title, task.category, "task"),
        start,
        end: start + duration,
        duration,
        energy: task.energy_required || "medium",
        energyWindow: offeredEnergy,
        placementReason: reason,
        locked: false,
        color: task.energy_required || "medium",
        segment: index + 1,
        ...(anchorMissed ? { anchorMissed: true } : {}),
        ...(task.scheduled_date && task.scheduled_date < date ? { carriedFrom: task.scheduled_date } : {}),
        sourceHabitId: task.source_habit_id,
        habitTargetAmount: task.habit_target_amount,
        habitMinimumAmount: task.habit_minimum_amount,
        habitUnit: task.habit_unit,
        decision: buildDecision(task, start, offeredEnergy, earliest, profile, learning, placement, language),
      };
      planned.push(entry);
      // Deep-work sessions get a real 15-minute break before anything else.
      const rest = isDeep ? DEEP_WORK_BREAK_MINUTES : 5;
      occupied.push({ start: entry.start, end: entry.end + rest, deep: isDeep });
    });
  });

  const schedule = [...sacred, ...fixed, ...planned].sort((a, b) => a.start - b.start || Number(b.locked) - Number(a.locked));
  const requestedMinutes = activeTasks.reduce((sum, item) => sum + roundToFive(item.task.duration_minutes), 0);
  const anchorMinutes = occupiedMinutes(planFrom, endBoundary, [...sacred, ...fixed, ...skipped]);
  const availableMinutes = Math.max(0, endBoundary - planFrom - anchorMinutes);
  const scheduledMinutes = planned.reduce((sum, block) => sum + block.duration, 0);
  const unscheduledMinutes = unscheduled.reduce((sum, item) => sum + item.duration, 0);
  const bufferMinutes = Math.max(0, availableMinutes - scheduledMinutes);
  const loadRatio = availableMinutes > 0 ? requestedMinutes / availableMinutes : requestedMinutes > 0 ? 1 : 0;
  const risk = unscheduledMinutes > 0 || loadRatio > 0.92
    ? "overloaded"
    : loadRatio > 0.72 || bufferMinutes < 90
      ? "tight"
      : "balanced";
  return {
    date,
    schedule,
    sacred,
    fixed,
    planned,
    unscheduled,
    duplicates,
    dayStart: startBoundary,
    dayEnd: endBoundary,
    planFrom,
    startsLate: planFrom > startBoundary,
    scheduledMinutes,
    skipped,
    capacity: {
      requestedMinutes,
      anchorMinutes,
      availableMinutes,
      scheduledMinutes,
      unscheduledMinutes,
      bufferMinutes,
      loadRatio,
      risk,
    },
  };
}

// Marks shortened (minimum) blocks and records how much of each task's full
// duration the shortened version leaves unscheduled.
function withVariantMinimum(proposal, minimumTasks, language) {
  const minimumById = new Map(minimumTasks.filter((task) => task.__minimum).map((task) => [task.id, task]));
  const shortened = [];
  const schedule = proposal.schedule.map((block) => {
    const task = minimumById.get(block.sourceId);
    if (!task || block.kind !== "task") return block;
    const minimumVersion = task.minimum_version
      ? localizeMinimumVersion(task.minimum_version, language)
      : t(language, "automaticMinimum");
    const originalMinutes = Number(task.__originalMinutes || block.duration);
    const unscheduledMinutes = Math.max(0, originalMinutes - block.duration);
    if (unscheduledMinutes > 0) {
      shortened.push({ taskId: task.id, title: block.title, originalMinutes, plannedMinutes: block.duration, unscheduledMinutes });
    }
    return {
      ...block,
      isMinimum: true,
      minimumVersion,
      originalMinutes,
      unscheduledMinutes,
      subtitle: minimumVersion,
      placementReason: t(language, "reasonMinimumRescue"),
    };
  });
  const shortenedMinutes = shortened.reduce((sum, item) => sum + item.unscheduledMinutes, 0);
  return {
    ...proposal,
    schedule,
    shortened,
    capacity: { ...(proposal.capacity || {}), shortenedMinutes },
  };
}

function minimumTask(task) {
  return {
    ...task,
    __originalMinutes: roundToFive(task.duration_minutes),
    duration_minutes: minimumMinutesFor(task),
    is_deep_work: false,
    __minimum: true,
  };
}

// Tasks that repeat a habit of the same day are taken out (Anas, 2026-11-18:
// removed automatically, never silently) and reported in `duplicates`.
function splitHabitDuplicates(dayTasks, language) {
  const habits = dayTasks
    .filter((task) => task.is_habit)
    .map((task) => ({ task, words: intentWords(task.habit_title || task.title) }));
  const kept = [];
  const duplicates = [];
  dayTasks.forEach((task) => {
    if (task.is_habit || !habits.length) { kept.push(task); return; }
    const words = intentWords(task.title);
    const habit = habits.find((item) => intentMatches(words, item.words));
    if (!habit) { kept.push(task); return; }
    duplicates.push({
      taskId: task.id,
      title: localizeTitle(task.title, language),
      habitTitle: localizeTitle(habit.task.habit_title || habit.task.title, language),
    });
  });
  return { kept, duplicates };
}

export function buildDayPathVariants(options = {}) {
  const { tasks = [], date = getLocalDate(), language = "ar", today = getLocalDate() } = options;
  // Learned durations come from all tasks; built once for the three plans.
  const learningIndex = buildLearningIndex(options.learningTasks || tasks);
  const full = { ...buildDayPath({ ...options, learningIndex }), id: "full", shortened: [] };
  const duplicateIds = new Set(full.duplicates.map((item) => item.taskId));
  const sourceTasks = tasks.filter((task) => taskBelongsToDate(task, date, today) && !duplicateIds.has(task.id));
  const available = full.capacity.availableMinutes || 0;
  const styleShare = { gentle: 0.62, balanced: 0.76, ambitious: 0.9 }[options.profile?.planning_style] || 0.76;
  const protectedBuffer = Math.max(30, Number(options.profile?.target_buffer_minutes || 90));
  const budget = Math.max(60, Math.floor(Math.min(available * styleShare, Math.max(0, available - protectedBuffer)) / 5) * 5);
  const priorityRank = { essential: 3, important: 2, optional: 1 };
  const balancedTasks = [];
  const balancedOmitted = [];
  let used = 0;

  [...sourceTasks]
    .sort((a, b) => (priorityRank[b.priority] || 2) - (priorityRank[a.priority] || 2) || (energyRank[b.energy_required] || 2) - (energyRank[a.energy_required] || 2))
    .forEach((task) => {
      const fullMinutes = roundToFive(task.duration_minutes);
      if (used + fullMinutes <= budget) {
        balancedTasks.push(task);
        used += fullMinutes;
        return;
      }
      const smaller = minimumTask(task);
      if (used + smaller.duration_minutes <= budget && task.priority !== "optional") {
        balancedTasks.push(smaller);
        used += smaller.duration_minutes;
        return;
      }
      balancedOmitted.push({ taskId: task.id, title: localizeTitle(task.title, language), duration: fullMinutes });
    });

  // The balanced and minimum plans are built without the duplicates, so they
  // carry the full plan's list: the "not scheduled because it repeats a habit"
  // notice shows whichever plan the person looks at.
  const balancedBase = buildDayPath({ ...options, tasks: balancedTasks, learningIndex });
  const balanced = withVariantMinimum({
    ...balancedBase,
    id: "balanced",
    duplicates: full.duplicates,
    unscheduled: [...balancedBase.unscheduled, ...balancedOmitted],
  }, balancedTasks, language);
  const minimumTasks = sourceTasks.map(minimumTask);
  const minimum = withVariantMinimum({ ...buildDayPath({ ...options, tasks: minimumTasks, learningIndex }), id: "minimum", duplicates: full.duplicates }, minimumTasks, language);

  return { full, balanced, minimum };
}

export function canPlaceBlock(block, nextStart, schedule, dayStart, dayEnd) {
  const nextEnd = nextStart + block.duration;
  if (nextStart < dayStart || nextEnd > dayEnd) return false;
  return !schedule.some((other) => other.id !== block.id && overlaps(nextStart, nextEnd, other));
}

export function prayerAnchorForPeriod() {
  return "none";
}
