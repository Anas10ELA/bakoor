import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { buildDayPathVariants, buildHabitTasks, buildTaskSuggestions, recommendPlanVariant, buildProfileTimeBlocks, dayEndMinutes, getLocalDate, getTomorrowDate, summarizeOverdue, unfinishedBefore, minuteOnPlanDate, minutesToTime, planningNotBefore, rescueRemainingDay, reservationBlock, timeToMinutes } from "@/lib/dayPath";
import { applyOffsets, normalizeRules } from "@/lib/prayerRules";
import { buildPlanSnapshot } from "@/lib/dayMemory";
import { linkedBookingFields } from "@/lib/planOptions";
import { moveMessage, resolveRevision } from "@/lib/dayEdit";
import { carryChanges, keepEssentialDecisions, openTaskForSuggestion, overdueChanges, suggestionRecord } from "@/lib/taskCarry";
import { donePrayers, fivePrayerStreak, recordPrayerDay } from "@/lib/weekStrip";
import { dayHarvest } from "@/lib/nowView";
import { reviewRecord } from "@/lib/dayReview";
import { routineStepKind } from "@/lib/routine";
import { buildHabitResultPayload, habitQuickAmounts } from "@/lib/habitOutcome";
import { applyHabitResult, completionQuestion, timelineGaps, estimateMessageKey, markBlock, planRevision, prayerRequest, recoverBlock } from "@/lib/liveDay";
import { t } from "@/lib/i18n";
import { completionMoment } from "@/lib/feedback";
import { feedback } from "./feedback";
import { createRecord, dayPlanRepository, loadDayData, newId, onAccountChange, syncDay, updateRecord } from "./backend";
import { refreshMonths, storage, todayTimes } from "./prayerTimes";
import { lang } from "./lang";
import { dayCalendarBlocks, onCalendarChange } from "./phoneCalendar";
import { prepWrites, tomorrowPrep } from "@/lib/tomorrowPrep";
import { closedIds as closedOf, deleteBlock, deleteReason, restoreBlocks, skipBlock } from "@/lib/taskStates";

// The prayers done each day, kept on the phone for the week strip's dots
// (the website keeps the same record in the browser).
export const weekStore = {
  getItem: (key) => storage.getString(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
};

// Today and tomorrow are two hooks with their own copy of the tasks: when
// one moves, adds or drops a task, the other reads its tasks again.
const taskListeners = new Set();

// One day in the app (today or tomorrow): the person's data from Appwrite,
// the prayer times kept on the phone, and the day's plan (DayPlan
// revisions). Before approval the proposal is built by the website's own
// planner (the "balanced" path); after, the saved plan is the day.
// `date` null: nothing is loaded (the hook stays idle).
export function useDay(user, date) {
  const today = getLocalDate();
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(false);
  // The day's heads: one normally; two or more when the day was changed
  // on two devices at once (the person picks the version to keep).
  const [heads, setHeads] = useState(undefined);
  const head = heads === undefined ? undefined : heads[0] || null;
  const setHead = (record) => setHeads(record ? [record] : []);
  const conflicts = heads && heads.length > 1 ? heads : [];
  const [prayerDay, setPrayerDay] = useState(null);
  const [prayerFailed, setPrayerFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  // A question before a block is done (the website's dialogs): «كم
  // استغرقت؟» for a task, the result for a habit, «لم أستطع» to move it.
  const [checkIn, setCheckIn] = useState(null);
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
      const [loaded, listed] = await Promise.all([loadDayData(date), repo.load(date)]);
      setData(loaded);
      setHeads(listed);
      setLocal(null);
      setDraft(null);
    } catch (error) {
      // "offline": this phone has never read the account (letter U).
      setLoadError(error?.code === "OFFLINE" ? "offline" : true);
    }
  }, [date, repo]);
  useEffect(() => {
    if (!date) return undefined;
    const listener = (from) => { if (from !== date) loadDayData(date).then(setData).catch(() => {}); };
    taskListeners.add(listener);
    return () => taskListeners.delete(listener);
  }, [date]);
  const tasksChanged = () => taskListeners.forEach((listener) => listener(date));
  useEffect(() => {
    setData(null);
    setHeads(undefined);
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

  // «مواعيد تقويم الهاتف» (letter Y): the phone calendar's busy times on the
  // day being planned, as fixed blocks (none unless turned on and allowed).
  // Read again when the setting changes and on coming back to Bakoor.
  const calendarZone = prayerDay?.timezone || null;
  const [calendarDay, setCalendarDay] = useState([]);
  useEffect(() => {
    if (!loaded || !date) return undefined;
    let alive = true;
    const read = () => dayCalendarBlocks(date, calendarZone, lang()).then((blocks) => {
      if (alive) setCalendarDay((previous) => (JSON.stringify(previous) === JSON.stringify(blocks) ? previous : blocks));
    });
    read();
    const offChange = onCalendarChange(read);
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") read(); });
    return () => { alive = false; offChange(); subscription.remove(); };
  }, [loaded, date, calendarZone]);

  const habitTasks = useMemo(() => (data ? buildHabitTasks(data.habits, data.habitLogs, date, lang()) : []), [data, date]);
  // The three plans (full / balanced / minimum) and the one Bakoor
  // recommends from the person's style and recent reviews; the person may
  // pick another before approving (the website's DayPlanPanel).
  const recommendation = useMemo(() => recommendPlanVariant({ profile: preference || {}, reviews: data?.reviews || [], date }), [preference, data, date]);
  const [chosenVariant, setChosenVariant] = useState(null);
  const variants = useMemo(() => {
    if (!data || !timings || head) return null;
    const profileBlocks = buildProfileTimeBlocks(preference, timings, date, lang());
    return buildDayPathVariants({
      tasks: [...data.tasks, ...habitTasks],
      // Completed tasks with real minutes teach the planner its estimates.
      learningTasks: [...data.tasks, ...(data.doneTasks || []), ...habitTasks],
      blocks: [...data.blocks, ...profileBlocks, ...calendarDay],
      timings,
      dayStart,
      dayEnd,
      date,
      language: lang(),
      profile: preference || {},
      notBefore: planningNotBefore(date, new Date()),
      today,
      prayerRules: rules,
    });
  }, [data, habitTasks, timings, head, date, today, preference, dayStart, dayEnd, rules, calendarDay]);
  const variant = chosenVariant || recommendation.id;
  const proposal = variants ? variants[variant] || variants.balanced : null;

  const snapshot = local || head?.snapshot || null;
  // «تعديل المسار» after approval: the path being edited, saved only when
  // it is approved again (the website's proposal in edit mode).
  const [draft, setDraft] = useState(null);
  // The account read back brought new data (letter U: another phone's
  // edits): the day is read again, and its plan too unless it
  // is being edited here.
  useEffect(() => {
    if (!date) return undefined;
    return onAccountChange(() => {
      if (loadError) { load(); return; }
      loadDayData(date).then(setData).catch(() => {});
      if (!draft && !local) repo.load(date).then(setHeads).catch(() => {});
    });
  }, [date, repo, draft, local, loadError, load]);
  const schedule = draft?.schedule || snapshot?.schedule || proposal?.schedule || [];
  const completedIds = useMemo(() => new Set(snapshot?.completed_ids || []), [snapshot]);
  // Skipped on purpose (post-beta batch 1), and done-or-skipped: what «الآن»,
  // the live notification and the widget treat as closed.
  const skippedIds = useMemo(() => new Set(snapshot?.skipped_ids || []), [snapshot]);
  const closedIds = useMemo(() => closedOf(snapshot), [snapshot]);
  const past = Boolean(date) && date < today;

  // The week strip's dots for this day, and (today) the days in a row with
  // all five prayers, read after today's dots are written.
  const [streak, setStreak] = useState(0);
  useEffect(() => {
    if (head && date) recordPrayerDay(weekStore, user.$id, date, donePrayers(completedIds));
    if (date && date === today) setStreak(fivePrayerStreak(weekStore, user.$id, today));
  }, [head, date, today, completedIds, user.$id]);

  // Saves one revision on top of the current head; the screen already shows
  // the change, and goes back to the saved day if the save fails.
  const persist = useCallback((build, event) => {
    const run = queue.current.catch(() => {}).then(async () => {
      setSaving(true);
      let base = null;
      try {
        const listed = await repo.load(date);
        base = listed[0] || null;
        // Two versions of the day: nothing is saved until one is chosen.
        if (listed.length > 1) { setHeads(listed); setLocal(null); return null; }
        const next = build(base?.snapshot || null);
        const record = await repo.save(planRevision({ date, head: base, snapshot: next, event, operationId: newId(), recordedAt: new Date().toISOString() }));
        setHead(record);
        setLocal(null);
        syncDay(user, record.snapshot, date, data).catch(() => {});
        return record;
      } catch (error) {
        setLocal(null);
        if (error?.heads?.length > 1) { setHeads(error.heads); return null; }
        if (base !== null) setHead(base);
        setMessage({ text: t(lang(), "appSaveFailed"), error: true });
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
    variant: previous?.variant || variant,
    energy: changes.energy || previous?.energy || "medium",
    language: lang(),
    timezone: previous?.timezone || prayerDay?.timezone || "",
    tasks: data.tasks,
    previous,
    habitResults: changes.habitResults,
    taskOverrides: changes.taskOverrides,
    skippedIds: changes.skippedIds,
    // «تم تحديث المسار» stays with the day until another rescue replaces it.
    rescueSummary: changes.rescueSummary || previous?.rescue_summary || null,
  });

  const approve = useCallback(async () => {
    if (!proposal || !timings) return null;
    const record = await persist((previous) => snapshotFrom(previous, {}), { type: "approve" });
    if (record) setMessage({ text: date === today ? t(lang(), "appPathApproved") : t(lang(), "appTomorrowApproved") });
    return record;
  }, [proposal, timings, persist, date, today]);

  // Shown at the tap; the saved revision follows (or the day goes back).
  const show = (changes) => setLocal({
    ...snapshot,
    ...(changes.schedule ? { schedule: changes.schedule } : {}),
    ...(changes.completedIds ? { completed_ids: [...changes.completedIds] } : {}),
    ...(changes.actualByBlock ? { actual_by_block: changes.actualByBlock } : {}),
    ...(changes.habitResults ? { habit_results: changes.habitResults } : {}),
    ...(changes.taskOverrides ? { task_overrides: changes.taskOverrides } : {}),
    ...(changes.skippedIds ? { skipped_ids: [...changes.skippedIds] } : {}),
  });

  const complete = useCallback((block, options = {}) => {
    const habit = block.sourceHabitId ? data.habits.find((item) => item.id === block.sourceHabitId) : null;
    if (skippedIds.has(block.id)) {
      const last = schedule.every((item) => item.sourceId !== block.sourceId || item.id === block.id || completedIds.has(item.id));
      reopenTask(block, last ? { status: "completed" } : null);
    }
    show(markBlock(snapshot, block, true, { habit, logDate: date, ...options }));
    feedback(completionMoment(block.id, new Set([...completedIds, block.id]), schedule.filter((item) => item.kind === "prayer").map((item) => item.id)));
    if (block.kind === "prayer") {
      const prayers = schedule.filter((item) => item.kind === "prayer");
      const all = prayers.every((item) => item.id === block.id || completedIds.has(item.id));
      setMessage({ text: all ? t(lang(), "appAllPrayers") : t(lang(), "appPrayerAccepted", { title: block.title }), undo: () => toggleBack(block) });
    } else if (options.minutes !== undefined) {
      setMessage({ text: t(lang(), estimateMessageKey(block.duration, options.minutes)), undo: () => toggleBack(block) });
    } else {
      setMessage({ text: t(lang(), "appDoneTitle", { title: block.title }), undo: () => toggleBack(block) });
    }
    return persist((previous) => snapshotFrom(previous, markBlock(previous, block, true, { habit, logDate: date, ...options })), { type: "complete", block_id: block.id });
  }, [snapshot, schedule, completedIds, skippedIds, data, date, persist]);

  const toggle = useCallback((block, nowMinute) => {
    // Two versions of the day: nothing changes until one is chosen.
    if (!head || conflicts.length) return;
    if (completedIds.has(block.id)) {
      show(markBlock(snapshot, block, false, { logDate: date }));
      persist((previous) => snapshotFrom(previous, markBlock(previous, block, false, { logDate: date })), { type: "reopen", block_id: block.id });
      return;
    }
    // A prayer is marked prayed only once its time has come (AUDIT.md A-22).
    if (block.kind === "prayer" && (date > today || (date === today && nowMinute < block.start))) {
      feedback("reject");
      setMessage({ text: t(lang(), "prayerNotYet", { prayer: block.title, time: minutesToTime(block.start % 1440) }), error: true });
      return;
    }
    const question = completionQuestion(block, data.habits, snapshot.actual_by_block);
    if (question === "habit") { openHabit(block); return; }
    if (question === "actual") { setCheckIn({ type: "actual", block }); return; }
    complete(block);
  }, [head, conflicts, completedIds, snapshot, data, date, today, persist, complete]);

  // A habit's result sheet, with what was already saved for the day.
  const openHabit = (block, defaultDuration) => {
    const habit = data.habits.find((item) => item.id === block.sourceHabitId);
    if (!habit) return false;
    const existing = snapshot.habit_results?.[habit.id]?.actual_amount > 0 ? snapshot.habit_results[habit.id] : data.habitLogs.find((log) => log.habit_id === habit.id && log.log_date === date) || null;
    setCheckIn({ type: "habit", block, habit, existing, defaultDuration });
    return true;
  };

  // «إنهاء المهمة» in focus mode (the website's completeFocusSession): a
  // task is completed with the focused minutes; a habit opens its result
  // with that time.
  const finishFocus = (blockId, minutes) => {
    const block = snapshot?.schedule.find((item) => item.id === blockId);
    if (!block || completedIds.has(block.id)) return null;
    if (block.sourceHabitId) { openHabit(block, minutes); return null; }
    return complete(block, { minutes });
  };

  const toggleBack = (block) => {
    persist((previous) => snapshotFrom(previous, markBlock(previous, block, false, { logDate: date })), { type: "reopen", block_id: block.id });
    setMessage(null);
  };

  // «احفظ الوقت وأكمل» / «أكمل دون تسجيل الوقت».
  const completeTask = useCallback((block, minutes, taskFinished) => {
    setCheckIn(null);
    return complete(block, { minutes, taskFinished });
  }, [complete]);

  // A habit's result from its check-in; throws when it was not saved, so
  // the sheet stays open with its error.
  const submitHabit = useCallback(async (payload, habit) => {
    show(applyHabitResult(snapshot, payload, habit));
    const record = await persist((previous) => snapshotFrom(previous, applyHabitResult(previous, payload, habit)), { type: "habit_result", block_id: snapshot.schedule.find((item) => item.sourceHabitId === payload.habit_id)?.id });
    if (!record) throw new Error("PLAN_NOT_SAVED");
    feedback("success");
    setMessage({ text: t(lang(), "habitResultSaved") });
  }, [snapshot, persist]);

  // One step of a routine (the website's completeRoutineStep): a habit saves
  // its full or minimum amount, a task the minutes it took (and the whole
  // task done), anything else is simply done. A prayer before its time is
  // refused with the reason; the player stays on that step.
  const completeRoutineStep = useCallback(async (block, { minutes, how }) => {
    if (!head || conflicts.length) return { ok: false };
    if (completedIds.has(block.id)) return { ok: true };
    const kind = routineStepKind(block);
    const habit = kind === "habit" ? data.habits.find((item) => item.id === block.sourceHabitId) : null;
    if (habit) {
      const quick = habitQuickAmounts(habit);
      try {
        await submitHabit(buildHabitResultPayload({ habit, logDate: date, actualAmount: how === "minimum" ? quick.minimum : quick.full, durationMinutes: minutes }), habit);
        return { ok: true };
      } catch {
        return { ok: false, text: t(lang(), "habitResultSaveError") };
      }
    }
    if (block.kind === "prayer" && (date > today || (date === today && minuteOnPlanDate(date, new Date()) < block.start))) {
      return { ok: false, text: t(lang(), "prayerNotYet", { prayer: block.title, time: minutesToTime(block.start % 1440) }) };
    }
    const record = await (kind === "task" ? complete(block, { minutes, taskFinished: true }) : complete(block));
    return record ? { ok: true } : { ok: false, text: t(lang(), "appSaveFailed") };
  }, [head, conflicts, completedIds, data, date, today, submitHabit, complete]);

  // «لم أستطع»: the block moves later today, or its task to tomorrow.
  const openRecovery = useCallback((block) => { if (!conflicts.length) setCheckIn({ type: "recover", block }); }, [conflicts]);
  const recover = useCallback(async (block, choice, start) => {
    setCheckIn(null);
    const reason = t(lang(), "reasonRecovered");
    show(recoverBlock(snapshot, block, choice, start, date, reason));
    const record = await persist((previous) => snapshotFrom(previous, recoverBlock(previous, block, choice, start, date, reason)), { type: choice === "tomorrow" ? "defer" : "reschedule", block_id: block.id });
    if (!record) { setMessage({ text: t(lang(), "recoveryError"), error: true }); return; }
    setMessage({ text: choice === "tomorrow" ? t(lang(), "movedTomorrow", { title: block.title }) : t(lang(), "recoveredAt", { title: block.title, time: minutesToTime(start % 1440) }) });
  }, [snapshot, date, persist]);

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
      setMessage({ text: t(lang(), "appTaskDeleteFailed"), error: true });
    }
  }, [data]);

  // A skipped or deleted task is "cancelled" in its record, and the day reads
  // only open tasks: bringing it back writes its status itself, so it returns
  // even after the day was read again (its earlier status, or completed when
  // this was its last open session).
  const reopenTask = (block, changes = null) => {
    if (block.kind !== "task" || !block.sourceId || block.sourceHabitId) return;
    const status = snapshot?.task_baselines?.[block.sourceId]?.status || "planned";
    updateRecord("Task", block.sourceId, changes || { status: status === "cancelled" ? "planned" : status }).catch(() => {});
  };

  // A long press (post-beta batch 1): skipped at once, saved after; again to
  // bring it back. Done blocks and prayers are not skipped.
  const skip = useCallback((block) => {
    if (!head || conflicts.length || completedIds.has(block.id)) return null;
    const skipped = !skippedIds.has(block.id);
    const changes = skipBlock(snapshot, block, skipped);
    if (skipped && !changes.skippedIds.has(block.id)) return null;
    show(changes);
    feedback(skipped ? "lift" : "success");
    setMessage({ text: t(lang(), skipped ? "taskSkippedToast" : "taskReopenedToast", { title: block.title }), ...(skipped ? { undo: () => skipBack(block) } : {}) });
    if (!skipped) reopenTask(block);
    return persist((previous) => snapshotFrom(previous, skipBlock(previous, block, skipped)), { type: skipped ? "skip" : "unskip", block_id: block.id });
  }, [head, conflicts, completedIds, skippedIds, snapshot, persist]);
  const skipBack = (block) => {
    reopenTask(block);
    persist((previous) => snapshotFrom(previous, skipBlock(previous, block, false)), { type: "unskip", block_id: block.id });
    setMessage(null);
  };

  // A swipe and its reason (post-beta batch 1): the block leaves the day at
  // once; the task is closed ("cancelled", as «إزالة» does on the setup
  // screen). The reason is kept in this revision's event only.
  const deleteFromDay = useCallback((block, reason = null) => {
    if (!head || conflicts.length) return null;
    const changes = deleteBlock(snapshot, block);
    if (!changes.removed.length) return null;
    show(changes);
    feedback("success");
    const sourceId = block.kind === "task" && !block.sourceHabitId ? block.sourceId : null;
    setMessage({
      text: t(lang(), "taskDeletedToast", { title: block.title }),
      undo: () => {
        if (sourceId) reopenTask(block, changes.override);
        persist((previous) => snapshotFrom(previous, restoreBlocks(previous, changes.removed, sourceId, changes.override)), { type: "undelete", block_id: block.id });
        setMessage(null);
      },
    });
    return persist((previous) => snapshotFrom(previous, deleteBlock(previous, block)), { type: "delete", block_id: block.id, ...(deleteReason(reason) ? { reason: deleteReason(reason) } : {}) });
  }, [head, conflicts, snapshot, persist]);

  // A past day that was never planned: its prayers only, to mark what was
  // prayed (no tasks are placed in the past).
  const logPastPrayers = useCallback(() => {
    if (!past || head || !timings || !data) return null;
    const prayersOnly = buildDayPathVariants({ tasks: [], learningTasks: [], blocks: [], timings, dayStart, dayEnd, date, language: lang(), profile: preference || {}, notBefore: null, today, prayerRules: rules }).balanced;
    return persist((previous) => snapshotFrom(previous, { schedule: prayersOnly.schedule }), { type: "past_prayers" });
  }, [past, head, timings, data, dayStart, dayEnd, date, preference, today, rules, persist]);

  // A booked time (TimeBlock): from the setup screen or a free-time pill.
  const addBlock = useCallback(async ({ title, start, end, link = null }) => {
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
      ...linkedBookingFields(link?.task || null, link?.offset || 0),
    });
    setData((current) => ({ ...current, blocks: [...current.blocks, created] }));
    return created;
  }, [user, date]);

  // A free stretch filled from the sheet; an approved day gets it in place.
  const fillGap = useCallback(async ({ title, start, end }) => {
    const created = await addBlock({ title, start, end });
    if (head) {
      const block = reservationBlock(created, lang(), start, end);
      await persist((previous) => {
        const next = [...previous.schedule.filter((item) => item.id !== block.id), block].sort((a, b) => a.start - b.start);
        return snapshotFrom(previous, { schedule: next });
      }, { type: "add_block", block_id: block.id });
    }
    setMessage({ text: t(lang(), "appAddedToDay", { title }) });
  }, [addBlock, head, persist]);

  const changeBounds = useCallback((start, end) => setBounds({ start, end }), []);

  // Tasks from other days (the website's OverdueReview, CarryOverTasks and
  // TaskSuggestions): today shows what earlier days left; tomorrow offers
  // today's unfinished tasks and the ones that keep coming back.
  const tomorrow = getTomorrowDate();
  const allTasks = data ? [...data.tasks, ...(data.doneTasks || [])] : [];
  const overdue = useMemo(() => (data && date === today ? summarizeOverdue(data.tasks, today) : { tasks: [], count: 0, minutes: 0 }), [data, date, today]);
  const carryTasks = useMemo(() => (data && date > today ? unfinishedBefore(data.tasks, date) : []), [data, date, today]);
  const suggestions = useMemo(() => (data && date > today ? buildTaskSuggestions(allTasks, date) : []), [data, date, today]);
  const [taskBusy, setTaskBusy] = useState(false);
  const [accepting, setAccepting] = useState("");

  // Shown at once; the tasks go back if a save fails.
  const changeTasks = async (entries) => {
    const changes = new Map(entries.map((entry) => [entry.task.id, entry.changes]));
    const before = new Map(entries.map((entry) => [entry.task.id, entry.task]));
    const apply = (map) => setData((current) => ({ ...current, tasks: current.tasks.map((task) => (map.has(task.id) ? { ...task, ...map.get(task.id) } : task)) }));
    apply(changes);
    try {
      for (const { task, changes: fields } of entries) await updateRecord("Task", task.id, fields);
      tasksChanged();
      return true;
    } catch {
      apply(before);
      return false;
    }
  };

  // «اليوم» / «غدًا» / «إسقاط» for tasks left from earlier days; a drop can
  // be undone for a few seconds.
  const resolveOverdue = async (decisions, quiet = false) => {
    if (!decisions.length) return true;
    setTaskBusy(true);
    const saved = await changeTasks(decisions.map(({ task, action }) => ({ task, changes: overdueChanges(action, { today, tomorrow }) })));
    setTaskBusy(false);
    if (!saved) { setMessage({ text: t(lang(), "overdueSaveError"), error: true }); return false; }
    const dropped = decisions.filter((item) => item.action === "drop").map((item) => item.task);
    if (dropped.length && !quiet) {
      const title = dropped.map((task) => task.title).join(t(lang(), "listComma"));
      setMessage({
        text: t(lang(), "droppedWithUndo", { title }),
        undo: async () => {
          const back = await changeTasks(dropped.map((task) => ({ task: { ...task, status: "cancelled" }, changes: { status: task.status === "cancelled" ? "planned" : task.status || "planned" } })));
          setMessage(back ? { text: t(lang(), "dropUndone", { title }) } : { text: t(lang(), "overdueSaveError"), error: true });
        },
      });
    }
    return true;
  };

  // «أبقِ الأهم فقط»: what fits today's free time stays, the rest goes to
  // tomorrow. After approval the free time is what is left of the saved path.
  const keepEssential = async () => {
    let freeAfterApproval = null;
    if (head && snapshot) {
      const start = timeToMinutes(snapshot.day_start || dayStart);
      const now = minuteOnPlanDate(date, new Date());
      freeAfterApproval = timelineGaps(snapshot.schedule, start, dayEndMinutes(start, snapshot.day_end || dayEnd)).gaps
        .filter((gap) => gap.end > now)
        .reduce((sum, gap) => sum + gap.end - Math.max(gap.start, now), 0);
    }
    const plan = keepEssentialDecisions(overdue, { tasks: data.tasks, today, fullCapacity: variants?.full?.capacity || null, freeAfterApproval });
    if (!(await resolveOverdue(plan.decisions, true))) return;
    const done = t(lang(), "keepEssentialDone", { keep: plan.keep, release: plan.release });
    setMessage({ text: plan.minimum ? `${done} ${t(lang(), "keepEssentialMinimum", { count: plan.minimum })}` : done });
  };

  // «انقلها إلى الغد»: the same tasks to this day, never copies.
  const carryOver = async (items) => {
    setTaskBusy(true);
    const saved = await changeTasks(items.map((task) => ({ task, changes: carryChanges(task, date) })));
    setTaskBusy(false);
    setMessage(saved ? { text: t(lang(), "carryMoved", { count: items.length }) } : { text: t(lang(), "overdueSaveError"), error: true });
  };

  // A suggestion becomes a task for this day; one still open is moved instead.
  const acceptSuggestion = async (suggestion) => {
    const open = openTaskForSuggestion(suggestion, carryTasks);
    if (open) { await carryOver([open]); return; }
    setAccepting(suggestion.key);
    try {
      await addTask(suggestionRecord(suggestion, date));
      tasksChanged();
      setMessage({ text: t(lang(), "suggestionAdded", { title: suggestion.source.title }) });
    } catch {
      setMessage({ text: t(lang(), "suggestionAddError"), error: true });
    } finally {
      setAccepting("");
    }
  };

  // «احصد يومك» (today's approved path): what was done, and the open tasks
  // that can move to tomorrow, the same records (the website's harvest).
  const harvest = useMemo(() => (data && head && date === today ? dayHarvest(snapshot?.schedule || [], completedIds, allTasks, date) : null), [data, head, date, today, snapshot, completedIds]);
  const moveToTomorrow = async (items) => {
    if (!items.length) return;
    setTaskBusy(true);
    const saved = await changeTasks(items.map((task) => ({ task, changes: carryChanges(task, tomorrow) })));
    setTaskBusy(false);
    setMessage(saved ? { text: t(lang(), "carryMoved", { count: items.length }) } : { text: t(lang(), "carryError"), error: true });
  };

  // «تجهيز الغد» (post-beta batch 2): open tasks move and repeated ones are
  // added, in one batch. Shown at once; an error says so and nothing is lost
  // (each move goes back, the records that were saved stay).
  const prep = useMemo(() => (data && head && date === today ? tomorrowPrep({ schedule: snapshot?.schedule || [], completedIds, tasks: allTasks, today, tomorrow }) : null), [data, head, date, today, tomorrow, snapshot, completedIds]);
  const prepareTomorrow = async (picked) => {
    const { moves, records } = prepWrites(prep, picked, tomorrow);
    const count = moves.length + records.length;
    if (!count) return false;
    setMessage({ text: t(lang(), "prepDone", { count }) });
    feedback("success");
    const [moved, created] = await Promise.all([
      moves.length ? changeTasks(moves) : true,
      Promise.allSettled(records.map((record) => createRecord("Task", user, record))),
    ]);
    const saved = (created || []).filter((result) => result.status === "fulfilled").map((result) => result.value);
    if (saved.length) setData((current) => ({ ...current, tasks: [...current.tasks, ...saved] }));
    tasksChanged();
    if (!moved || saved.length < records.length) {
      setMessage({ text: t(lang(), "prepFailed"), error: true });
      return false;
    }
    return true;
  };

  // «راجع يومي»: one review per day, updated when saved again.
  const review = data?.reviews?.find((item) => item.review_date === date) || null;
  const saveReview = async (summary, answers, quiet = false) => {
    const record = reviewRecord(summary, answers, date);
    try {
      const saved = review?.id ? await updateRecord("DailyReview", review.id, record) : await createRecord("DailyReview", user, record);
      const stored = { ...review, ...record, ...saved };
      setData((current) => ({ ...current, reviews: [stored, ...(current.reviews || []).filter((item) => item.id !== stored.id)] }));
      if (!quiet) setMessage({ text: t(lang(), "reviewSaved") });
      return true;
    } catch {
      setMessage({ text: t(lang(), "appReviewSaveFailed"), error: true });
      return false;
    }
  };

  // «أنقذ بقية يومي» (the website's rescueDay): the open tasks are placed
  // again from now, by energy, in the minimum version when chosen; prayers,
  // bookings and what is done stay where they are.
  const rescue = useCallback(async ({ energy, useMinimum }) => {
    if (!head) return null;
    const start = timeToMinutes(snapshot.day_start || dayStart);
    const end = dayEndMinutes(start, snapshot.day_end || dayEnd);
    const onAxis = minuteOnPlanDate(date, new Date());
    const result = rescueRemainingDay({
      schedule: snapshot.schedule,
      tasks: [...data.tasks, ...habitTasks],
      completedIds,
      currentMinute: Number.isFinite(onAxis) ? Math.max(0, Math.floor(onAxis)) : end,
      dayStart: start,
      dayEnd: end,
      currentEnergy: energy,
      useMinimum,
      language: lang(),
    });
    const record = await persist((previous) => snapshotFrom(previous, { schedule: result.schedule, energy, rescueSummary: result }), { type: "rescue" });
    if (record) setMessage({ text: t(lang(), "rescueApplied", { count: result.changedCount, minimum: result.minimumCount }) });
    return record;
  }, [head, snapshot, dayStart, dayEnd, date, data, habitTasks, completedIds, persist]);

  // Editing the approved path: moves change the draft only (with «تراجع»
  // for the last one); «اعتماد المسار» saves it as a new revision.
  const startEdit = useCallback(() => { if (head) setDraft({ schedule: snapshot.schedule, before: null }); }, [head, snapshot]);
  const cancelEdit = useCallback(() => { setDraft(null); setMessage(null); }, []);
  const moveInDraft = useCallback((plan, block) => {
    setDraft((current) => ({ schedule: plan.schedule, before: current?.schedule || null }));
    feedback("success");
    const { key, params } = moveMessage(plan, block);
    setMessage({ text: t(lang(), key, { ...params, time: minutesToTime(params.start % 1440) }), undo: () => {
      setDraft((current) => (current?.before ? { schedule: current.before, before: null } : current));
      setMessage({ text: t(lang(), "moveUndone") });
    } });
  }, []);
  const saveEdit = useCallback(async () => {
    if (!draft) return null;
    const edited = draft.schedule;
    const record = await persist((previous) => snapshotFrom(previous, { schedule: edited }), { type: "approve" });
    if (record) {
      setDraft(null);
      setMessage({ text: date === today ? t(lang(), "approvedDone") : t(lang(), "tomorrowApproved") });
    }
    return record;
  }, [draft, persist, date, today]);

  // «المتابعة بهذه النسخة»: one revision on top of every version.
  const resolve = useCallback(async (record) => {
    setSaving(true);
    try {
      const saved = await repo.save(resolveRevision({ date, heads: conflicts, record, operationId: newId(), recordedAt: new Date().toISOString() }));
      setHead(saved);
      setLocal(null);
      setDraft(null);
      syncDay(user, saved.snapshot, date, data).catch(() => {});
    } catch (error) {
      if (error?.heads?.length) setHeads(error.heads);
      else setMessage({ text: t(lang(), "appSaveFailed"), error: true });
    } finally {
      setSaving(false);
    }
  }, [repo, date, conflicts, user, data]);

  return {
    date, today, data, loadError, variants, variant, recommendation, chooseVariant: setChosenVariant, reload: load, head, proposal, schedule, completedIds, skippedIds, closedIds, past, skip, deleteFromDay, logPastPrayers, timings, rules, prayerFailed, habitTasks,
    dayStart: snapshot?.day_start || dayStart, dayEnd: snapshot?.day_end || dayEnd,
    overdue, carryTasks, suggestions, taskBusy, accepting, resolveOverdue, keepEssential, carryOver, acceptSuggestion,
    harvest, moveToTomorrow, prep, prepareTomorrow, streak, review, saveReview, completeRoutineStep,
    snapshot, conflicts, resolve, rescue, editing: Boolean(draft), startEdit, cancelEdit, moveInDraft, saveEdit,
    saving, message, clearMessage: () => setMessage(null), notify: (text) => setMessage({ text }), showMessage: (text) => setMessage({ text, error: true }), approve, toggle, fillGap, checkIn, closeCheckIn: () => setCheckIn(null), completeTask, finishFocus, submitHabit, openRecovery, recover, addTask, removeTask, addBlock, setBounds: changeBounds,
    ready: data !== null && head !== undefined,
  };
}
