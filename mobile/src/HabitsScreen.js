import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { HABIT_ANCHORS, HABIT_CATEGORIES, HABIT_DURATIONS, HABIT_ENERGIES, HABIT_MINIMUM_DURATIONS, HABIT_UNITS, WEEKDAYS, habitFormFields, habitFormStart, habitRow, habitUnitLabel, toggleWeekday } from "@/lib/habitForm";
import { availableLibraryItems, habitFromLibrary } from "@/lib/habitLibrary";
import { habitBelongsToDate } from "@/lib/dayPath";
import { buildHabitResultPayload, habitLogCountsAsDone, habitOutcome } from "@/lib/habitOutcome";
import { adviceChanges, buildExtras, comeback, difficultyAdvice, identityVotes, prepIdeas, prepsByPrayer, readSetup, snoozeChanges, votesLabel } from "@/lib/habitGrowth";
import { rememberPreps } from "./reminders";
import { amountWithUnit } from "@/lib/unitCount";
import { weekDatesEndingOn, weeklyStats } from "@/lib/habitStats";
import { localizeTitle, t } from "@/lib/i18n";
import { starterBlueprint } from "@/lib/blueprint";
import { breakDayLog, buildHabits, buildStreak, habitType, historyDates, isBreakHabit, timesLabel } from "@/lib/habitKinds";
import { BreakComposer, BreakHabitCard, KindSwitch, SlipSheet, UrgeSheet } from "./BreakHabits";
import { Activity, BookOpen, CalendarCheck2, Check, CircleCheckBig, Dumbbell, Ellipsis, Gauge, HeartHandshake, Minimize2, MoonStar, Pause, Pencil, Play, Plus, Repeat2, Share2, Sparkles, Zap } from "./icons";
import { createRecord, deleteRecord, habitWeek, onAccountChange, saveHabitLog, updateRecord } from "./backend";
import { HabitCheckInSheet } from "./day/CheckInSheets";
import { ShareSheet, StarterTemplates } from "./Blueprints";
import WeekRoutine from "./WeekRoutine";
import { feedback } from "./feedback";
import Sheet from "./Sheet";
import { colors, radius, shadow } from "./theme";
import { Button, Field, Row, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

// «العادات» (letter M): the website's habits tab (HabitsView.jsx) — one
// summary line, a list (a result circle, the name with one line, the week as
// seven dots, a «…» menu), the habit form, the result sheet, and the
// ready-made awrad. Letter N adds «أسبوعي» (the week, day by day), «ابدأ
// بقالب جاهز», and sharing the habits as a template link.
const CATEGORY_ICONS = { worship: MoonStar, health: Dumbbell, knowledge: BookOpen, family: HeartHandshake, personal: Activity };
const categoryIcon = (category) => CATEGORY_ICONS[category] || Activity;
const unitLabel = (unit) => habitUnitLabel(unit, lang());

export default function HabitsScreen({ user, today, todayDay, bottomInset, author = "", refreshKey = 0, onOpenBlueprint = null }) {
  const dates = useMemo(() => weekDatesEndingOn(today), [today]);
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [note, setNote] = useState(null);
  const [composer, setComposer] = useState(null);
  const [menu, setMenu] = useState(null);
  const [checkIn, setCheckIn] = useState(null);
  const [discover, setDiscover] = useState(false);
  // «عاداتي» (today's list) or «أسبوعي» (the week, day by day).
  const [view, setView] = useState("list");
  const [share, setShare] = useState(null);
  // A slip just logged: «زيد» asks when and offers what to do instead.
  const [slip, setSlip] = useState(null);
  // «تأتيني الرغبة الآن» (post-beta batch 4).
  const [urge, setUrge] = useState(null);
  // Sixty days of results (post-beta batch 3): streaks and days free.
  const history = useMemo(() => historyDates(today, 60), [today]);

  const load = useCallback(async () => {
    try {
      setData(await habitWeek(history));
      setLoadError(false);
    } catch (error) {
      setLoadError(error?.code === "OFFLINE" ? "offline" : true);
    }
  }, [history]);
  // Results saved in today's plan count at once, before their HabitLog is written.
  const planResults = todayDay.date === today ? todayDay.snapshot?.habit_results || null : null;
  const planKey = JSON.stringify(planResults || {});
  useEffect(() => { load(); }, [load, planKey, refreshKey]);
  useEffect(() => onAccountChange(load), [load]);

  const allHabits = data?.habits || [];
  // Build habits keep every place they had; habits to break have their own cards.
  const habits = useMemo(() => buildHabits(allHabits), [allHabits]);
  const breaking = allHabits.filter(isBreakHabit);
  const logs = useMemo(() => {
    const fromPlan = Object.values(planResults || {}).filter((payload) => payload.log_date === today);
    const replaced = new Set(fromPlan.map((payload) => payload.habit_id));
    return [...(data?.logs || []).filter((log) => !(log.log_date === today && replaced.has(log.habit_id))), ...fromPlan];
  }, [data, planKey, today]);
  const stats = useMemo(() => weeklyStats(habits, logs, today), [habits, logs, today]);
  // Post-beta batch 5: the streak, «لا تفوّت مرتين», the identity's votes, the setup.
  const rows = useMemo(() => habits.map((habit) => ({
    ...habitRow(habit, { logs, today, dates, language: lang() }),
    streak: buildStreak(habit, logs, today),
    comeback: comeback(habit, logs, today),
    identity: habit.habit_identity || "",
    votes: identityVotes(habit, logs),
    setup: readSetup(habit),
    minimum: { amount: amountWithUnit(Math.min(Number(habit.amount || 1), Number(habit.minimum_amount || 1)), habit.unit, lang()) },
  })), [habits, logs, today, dates]);
  // Zayd's one suggestion (the Goldilocks rule), first habit that has one.
  const advice = useMemo(() => {
    for (const habit of habits) {
      const found = difficultyAdvice(habit, logs, today);
      if (found) return { habit, ...found };
    }
    return null;
  }, [habits, logs, today]);
  // The setup steps go with the prayers' reminders on this phone.
  useEffect(() => { if (data) rememberPreps(prepsByPrayer(habits)); }, [data, habits]);
  const due = habits.filter((habit) => habitBelongsToDate(habit, today));
  const doneToday = rows.filter((row) => row.done && due.some((habit) => habit.id === row.id)).length;

  // A short «أحسنت» on the row that just reached its minimum or full target.
  const doneKey = rows.filter((row) => row.done).map((row) => row.id).sort().join("|");
  const previousDone = useRef(null);
  const [celebrating, setCelebrating] = useState(null);
  useEffect(() => {
    if (!data) return;
    const done = new Set(doneKey ? doneKey.split("|") : []);
    if (previousDone.current) {
      const fresh = [...done].find((id) => !previousDone.current.has(id));
      const row = fresh ? rows.find((item) => item.id === fresh) : null;
      const habit = fresh ? habits.find((item) => item.id === fresh) : null;
      if (row && habit) setCelebrating({ id: fresh, full: habitOutcome(row.log, habit) === "full" });
    }
    previousDone.current = done;
  }, [doneKey, data]);
  useEffect(() => {
    if (!celebrating) return undefined;
    const timer = setTimeout(() => setCelebrating(null), 2600);
    return () => clearTimeout(timer);
  }, [celebrating]);

  const changed = () => { load(); todayDay.reload(); };
  const addHabit = async (fields) => {
    await createRecord("Habit", user, fields);
    changed();
  };
  const updateHabit = async (id, changes) => {
    await updateRecord("Habit", id, changes);
    changed();
  };
  // In today's approved plan the result goes through the plan (the block is
  // ticked, as on the website); otherwise it is saved as the day's HabitLog.
  const submitResult = async (payload, habit) => {
    const inPlan = payload.log_date === today && todayDay.date === today && todayDay.head && !todayDay.conflicts.length
      && (todayDay.snapshot?.schedule || []).some((block) => block.sourceHabitId === habit.id);
    if (inPlan) {
      await todayDay.submitHabit(payload, habit);
    } else {
      await saveHabitLog(user, payload);
      feedback("success");
      todayDay.reload();
    }
    setNote({ text: t(lang(), "habitResultSaved") });
    load();
  };
  const openCheckIn = (habit, logDate = today) => {
    setNote(null);
    const existing = logs.filter((log) => log.habit_id === habit.id && log.log_date === logDate && Number(log.actual_amount) > 0).at(-1) || null;
    setCheckIn({ habit, logDate, existing });
  };
  // «انسخ هذا اليوم إلى…»: each habit gets the chosen days too.
  const saveChanges = async (changes) => {
    for (const { id, changes: fields } of changes) await updateRecord("Habit", id, fields);
    if (changes.length) changed();
  };
  const activeCount = habits.filter((habit) => habit.active !== false).length;
  // «سجّل الحد الأدنى» after a missed day: one tap.
  const logMinimum = (habit) => submitResult(buildHabitResultPayload({ habit, logDate: today, actualAmount: Math.min(Number(habit.amount || 1), Number(habit.minimum_amount || 1)), durationMinutes: habit.minimum_duration_minutes }), habit)
    .catch(() => setNote({ text: t(lang(), "habitSaveError"), error: true }));
  // Zayd's suggestion: shown changed at once, then saved.
  const answerAdvice = async (accept) => {
    const { habit } = advice;
    const changes = accept ? adviceChanges(habit, advice, today) : snoozeChanges(habit, today);
    setData((current) => ({ ...current, habits: (current?.habits || []).map((item) => (item.id === habit.id ? { ...item, ...changes } : item)) }));
    try {
      await updateHabit(habit.id, changes);
      if (accept) { feedback("success"); setNote({ text: t(lang(), "zaidAdjusted") }); }
    } catch {
      setNote({ text: t(lang(), "habitSaveError"), error: true });
      load();
    }
  };
  // A habit to break keeps one log a day (a slip, urges resisted, the cue):
  // each change shows at once, then is saved (post-beta batches 3 and 4).
  const changeBreakDay = async (habit, change) => {
    const existing = (data?.logs || []).find((log) => log.habit_id === habit.id && log.log_date === today) || null;
    const payload = breakDayLog(habit, today, existing, change);
    setData((current) => ({ ...current, logs: [...(current?.logs || []).filter((log) => !(log.habit_id === habit.id && log.log_date === today)), ...(payload ? [payload] : [])] }));
    try {
      if (payload) {
        const { id, ...fields } = payload;
        await saveHabitLog(user, fields);
      } else if (existing?.id) {
        await deleteRecord("HabitLog", existing.id);
      }
      load();
      return true;
    } catch {
      setNote({ text: t(lang(), "slipSaveError"), error: true });
      load();
      return false;
    }
  };
  // «تعثّرت اليوم»: counted at once; the sheet adds when, where, how it felt.
  const slipNow = async (habit, change = { slip: true }) => {
    setNote(null);
    feedback("lift");
    setSlip(habit);
    await changeBreakDay(habit, change);
  };
  const undoSlip = (habit) => changeBreakDay(habit, { unslip: true });
  const urgePassed = async (habit, idea) => {
    feedback("success");
    if (await changeBreakDay(habit, { won: idea })) setNote({ text: t(lang(), "urgeResistedNote") });
  };
  const togglePause = async (habit) => {
    try {
      await updateHabit(habit.id, { active: habit.active === false });
    } catch {
      setNote({ text: t(lang(), "habitSaveError"), error: true });
    }
  };

  if (!data) {
    return (
      <View style={[styles.flex, styles.center]}>
        {loadError
          ? <View style={{ gap: 12, alignItems: "center", padding: 24 }}><Txt align="center" color={colors.muted}>{t(lang(), loadError === "offline" ? "syncFirstOffline" : "habitsLoadError")}</Txt><Button kind="secondary" label={t(lang(), "retry")} onPress={load} /></View>
          : <ActivityIndicator color={colors.indigo} />}
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 24 }]} keyboardShouldPersistTaps="handled">
        <Row style={{ gap: 12 }}>
          <View style={[styles.flex, { gap: 2 }]}>
            <Txt size="meta" weight={700} color={colors.goldText}>{t(lang(), "weeklyContinuity")}</Txt>
            <Txt size="title" weight={700} accessibilityRole="header">{t(lang(), "habitsTitle")}</Txt>
          </View>
          {activeCount > 0 && (
            <Pressable onPress={() => setShare({ day: null })} accessibilityRole="button" accessibilityLabel={t(lang(), "blueprintShareHabits")} style={({ pressed }) => [styles.menuButton, styles.shareButton, pressed && styles.pressed]}>
              <Share2 size={20} color={colors.indigo} />
            </Pressable>
          )}
          <Button testID="new-habit" label={t(lang(), "newHabit")} onPress={() => { setNote(null); setComposer({ habit: null }); }} icon={<Plus size={18} color={colors.dawnInk} />} />
        </Row>
        {habits.length > 0 && (
          <Row style={styles.views} accessibilityRole="tablist" accessibilityLabel={t(lang(), "habitsTitle")}>
            {["list", "week"].map((value) => (
              <Pressable key={value} onPress={() => setView(value)} accessibilityRole="tab" accessibilityState={{ selected: view === value }} style={[styles.viewTab, view === value && styles.viewTabOn]}>
                <Txt weight={view === value ? 700 : 600} align="center" color={view === value ? colors.indigo : colors.muted}>{t(lang(), value === "list" ? "habitsViewList" : "habitsViewWeek")}</Txt>
              </Pressable>
            ))}
          </Row>
        )}
        {habits.length > 0 && view === "list" && <Txt size="meta" color={colors.muted}>{t(lang(), "habitsSummaryLine", { done: doneToday, total: due.length, rate: stats.rate })}</Txt>}
        {note && <Txt size="meta" color={note.error ? colors.coral : colors.green} accessibilityLiveRegion="polite">{note.text}</Txt>}

        {advice && view === "list" && <ZaidAdvice advice={advice} onAnswer={answerAdvice} />}
        {onOpenBlueprint && activeCount < 3 && view === "list" && <StarterTemplates onOpen={(template) => onOpenBlueprint(starterBlueprint(template))} />}
        {habits.length > 0 && view === "week" ? (
          <WeekRoutine
            habits={habits}
            today={today}
            onAddForDay={(day) => { setNote(null); setComposer({ habit: null, presetDays: [day] }); }}
            onSaveChanges={saveChanges}
            onShare={(day) => setShare({ day })}
          />
        ) : allHabits.length === 0 ? (
          <View style={[styles.card, styles.empty]}>
            <Repeat2 size={28} color={colors.gold} />
            <Txt weight={700} align="center">{t(lang(), "noHabitsTitle")}</Txt>
            <Txt size="meta" align="center" color={colors.muted}>{t(lang(), "noHabitsDescription")}</Txt>
            <HabitLibrary habits={habits} onAdd={addHabit} />
            <Button kind="secondary" label={t(lang(), "buildOwnHabit")} onPress={() => setComposer({ habit: null })} icon={<Pencil size={16} color={colors.indigo} />} style={{ alignSelf: "stretch" }} />
          </View>
        ) : habits.length === 0 ? null : (
          <View style={[styles.card, { paddingVertical: 4 }]} accessibilityLabel={t(lang(), "habitsAndAwrad")}>
            {rows.map((row, index) => {
              const habit = habits.find((item) => item.id === row.id);
              return (
                <HabitListRow
                  key={row.id}
                  row={row}
                  first={index === 0}
                  celebrating={celebrating?.id === row.id ? celebrating : null}
                  onCheck={() => openCheckIn(habit)}
                  onMinimum={() => logMinimum(habit)}
                  onMenu={() => setMenu(habit)}
                />
              );
            })}
          </View>
        )}

        {view === "list" && breaking.map((habit) => (
          <BreakHabitCard key={habit.id} habit={habit} logs={logs} today={today} onUrge={(item) => { setNote(null); setUrge(item); }} onSlip={(item) => slipNow(item)} onUndo={undoSlip} onMenu={() => setMenu(habit)} />
        ))}

        {habits.length > 0 && view === "list" && (
          <View style={{ gap: 12 }}>
            <Button kind="secondary" label={t(lang(), "habitsDiscover")} onPress={() => setDiscover((value) => !value)} icon={<Sparkles size={16} color={colors.indigo} />} />
            {discover && <View style={styles.card}><HabitLibrary habits={habits} onAdd={addHabit} /></View>}
          </View>
        )}
      </ScrollView>

      {urge && <UrgeSheet habit={urge} logs={logs} onPassed={(idea) => urgePassed(urge, idea)} onSlipped={(idea) => slipNow(urge, { lost: idea })} onClose={() => setUrge(null)} />}
      {slip && <SlipSheet habit={slip} logs={logs} onSave={(details) => changeBreakDay(slip, details).then((saved) => { if (saved) setNote({ text: t(lang(), "slipSaved") }); })} onClose={() => setSlip(null)} />}
      {composer && (
        <HabitComposer
          habit={composer.habit}
          presetDays={composer.presetDays || null}
          onSave={(fields) => (composer.habit ? updateHabit(composer.habit.id, fields) : addHabit(fields))}
          onClose={() => setComposer(null)}
        />
      )}
      {menu && (
        <HabitMenu
          habit={menu}
          lateDate={isBreakHabit(menu) ? null : rows.find((row) => row.id === menu.id)?.lateDate || null}
          onLate={(date) => { setMenu(null); openCheckIn(menu, date); }}
          onEdit={() => { setMenu(null); setComposer({ habit: menu }); }}
          onPause={() => { setMenu(null); togglePause(menu); }}
          onClose={() => setMenu(null)}
        />
      )}
      {share && <ShareSheet habits={habits} author={author} initialDay={share.day} onClose={() => setShare(null)} />}
      {checkIn && (
        <HabitCheckInSheet
          key={`${checkIn.habit.id}:${checkIn.logDate}`}
          habit={checkIn.habit}
          existing={checkIn.existing}
          logDate={checkIn.logDate}
          kicker={checkIn.logDate < today ? t(lang(), "habitLogFor", { date: t(lang(), "habitYesterday") }) : null}
          onSubmit={submitResult}
          onClose={() => setCheckIn(null)}
        />
      )}
    </View>
  );
}

// One habit: the 28 result circle in a 48 target, the name and one line,
// the week's dots (oldest at the start), and the borderless «…».
// Zayd's suggestion card: a little more, or a little less (one tap).
function ZaidAdvice({ advice, onAnswer }) {
  const { habit } = advice;
  const text = t(lang(), advice.kind === "raise" ? "zaidRaise" : "zaidEase", {
    title: localizeTitle(habit.title, lang()), amount: amountWithUnit(advice.amount, habit.unit, lang()), count: advice.missed ? timesLabel(advice.missed, lang()) : "",
  });
  return (
    <View style={[styles.card, { gap: 10 }]}>
      <Row style={{ gap: 6 }}>
        <Sparkles size={16} color={colors.indigo} />
        <Txt size="meta" weight={700} color={colors.indigo}>{t(lang(), "zaidKicker")}</Txt>
      </Row>
      <Txt>{text}</Txt>
      <Row style={{ gap: 8 }}>
        <Button label={t(lang(), "zaidAdjust")} onPress={() => onAnswer(true)} style={styles.flex} />
        <Button kind="text" label={t(lang(), "zaidLater")} onPress={() => onAnswer(false)} />
      </Row>
    </View>
  );
}

function HabitListRow({ row, first, celebrating, onCheck, onMinimum, onMenu }) {
  return (
    <View style={[styles.row, !first && styles.rowLine, row.paused && { opacity: 0.6 }]}>
      {celebrating && (
        <Row style={{ gap: 6 }} accessibilityLiveRegion="polite">
          <CircleCheckBig size={15} color={colors.green} />
          <Txt size="meta" weight={600} color={colors.green}>{t(lang(), celebrating.full ? "habitCelebrateFull" : "habitCelebrateMinimum")}</Txt>
        </Row>
      )}
      <Row style={{ gap: 8 }}>
        <Pressable
          onPress={onCheck}
          disabled={!row.canCheck}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: row.done, disabled: !row.canCheck }}
          accessibilityLabel={t(lang(), row.log ? "habitUpdateAria" : "habitCheckAria", { title: row.title })}
          style={styles.checkTarget}
        >
          <View style={[styles.check, row.done && styles.checkDone, row.partial && styles.checkPartial, !row.canCheck && styles.checkIdle]}>
            {row.done ? <Check size={16} color={colors.surface} /> : row.partial ? <Gauge size={14} color={colors.gold} /> : null}
          </View>
        </Pressable>
        <View style={[styles.flex, { gap: 2 }]}>
          <Txt weight={600} numberOfLines={2} style={row.done && { color: colors.muted }}>{row.title}</Txt>
          <Txt size="meta" color={colors.muted} numberOfLines={2}>{row.meta}</Txt>
          {row.streak >= 2 && !row.paused && <Txt size="meta" weight={600} color={colors.green}>{t(lang(), "habitStreak", { count: row.streak })}</Txt>}
          {!!row.identity && <Txt size="meta" color={colors.muted} numberOfLines={2}>{t(lang(), "habitIdentityLine", { identity: row.identity, votes: votesLabel(row.votes, lang()) })}</Txt>}
          {(!!row.setup.prep || !!row.setup.pair) && !row.paused && (
            <Txt size="meta" color={colors.muted} numberOfLines={2}>
              {[row.setup.prep ? t(lang(), "habitPrepLine", { prep: row.setup.prep }) : null, row.setup.pair ? t(lang(), "habitPairLine", { pair: row.setup.pair }) : null].filter(Boolean).join(" · ")}
            </Txt>
          )}
        </View>
        <View style={styles.dots} accessibilityRole="image" accessibilityLabel={t(lang(), "habitWeekDotsAria", { done: row.week.completed, expected: row.week.expected })}>
          {row.dots.map((dot) => <View key={dot.date} style={[styles.dot, styles[`dot_${dot.state}`]]} />)}
        </View>
        <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel={t(lang(), "habitActions", { title: row.title })} style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}>
          <Ellipsis size={20} color={colors.muted} />
        </Pressable>
      </Row>
      {!!row.comeback && row.canCheck && (
        <View style={styles.comeback}>
          <Txt size="meta" color={colors.ink}>{t(lang(), `comeback_${row.comeback}`)}</Txt>
          <Pressable onPress={onMinimum} accessibilityRole="button" style={({ pressed }) => [styles.minimumNow, pressed && styles.pressed]}>
            <Minimize2 size={15} color={colors.indigo} />
            <Txt size="meta" weight={700} color={colors.indigo}>{t(lang(), "habitMinimumNow", row.minimum)}</Txt>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function HabitMenu({ habit, lateDate, onLate, onEdit, onPause, onClose }) {
  const paused = habit.active === false;
  const items = [
    ...(lateDate ? [["late", CalendarCheck2, t(lang(), "habitLogYesterday"), () => onLate(lateDate)]] : []),
    ["edit", Pencil, t(lang(), "editHabit"), onEdit],
    ["pause", paused ? Play : Pause, t(lang(), paused ? "activateHabit" : "pauseHabit"), onPause],
  ];
  return (
    <Sheet title={localizeTitle(habit.title, lang())} onClose={onClose}>
      <View>
        {items.map(([key, Icon, label, onPress]) => (
          <Pressable key={key} onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
            <Icon size={18} color={colors.indigo} />
            <Txt style={styles.flex}>{label}</Txt>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

// Ready-made awrad and habits, one tap each; those already added disappear.
function HabitLibrary({ habits, onAdd }) {
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState(null);
  const items = availableLibraryItems(habits);
  if (!items.length && !notice) return null;
  const add = async (item) => {
    setBusy(item.key);
    setNotice(null);
    try {
      await onAdd(habitFromLibrary(item));
      feedback("success");
      setNotice({ text: t(lang(), "habitLibraryAdded", { title: localizeTitle(item.title, lang()), anchor: t(lang(), `habitAnchor_${item.preferred_anchor}`) }) });
    } catch {
      setNotice({ text: t(lang(), "habitLibraryError"), error: true });
    } finally {
      setBusy("");
    }
  };
  return (
    <View style={{ gap: 10, alignSelf: "stretch" }}>
      <Row style={{ gap: 10, alignItems: "flex-start" }}>
        <View style={styles.libraryIcon}><Sparkles size={18} color={colors.gold} /></View>
        <View style={[styles.flex, { gap: 2 }]}>
          <Txt weight={700}>{t(lang(), "habitLibraryTitle")}</Txt>
          <Txt size="meta" color={colors.muted}>{t(lang(), "habitLibraryDescription")}</Txt>
        </View>
      </Row>
      {["wird", "habit"].map((group) => {
        const groupItems = items.filter((item) => item.group === group);
        if (!groupItems.length) return null;
        return (
          <View key={group} style={{ gap: 8 }} accessibilityLabel={t(lang(), `habitLibraryGroup_${group}`)}>
            <Txt size="meta" weight={700} color={colors.goldText}>{t(lang(), `habitLibraryGroup_${group}`)}</Txt>
            {groupItems.map((item) => {
              const Icon = categoryIcon(item.category);
              return (
                <Pressable key={item.key} onPress={() => add(item)} disabled={Boolean(busy)} accessibilityRole="button" style={({ pressed }) => [styles.libraryItem, pressed && styles.pressed]}>
                  {busy === item.key ? <ActivityIndicator size="small" color={colors.indigo} /> : <Icon size={16} color={colors.indigo} />}
                  <View style={[styles.flex, { gap: 0 }]}>
                    <Txt weight={600}>{localizeTitle(item.title, lang())}</Txt>
                    <Txt size="meta" color={colors.muted}>{`${amountWithUnit(item.amount, item.unit, lang())} · ${t(lang(), `habitAnchor_${item.preferred_anchor}`)}`}</Txt>
                  </View>
                  <Plus size={16} color={colors.gold} />
                </Pressable>
              );
            })}
          </View>
        );
      })}
      {notice && (
        <Row style={{ gap: 6 }}>
          {!notice.error && <Check size={14} color={colors.green} />}
          <Txt size="meta" color={notice.error ? colors.coral : colors.green} style={styles.flex} accessibilityLiveRegion="polite">{notice.text}</Txt>
        </Row>
      )}
    </View>
  );
}

function Chip({ label, on, onPress, icon = null, style }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed, style]}>
      {icon}
      <Txt size="meta" weight={on ? 700 : 600} color={on ? colors.indigo : colors.ink}>{label}</Txt>
    </Pressable>
  );
}

function Label({ children }) {
  return <Txt size="meta" weight={600}>{children}</Txt>;
}

// The website's HabitComposer: new or editing. A habit in minutes does not
// ask the time again; the minimum keeps the habit alive on a hard day.
function HabitComposer({ habit, presetDays = null, onSave, onClose }) {
  const editing = Boolean(habit);
  // Post-beta batch 3: build or break; an existing habit keeps its kind.
  const [kind, setKind] = useState(() => habitType(habit));
  const kindSwitch = editing ? null : <KindSwitch kind={kind} onChange={setKind} />;
  const [form, setForm] = useState(() => habitFormStart(habit, presetDays));
  // Post-beta batch 5: identity, the cue's setup, what it is paired with.
  const [closer, setCloser] = useState(() => ({ identity: habit?.habit_identity || "", ...readSetup(habit) }));
  const setClose = (changes) => setCloser((current) => ({ ...current, ...changes }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (changes) => setForm((current) => ({ ...current, ...changes }));
  const timeIsTarget = form.unit === "minutes";
  const durations = [...new Set([...HABIT_DURATIONS, Number(form.duration)])].sort((a, b) => a - b);
  const minimumDurations = [...new Set([...HABIT_MINIMUM_DURATIONS, Number(form.minimumDuration)])].sort((a, b) => a - b);
  const submit = async () => {
    const result = habitFormFields(form, { editing });
    if (result.error) { setError(t(lang(), result.error)); return; }
    setSaving(true);
    setError("");
    try {
      await onSave({ ...result.fields, ...buildExtras(closer, habit) });
      feedback("success");
      onClose();
    } catch {
      setError(t(lang(), "habitSaveError"));
      setSaving(false);
    }
  };
  if (kind === "break") return <BreakComposer habit={habit} top={kindSwitch} onSave={onSave} onClose={onClose} />;
  return (
    <Sheet
      kicker={t(lang(), "measurableHabit")}
      title={t(lang(), editing ? "habitEditTitle" : "buildHabitTitle")}
      onClose={onClose}
      footer={<Button testID="save-habit" label={t(lang(), editing ? "saveHabitChanges" : "addHabit")} onPress={submit} busy={saving} icon={editing ? <Check size={18} color={colors.dawnInk} /> : <Plus size={18} color={colors.dawnInk} />} />}
    >
      {kindSwitch}
      <View style={{ gap: 6 }}>
        <Label>{t(lang(), "habitName")}</Label>
        <Field value={form.title} onChangeText={(title) => set({ title })} placeholder={t(lang(), "habitNamePlaceholder")} maxLength={120} autoFocus={!editing} />
      </View>
      <View style={{ gap: 6 }}>
        <Label>{t(lang(), "habitCategory")}</Label>
        <View style={styles.chips}>
          {HABIT_CATEGORIES.map((value) => {
            const Icon = categoryIcon(value);
            return <Chip key={value} label={t(lang(), `habitCategory_${value}`)} on={form.category === value} onPress={() => set({ category: value })} icon={<Icon size={15} color={form.category === value ? colors.indigo : colors.muted} />} />;
          })}
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Label>{t(lang(), "habitTarget")}</Label>
        <Field value={form.amount} onChangeText={(text) => set({ amount: text.replace(/[^0-9.]/g, "").slice(0, 6) })} keyboardType="decimal-pad" style={styles.number} />
      </View>
      <View style={{ gap: 6 }}>
        <Label>{t(lang(), "habitUnit")}</Label>
        <View style={styles.chips}>
          {HABIT_UNITS.map((value) => <Chip key={value} label={unitLabel(value)} on={form.unit === value} onPress={() => set({ unit: value })} />)}
        </View>
      </View>
      {!timeIsTarget && (
        <View style={{ gap: 6 }}>
          <Label>{t(lang(), "habitTimeNeeded")}</Label>
          <View style={styles.chips}>
            {durations.map((value) => <Chip key={value} label={t(lang(), "minutes", { value })} on={Number(form.duration) === value} onPress={() => set({ duration: value })} />)}
          </View>
        </View>
      )}
      <View style={{ gap: 6 }}>
        <Label>{t(lang(), "habitEnergy")}</Label>
        <Row style={{ gap: 8 }}>
          {HABIT_ENERGIES.map((value, index) => (
            <Chip
              key={value}
              style={styles.flex}
              label={t(lang(), value)}
              on={form.energy === value}
              onPress={() => set({ energy: value })}
              icon={<Row style={{ gap: 0 }}>{[0, 1, 2].map((item) => <Zap key={item} size={12} color={item <= index ? colors.gold : colors.hairline} />)}</Row>}
            />
          ))}
        </Row>
      </View>
      <View style={{ gap: 6 }}>
        <Label>{t(lang(), "habitAnchor")}</Label>
        <View style={styles.chips}>
          {HABIT_ANCHORS.map((value) => <Chip key={value} label={t(lang(), `habitAnchor_${value}`)} on={form.anchor === value} onPress={() => set({ anchor: value })} />)}
        </View>
        {form.anchor !== "flexible" && !!form.title.trim() && (
          <Txt size="meta" color={colors.goldText}>{`${t(lang(), "habitCueTitle")}: ${t(lang(), "habitCueLine", { anchor: t(lang(), `habitAnchor_${form.anchor}`), title: form.title.trim() })}`}</Txt>
        )}
      </View>
      <View style={styles.closer}>
        <Txt weight={700}>{t(lang(), "habitCloserTitle")}</Txt>
        <View style={{ gap: 6 }}>
          <Label>{t(lang(), "habitIdentityLabel")}</Label>
          <Field value={closer.identity} onChangeText={(identity) => setClose({ identity })} placeholder={t(lang(), "habitIdentityPlaceholder")} maxLength={150} />
          <Txt size="meta" color={colors.muted}>{t(lang(), "habitIdentityHint")}</Txt>
        </View>
        <View style={{ gap: 6 }}>
          <Label>{t(lang(), "habitPrepLabel")}</Label>
          <Field value={closer.prep} onChangeText={(prep) => setClose({ prep })} placeholder={t(lang(), "habitPrepPlaceholder")} maxLength={100} />
          <View style={styles.chips}>
            {prepIdeas(form.category).map((key) => <Chip key={key} label={t(lang(), key)} on={closer.prep === t(lang(), key)} onPress={() => setClose({ prep: t(lang(), key) })} />)}
          </View>
          {form.anchor !== "flexible" && form.anchor !== "morning" && <Txt size="meta" color={colors.muted}>{t(lang(), "habitPrepHint")}</Txt>}
        </View>
        <View style={{ gap: 6 }}>
          <Label>{t(lang(), "habitPairLabel")}</Label>
          <Field value={closer.pair} onChangeText={(pair) => setClose({ pair })} placeholder={t(lang(), "habitPairPlaceholder")} maxLength={100} />
        </View>
      </View>
      <View style={{ gap: 6 }}>
        <Label>{t(lang(), "repeatOn")}</Label>
        <Row style={{ gap: 4, justifyContent: "space-between" }}>
          {WEEKDAYS.map((day) => {
            const on = form.days.includes(day);
            return (
              <Pressable key={day} onPress={() => set({ days: toggleWeekday(form.days, day) })} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={t(lang(), `weekdayLong_${day}`)} style={[styles.day, on && styles.dayOn]}>
                <Txt weight={700} align="center" color={on ? colors.surface : colors.ink}>{t(lang(), `weekday_${day}`)}</Txt>
              </Pressable>
            );
          })}
        </Row>
      </View>
      <View style={styles.minimum}>
        <Row style={{ gap: 10, alignItems: "flex-start" }}>
          <Minimize2 size={17} color={colors.gold} />
          <View style={[styles.flex, { gap: 2 }]}>
            <Txt weight={700}>{t(lang(), "habitMinimumTitle")}</Txt>
            <Txt size="meta" color={colors.muted}>{t(lang(), "habitMinimumDescription")}</Txt>
          </View>
        </Row>
        <View style={{ gap: 6 }}>
          <Label>{t(lang(), "habitMinimumAmount")}</Label>
          <Field value={form.minimumAmount} onChangeText={(text) => set({ minimumAmount: text.replace(/[^0-9.]/g, "").slice(0, 6) })} keyboardType="decimal-pad" style={styles.number} />
        </View>
        {!timeIsTarget && (
          <View style={{ gap: 6 }}>
            <Label>{t(lang(), "habitMinimumTime")}</Label>
            <View style={styles.chips}>
              {minimumDurations.map((value) => <Chip key={value} label={t(lang(), "minutes", { value })} on={Number(form.minimumDuration) === value} onPress={() => set({ minimumDuration: value })} />)}
            </View>
          </View>
        )}
      </View>
      <Row style={styles.preview}>
        <Sparkles size={17} color={colors.gold} />
        <View style={[styles.flex, { gap: 0 }]}>
          <Txt size="meta" color={colors.muted}>{t(lang(), "habitWillAppearAs")}</Txt>
          <Txt weight={600}>{`${form.title.trim() || t(lang(), "habitPreviewFallback")} · ${form.amount || 0} ${unitLabel(form.unit)}`}</Txt>
        </View>
      </Row>
      {!!error && <Txt color={colors.coral} accessibilityLiveRegion="polite">{error}</Txt>}
    </Sheet>
  );
}

const styles = styleSheet(() => ({
  comeback: { gap: 8, marginTop: 8, padding: 10, borderRadius: radius.control, backgroundColor: colors.indigoSoft },
  minimumNow: { minHeight: 48, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: radius.control, backgroundColor: colors.surface, paddingHorizontal: 12 },
  closer: { gap: 12, padding: 12, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline },
  flex: { flex: 1 },
  center: { alignItems: "center", justifyContent: "center" },
  content: { paddingHorizontal: 16, paddingTop: 16, gap: 14 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: 12, paddingVertical: 16, ...shadow },
  empty: { alignItems: "center", gap: 10, paddingHorizontal: 16 },
  row: { minHeight: 72, paddingVertical: 12, gap: 6, justifyContent: "center" },
  rowLine: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  checkTarget: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  check: { width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: colors.gold, alignItems: "center", justifyContent: "center" },
  checkDone: { backgroundColor: colors.gold },
  checkPartial: { borderStyle: "dashed", backgroundColor: colors.goldSoft },
  checkIdle: { borderColor: colors.hairline },
  dots: { flexDirection: "row-reverse", gap: 4, alignItems: "center" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  dot_done: { backgroundColor: colors.gold },
  dot_partial: { backgroundColor: colors.partial },
  dot_today: { borderWidth: 1.5, borderColor: colors.gold },
  dot_missed: { borderWidth: 1.5, borderColor: "rgba(165,84,96,0.45)" },
  dot_rest: { width: 4, height: 4, borderRadius: 2, marginHorizontal: 2, backgroundColor: colors.hairline },
  menuButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.control },
  pressed: { opacity: 0.7 },
  shareButton: { borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  views: { gap: 4, padding: 4, borderRadius: radius.control + 4, backgroundColor: colors.indigoSoft },
  viewTab: { flex: 1, minHeight: 48, borderRadius: radius.control, alignItems: "center", justifyContent: "center" },
  viewTabOn: { backgroundColor: colors.surface },
  option: { minHeight: 56, flexDirection: "row-reverse", alignItems: "center", gap: 12, paddingHorizontal: 12, borderRadius: radius.control },
  libraryIcon: { width: 34, height: 34, borderRadius: 10, backgroundColor: colors.goldSoft, alignItems: "center", justifyContent: "center" },
  libraryItem: { minHeight: 56, flexDirection: "row-reverse", alignItems: "center", gap: 10, paddingHorizontal: 12, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  chips: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  chip: { minHeight: 48, paddingHorizontal: 14, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 6 },
  chipOn: { borderColor: colors.indigo, backgroundColor: colors.indigoSoft },
  number: { maxWidth: 160 },
  day: { width: 44, height: 48, borderRadius: radius.control, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  dayOn: { backgroundColor: colors.indigo, borderColor: colors.indigo },
  minimum: { gap: 10, padding: 12, borderRadius: radius.control, backgroundColor: colors.goldSoft },
  preview: { gap: 10, padding: 12, borderRadius: radius.control, backgroundColor: colors.indigoSoft },
}));
