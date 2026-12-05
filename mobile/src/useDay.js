import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildDayPathVariants, buildHabitTasks, buildProfileTimeBlocks, getLocalDate, minutesToTime, planningNotBefore, reservationBlock } from "@/lib/dayPath";
import { applyOffsets, normalizeRules } from "@/lib/prayerRules";
import { buildPlanSnapshot } from "@/lib/dayMemory";
import { donePrayers, recordPrayerDay } from "@/lib/weekStrip";
import { markBlock, planRevision, prayerRequest } from "@/lib/liveDay";
import { createRecord, dayPlanRepository, loadDayData, newId, syncDay, updateRecord } from "./backend";
import { refreshMonths, storage, todayTimes } from "./prayerTimes";

// The prayers done each day, kept on the phone for the week strip's dots
// (the website keeps the same record in the browser).
export const weekStore = {
  getItem: (key) => storage.getString(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};

// One day in the app (today or tomorrow): the person's data from Appwrite,
// the prayer times kept on the phone, and the day's plan (DayPlan
// revisions). Before approval the proposal is built by the website's own
// planner (the "balanced" path); after, the saved plan is the day.
// `date` null: nothing is loaded (the hook stays idle).
export function useDay(user, date) {
  const today = getLocalDate();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [head, setHead] = useState(undefined);
  const [prayerDay, setPrayerDay] = useState(null);
  const [prayerFailed, setPrayerFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  // The day as shown: the saved plan plus taps still on their way.
  const [local, setLocal] = useState(null);
  const repo = useMemo(() => dayPlanRepository(user), [user.$id]);
  const queue = useRef(Promise.resolve());

  const preference = data?.preference || null;
  const request = useMemo(() => prayerRequest(preference), [preference]);
  const rules = useMemo(() => normalizeRules(preference?.prayer_rules), [preference]);
  // The day's start and end: from the settings, changeable for this day
  // in «إعداد يومي» (the website keeps them per day too, in the plan).
  const [bounds, setBounds] = useState(null);
  const dayStart = bounds?.start || preference?.day_start_time || "04:00";
  const dayEnd = bounds?.end || preference?.day_end_time || "23:00";

  const load = useCallback(async () => {
    if (!date) return;
    setLoadError(false);
    try {
      const [loaded, heads] = await Promise.all([loadDayData(date), repo.load(date)]);
      setData(loaded);
      setHead(heads[0] || null);
      setLocal(null);
    } catch {
      setLoadError(true);
    }
  }, [date, repo]);
  useEffect(() => {
    setData(null);
    setHead(undefined);
    setPrayerDay(null);
    setBounds(null);
    load();
  }, [load]);

  // Prayer times: read from the phone at once, fetched in the background
  // only for a month that is not kept yet.
  const loaded = data !== null;
  useEffect(() => {
    if (!loaded || !date) return;
    setPrayerDay(todayTimes(request, date));
    setPrayerFailed(false);
    refreshMonths(request, date)
      .then(() => setPrayerDay(todayTimes(request, date)))
      .catch(() => setPrayerFailed(true));
  }, [loaded, request, date]);

  const timings = useMemo(() => (prayerDay ? applyOffsets(prayerDay.timings, rules.offsets) : null), [prayerDay, rules]);

  const habitTasks = useMemo(() => (data ? buildHabitTasks(data.habits, data.habitLogs, date, "ar") : []), [data, date]);
  const proposal = useMemo(() => {
    if (!data || !timings || head) return null;
    const profileBlocks = buildProfileTimeBlocks(preference, timings, date, "ar");
    return buildDayPathVariants({
      tasks: [...data.tasks, ...habitTasks],
      blocks: [...data.blocks, ...profileBlocks],
      timings,
      dayStart,
      dayEnd,
      date,
      language: "ar",
      profile: preference || {},
      notBefore: planningNotBefore(date, new Date()),
      today,
      prayerRules: rules,
    }).balanced;
  }, [data, habitTasks, timings, head, date, today, preference, dayStart, dayEnd, rules]);

  const snapshot = local || head?.snapshot || null;
  const schedule = snapshot?.schedule || proposal?.schedule || [];
  const completedIds = useMemo(() => new Set(snapshot?.completed_ids || []), [snapshot]);

  // The week strip's dots for this day.
  useEffect(() => {
    if (head && date) recordPrayerDay(weekStore, user.$id, date, donePrayers(completedIds));
  }, [head, date, completedIds, user.$id]);

  // Saves one revision on top of the current head; the screen already shows
  // the change, and goes back to the saved day if the save fails.
  const persist = useCallback((build, event) => {
    const run = queue.current.catch(() => {}).then(async () => {
      setSaving(true);
      let base = null;
      try {
        base = await repo.load(date).then((heads) => heads[0] || null);
        const next = build(base?.snapshot || null);
        const record = await repo.save(planRevision({ date, head: base, snapshot: next, event, operationId: newId(), recordedAt: new Date().toISOString() }));
        setHead(record);
        setLocal(null);
        syncDay(user, record.snapshot, date, data).catch(() => {});
        return record;
      } catch {
        setLocal(null);
        if (base !== null) setHead(base);
        setMessage({ text: "لم يُحفظ التغيير. تحقق من الاتصال وأعد المحاولة.", error: true });
        return null;
      } finally {
        setSaving(false);
      }
    });
    queue.current = run;
    return run;
  }, [repo, date, user, data]);

  const snapshotFrom = (previous, changes) => buildPlanSnapshot({
    schedule: changes.schedule || previous?.schedule || proposal.schedule,
    completedIds: changes.completedIds || new Set(previous?.completed_ids || []),
    actualByBlock: changes.actualByBlock || previous?.actual_by_block || {},
    dayStart: previous?.day_start || dayStart,
    dayEnd: previous?.day_end || dayEnd,
    variant: previous?.variant || "balanced",
    energy: previous?.energy || "medium",
    language: "ar",
    timezone: previous?.timezone || prayerDay?.timezone || "",
    tasks: data.tasks,
    previous,
    habitResults: changes.habitResults,
  });

  const approve = useCallback(async () => {
    if (!proposal || !timings) return null;
    const record = await persist((previous) => snapshotFrom(previous, {}), { type: "approve" });
    if (record) setMessage({ text: date === today ? "تم اعتماد المسار. يومك جاهز للتنفيذ." : "اعتُمدت خطة الغد." });
    return record;
  }, [proposal, timings, persist, date, today]);

  const toggle = useCallback((block, nowMinute) => {
    if (!head) return;
    const done = completedIds.has(block.id);
    // A prayer is marked prayed only once its time has come (AUDIT.md A-22).
    if (!done && block.kind === "prayer" && (date > today || (date === today && nowMinute < block.start))) {
      setMessage({ text: `لم يدخل وقت ${block.title} بعد (${minutesToTime(block.start % 1440)}).`, error: true });
      return;
    }
    const habit = block.sourceHabitId ? data.habits.find((item) => item.id === block.sourceHabitId) : null;
    const optimistic = markBlock(snapshot, block, !done, { habit, logDate: date });
    setLocal({ ...snapshot, completed_ids: [...optimistic.completedIds], actual_by_block: optimistic.actualByBlock, habit_results: optimistic.habitResults });
    if (!done && block.kind === "prayer") {
      const prayers = schedule.filter((item) => item.kind === "prayer");
      const all = prayers.every((item) => item.id === block.id || completedIds.has(item.id));
      setMessage({ text: all ? "أتممت الصلوات الخمس اليوم · تقبّل الله" : `تقبّل الله · ${block.title}`, undo: () => toggleBack(block) });
    }
    persist((previous) => snapshotFrom(previous, markBlock(previous, block, !done, { habit, logDate: date })), { type: done ? "reopen" : "complete", block_id: block.id });
  }, [head, completedIds, snapshot, schedule, data, date, today, persist]);

  const toggleBack = (block) => {
    persist((previous) => snapshotFrom(previous, markBlock(previous, block, false, { logDate: date })), { type: "reopen", block_id: block.id });
    setMessage(null);
  };

  // A task for Bakoor to place: the record the setup screen built (the
  // website's TaskComposer, field for field).
  const addTask = useCallback(async (record) => {
    const created = await createRecord("Task", user, record);
    setData((current) => ({ ...current, tasks: [...current.tasks, created] }));
    return created;
  }, [user]);

  // «إزالة المهمة»: the task is cancelled, as on the website.
  const removeTask = useCallback(async (id) => {
    const previous = data.tasks;
    setData((current) => ({ ...current, tasks: current.tasks.filter((task) => task.id !== id) }));
    try {
      await updateRecord("Task", id, { status: "cancelled" });
    } catch {
      setData((current) => ({ ...current, tasks: previous }));
      setMessage({ text: "لم تُحذف المهمة. أعد المحاولة.", error: true });
    }
  }, [data]);

  // A booked time (TimeBlock): from the setup screen or a free-time pill.
  const addBlock = useCallback(async ({ title, start, end }) => {
    const created = await createRecord("TimeBlock", user, {
      title,
      block_type: "fixed",
      scheduled_date: date,
      start_time: minutesToTime(start),
      end_time: minutesToTime(end),
      duration_minutes: end - start,
      is_locked: true,
      generated_by: "user",
      color_key: "amber",
      linked_task_id: "",
      linked_task_title: "",
      relative_offset_minutes: 0,
    });
    setData((current) => ({ ...current, blocks: [...current.blocks, created] }));
    return created;
  }, [user, date]);

  // A free stretch filled from the sheet; an approved day gets it in place.
  const fillGap = useCallback(async ({ title, start, end }) => {
    const created = await addBlock({ title, start, end });
    if (head) {
      const block = reservationBlock(created, "ar", start, end);
      await persist((previous) => {
        const next = [...previous.schedule.filter((item) => item.id !== block.id), block].sort((a, b) => a.start - b.start);
        return snapshotFrom(previous, { schedule: next });
      }, { type: "add_block", block_id: block.id });
    }
    setMessage({ text: `أُضيف «${title}» إلى يومك.` });
  }, [addBlock, head, persist]);

  const changeBounds = useCallback((start, end) => setBounds({ start, end }), []);

  return {
    date, today, data, loadError, reload: load, head, proposal, schedule, completedIds, timings, rules, prayerFailed, habitTasks,
    dayStart: snapshot?.day_start || dayStart, dayEnd: snapshot?.day_end || dayEnd,
    saving, message, clearMessage: () => setMessage(null), approve, toggle, fillGap, addTask, removeTask, addBlock, setBounds: changeBounds,
    ready: data !== null && head !== undefined,
  };
}
