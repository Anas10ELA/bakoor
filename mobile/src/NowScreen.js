import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native";
import { t } from "@/lib/i18n";
import { activeDay, minutesToTime } from "@/lib/dayPath";
import { freeDurationText } from "@/lib/dayGaps";
import { freeUntilNextPrayer, getNowState, harvestTime } from "@/lib/nowView";
import { blockCountdown, formatCountdown } from "@/lib/countdown";
import { routineOffer } from "@/lib/routine";
import { BedDouble, CalendarDays, Check, CheckCircle2, ClipboardCheck, Compass, Moon, Play, Plus, RotateCcw, Sun, Sunset } from "./icons";
import { ArrowForward } from "./directionIcons";
import { taskLook } from "./day/Timeline";
import { Toast } from "./DayScreen";
import CheckInSheets from "./day/CheckInSheets";
import { ConflictCard, ReviewSheet } from "./day/DaySheets";
import { NowWaiting, OverdueReview } from "./day/TaskCarry";
import { FocusRecovery } from "./FocusScreen";
import Reservoir from "./Reservoir";
import RoutinePlayer, { RoutineStart } from "./RoutinePlayer";
import TomorrowSheet from "./day/TomorrowSheet";
import { Sunrise } from "./icons";
import QiblaScreen from "./QiblaScreen";
import { colors, radius } from "./theme";
import { Button, Num, Row, Txt } from "./ui";
import { lang, styleSheet } from "./lang";

// The clock, every second while a block counts down, else every 30 seconds.
function useClock(fast) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), fast ? 1000 : 30000);
    return () => clearInterval(timer);
  }, [fast]);
  return now;
}

// «الآن» (the website's NowView): where the day stands between two prayers,
// the block of this moment with its time running out, and what comes next.
// Before the day is approved it invites «إعداد يومي».
export default function NowScreen({ day, focus = null, bottomInset, onPlan, onOpenDay, onPlanTomorrow = null, onSleep = null }) {
  const approved = Boolean(day.head);
  const [fast, setFast] = useState(false);
  // Tasks left from earlier days: one line, opened into «مرحبًا بعودتك».
  const [waitingOpen, setWaitingOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [routine, setRoutine] = useState(null);
  const [qibla, setQibla] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const now = useClock(fast);
  const active = activeDay(now, day.dayStart, day.dayEnd);
  const isCurrentPlan = approved && day.date === active.date;
  const minute = active.minute;
  const state = getNowState({ schedule: day.schedule, completedIds: day.closedIds, approved: isCurrentPlan, minute, dayStart: day.dayStart, dayEnd: day.dayEnd, timings: day.timings });
  useEffect(() => { setFast(Boolean(state.current)); }, [Boolean(state.current)]);

  if (!day.ready || (!day.timings && !day.prayerFailed)) {
    return (
      <View style={styles.center}>
        {day.loadError ? (
          <>
            <Txt align="center" color={colors.muted}>{t(lang(), day.loadError === "offline" ? "syncFirstOffline" : "appDayLoadFailed")}</Txt>
            <Button kind="secondary" label={t(lang(), "reload")} onPress={day.reload} icon={<RotateCcw size={18} color={colors.indigo} />} />
          </>
        ) : <ActivityIndicator color={colors.indigo} />}
      </View>
    );
  }

  const windingDown = ["closing", "rest"].includes(state.mode);
  const free = isCurrentPlan ? freeUntilNextPrayer(day.schedule, minute, state.window) : null;
  return (
    <View style={styles.flex}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: bottomInset + 24 }]}>
        {day.conflicts.length > 0 && <ConflictCard day={day} />}
        {focus && <FocusRecovery focus={focus} />}
        <PrayerWindowHeader window={day.timings ? state.window : null} now={now} approved={isCurrentPlan} free={free} onQibla={() => setQibla(true)} />
        {isCurrentPlan && <PrayerDots schedule={day.schedule} completedIds={day.completedIds} />}
        {isCurrentPlan && day.streak >= 2 && <Txt size="meta" weight={600} align="center" color={colors.goldText} style={styles.streak}>{t(lang(), "streakLine", { count: day.streak })}</Txt>}
        {isCurrentPlan && !day.conflicts.length && <RoutineStart offer={routineOffer(day.schedule, day.closedIds, minute)} onStart={setRoutine} />}
        {state.current ? (
          <CurrentAction key={state.current.id} block={state.current} now={now} planDate={day.date} complete={day.completedIds.has(state.current.id)} onToggle={() => day.toggle(state.current, minute)} onRecover={() => day.openRecovery(state.current)} onFocus={focus?.canStart ? () => focus.start(state.current) : null} />
        ) : (
          <View style={styles.empty}>
            {windingDown ? <Moon size={30} color={colors.blue} /> : state.mode === "unplanned" ? <CalendarDays size={30} color={colors.blue} /> : <Sun size={30} color={colors.blue} />}
            <Txt weight={700} align="center" style={styles.emptyTitle}>{t(lang(), state.mode === "unplanned" ? "nowUnplanned" : windingDown ? "nowRestTitle" : "nowSpaceTitle")}</Txt>
            <Txt align="center" color={colors.muted} style={styles.emptyBody}>{t(lang(), state.mode === "unplanned" ? "nowUnplannedBody" : windingDown ? "nowRestBody" : "nowSpaceBody")}</Txt>
            {windingDown && day.timings?.Fajr && (
              <Txt size="meta" align="center" color={colors.muted}>{t(lang(), "nowNightTimes", { fajr: "" })}<Num size="meta" weight={700}>{day.timings.Fajr}</Num></Txt>
            )}
            {windingDown && /^\d{2}:\d{2}$/.test(day.data?.preference?.sleep_start_time || "") && (
              <Txt size="meta" align="center" color={colors.muted}>{t(lang(), "nowNightBedtime", { time: "" })}<Num size="meta" weight={700}>{day.data.preference.sleep_start_time}</Num></Txt>
            )}
            {windingDown && onSleep && <NowPrimary label={t(lang(), "nowSleep")} icon={<BedDouble size={19} color={colors.dawnInk} />} onPress={onSleep} style={styles.planButton} />}
            {state.mode === "unplanned" && <NowPrimary label={t(lang(), "nowPlan")} icon={<Plus size={19} color={colors.dawnInk} />} onPress={onPlan} style={styles.planButton} />}
          </View>
        )}
        {state.next && <NextRow block={state.next} />}
        {isCurrentPlan && harvestTime(state) && <HarvestCard harvest={day.harvest} prep={day.prep} onPrepare={() => setPreparing(true)} />}
        {day.overdue.count > 0 && (waitingOpen ? <OverdueReview day={day} onDismiss={() => setWaitingOpen(false)} /> : <NowWaiting count={day.overdue.count} onOpen={() => setWaitingOpen(true)} />)}
        {isCurrentPlan && (
          <View style={styles.footer}>
            <Pressable onPress={onOpenDay} accessibilityRole="button" style={styles.openDay}>
              <CalendarDays size={18} color={colors.green} />
              <Txt weight={600} color={colors.green}>{t(lang(), "nowViewDay")}</Txt>
              <ArrowForward size={16} color={colors.green} />
            </Pressable>
            {windingDown && (
              <Pressable onPress={() => setReviewOpen(true)} accessibilityRole="button" style={styles.openDay}>
                {day.review ? <CheckCircle2 size={18} color={colors.green} /> : <ClipboardCheck size={18} color={colors.green} />}
                <Txt weight={600} color={colors.green}>{t(lang(), day.review ? "reviewCompleted" : "reviewMyDay")}</Txt>
              </Pressable>
            )}
            {state.pendingCount > 0 && <Txt size="meta" color={colors.muted}>{t(lang(), "nowPending", { count: state.pendingCount })}</Txt>}
          </View>
        )}
      </ScrollView>
      <CheckInSheets day={day} />
      {routine && <RoutinePlayer day={day} offer={routine} onClose={() => setRoutine(null)} />}
      {preparing && day.prep && <TomorrowSheet prep={day.prep} onPrepare={day.prepareTomorrow} onClose={() => setPreparing(false)} />}
      {qibla && <QiblaScreen preference={day.data?.preference || null} onClose={() => setQibla(false)} />}
      {reviewOpen && <ReviewSheet day={day} onClose={() => setReviewOpen(false)} onPlanTomorrow={onPlanTomorrow} />}
      {day.message && <Toast message={day.message} onClose={day.clearMessage} bottom={bottomInset + 16} />}
    </View>
  );
}

// «احصد يومك» after Isha or at the day's end: what was done, what is
// still open, and one secondary button «جهّز الغد» (post-beta batch 2:
// it moves those to tomorrow and adds what repeats, in one sheet).
function HarvestCard({ harvest, prep, onPrepare }) {
  if (!harvest?.total) return null;
  const open = harvest.open;
  const ready = (prep?.carry.length || 0) + (prep?.repeat.filter((item) => item.picked).length || 0);
  const offer = Boolean(prep && (prep.carry.length || prep.repeat.length));
  return (
    <View style={styles.harvest}>
      <Row style={{ gap: 8 }}>
        <Moon size={18} color={colors.goldText} />
        <Txt weight={700} style={styles.harvestTitle} accessibilityRole="header">{t(lang(), "harvestTitle")}</Txt>
      </Row>
      <Txt style={styles.small14}>{t(lang(), open.length ? "harvestScore" : "harvestAllDone", { done: harvest.done, total: harvest.total })}</Txt>
      {open.length > 0 && (
        <>
          <View style={{ gap: 4 }}>
            {open.slice(0, 3).map((task) => <Txt key={task.id} style={styles.small14} numberOfLines={2}>{`• ${task.title}`}</Txt>)}
            {open.length > 3 && <Txt style={styles.small14} color={colors.muted}>{t(lang(), "demoCarryMore", { count: open.length - 3 })}</Txt>}
          </View>
        </>
      )}
      {offer && (
        <>
          {ready > 0 && <Txt size="meta" color={colors.muted}>{t(lang(), "prepCardText", { count: ready })}</Txt>}
          <Button kind="secondary" label={t(lang(), "prepOpen")} onPress={onPrepare} icon={<Sunrise size={18} color={colors.indigo} />} />
        </>
      )}
    </View>
  );
}

// «هذه اللحظة»: between which prayers, how far along, the next prayer's time.
function PrayerWindowHeader({ window, now, approved, free, onQibla = null }) {
  const previous = window?.previous;
  const next = window?.next;
  const label = previous && next
    ? t(lang(), "nowBetween", { from: t(lang(), `prayer${previous.key}`), to: t(lang(), `prayer${next.key}`) })
    : previous ? t(lang(), "nowAfterIsha") : next ? t(lang(), "nowBeforeFajr") : t(lang(), "nowToday");
  const Icon = !previous || previous.key === "Isha" ? Moon : previous.key === "Maghrib" ? Sunset : Sun;
  const clock = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  return (
    <View style={styles.period}>
      <Row style={styles.periodMeta}>
        <Row style={{ gap: 6 }}>
          <Icon size={18} color={colors.muted} />
          <Txt color={colors.muted} style={styles.small}>{t(lang(), "nowMoment")}</Txt>
        </Row>
        <Row style={{ gap: 8 }}>
          {onQibla && (
            <Pressable onPress={onQibla} accessibilityRole="button" accessibilityLabel={t(lang(), "qiblaTitle")} hitSlop={6} style={styles.qibla}>
              <Compass size={16} color={colors.indigo} />
              <Txt size="meta" weight={600} color={colors.indigo}>{t(lang(), "qiblaOpen")}</Txt>
            </Pressable>
          )}
          <Num color={colors.muted} style={styles.small}>{clock}</Num>
        </Row>
      </Row>
      <Txt weight={700} style={styles.periodTitle}>{label}</Txt>
      {window && (
        <View style={styles.track}>
          <View style={[styles.trackFill, { width: `${window.progress * 100}%` }]} />
        </View>
      )}
      <Row style={styles.periodDetails}>
        <View style={{ flexShrink: 1, gap: 4 }}>
          {next ? (
            <Txt style={styles.small}>{`${t(lang(), "nowNextPrayer", { prayer: t(lang(), `prayer${next.key}`) })} `}<Num weight={700} style={styles.small}>{minutesToTime(next.minute % 1440)}</Num></Txt>
          ) : <Txt style={styles.small}>{t(lang(), window ? "nowNight" : "prayerUnavailableShort")}</Txt>}
          {free && (
            <Txt style={styles.small} color={colors.goldText}>
              {free.minutes >= 5 ? t(lang(), "nowFreeUntil", { prayer: t(lang(), `prayer${free.prayer}`), time: freeDurationText(free.minutes, lang()) }) : t(lang(), "nowFullUntil", { prayer: t(lang(), `prayer${free.prayer}`) })}
            </Txt>
          )}
        </View>
        {window && <Txt size="meta" color={colors.muted}>{t(lang(), approved ? "nowSavedTimes" : "nowLocalTimes")}</Txt>}
      </Row>
    </View>
  );
}

// The day's five prayers as dots, filled as each is marked done.
function PrayerDots({ schedule, completedIds }) {
  const prayers = schedule.filter((block) => block.kind === "prayer");
  if (!prayers.length) return null;
  const done = prayers.filter((block) => completedIds.has(block.id)).length;
  const all = done === prayers.length;
  const label = t(lang(), all ? "prayerDotsAll" : "prayerDotsLabel", { done, total: prayers.length });
  return (
    <View style={styles.dotsWrap} accessible accessibilityRole="image" accessibilityLabel={label}>
      <Row style={styles.dots}>
        {prayers.map((block) => <View key={block.id} style={[styles.dot, completedIds.has(block.id) && styles.dotDone]} />)}
      </Row>
      {all && <Txt size="meta" align="center" color={colors.muted}>{label}</Txt>}
    </View>
  );
}

// The block of this moment: the time reservoir drains as it runs.
function CurrentAction({ block, now, planDate, complete, onToggle, onRecover, onFocus }) {
  const countdown = blockCountdown(block, now, complete, planDate);
  const canFocus = Boolean(onFocus) && ["task", "fixed"].includes(block.kind) && !complete;
  return (
    <View style={styles.action}>
      <Reservoir block={block} fraction={countdown.fraction} moving={countdown.phase === "active" && !complete} done={complete} label={t(lang(), "blockTimeRemaining")} />
      <View style={styles.actionCopy}>
        <Txt size="meta" color={colors.muted}>{t(lang(), block.kind === "prayer" ? "nowPrayerTime" : "currentTask")}</Txt>
        <Row style={{ gap: 12, flexWrap: "wrap" }}>
          <Num style={styles.small}>{minutesToTime(block.start % 1440)} - {minutesToTime(block.end % 1440)}</Num>
          <Txt style={styles.small} color={colors.muted}>{t(lang(), "minutes", { value: block.duration })}</Txt>
        </Row>
        <Txt weight={700} color={complete ? colors.muted : colors.ink} style={styles.actionTitle}>{block.title}</Txt>
        {block.isMinimum && <Txt size="meta" color={colors.goldText}>{block.minimumVersion}</Txt>}
        <View style={styles.countdown}>
          {complete
            ? <Check size={40} color={colors.green} />
            : <Num weight={700} style={styles.countdownTime}>{formatCountdown(countdown.remainingSeconds)}</Num>}
          <Txt color={colors.muted} style={styles.small}>{t(lang(), complete ? "nowCompleted" : "blockTimeRemaining")}</Txt>
        </View>
        {complete ? (
          <Pressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ selected: true }} style={styles.secondary}>
            <RotateCcw size={18} color={colors.ink} />
            <Txt weight={600} style={styles.buttonText}>{t(lang(), "nowUndoCompletion")}</Txt>
          </Pressable>
        ) : (
          <View style={{ gap: 8 }}>
          {canFocus && <NowPrimary label={t(lang(), "focusNow")} icon={<Play size={19} color={colors.dawnInk} />} onPress={onFocus} />}
          <Row style={{ gap: 8 }}>
            {canFocus ? (
              <Pressable onPress={onToggle} accessibilityRole="button" style={[styles.secondary, styles.flex]}>
                <Check size={18} color={colors.ink} />
                <Txt weight={600} style={styles.buttonText}>{t(lang(), "markComplete")}</Txt>
              </Pressable>
            ) : <NowPrimary label={t(lang(), "markComplete")} icon={<Check size={18} color={colors.dawnInk} />} onPress={onToggle} style={styles.flex} />}
            {block.kind === "task" && !block.sourceHabitId && (
              <Pressable onPress={onRecover} accessibilityRole="button" accessibilityLabel={t(lang(), "couldNotDo")} style={({ pressed }) => [styles.iconButton, pressed && { opacity: 0.7 }]}>
                <RotateCcw size={19} color={colors.ink} />
              </Pressable>
            )}
          </Row>
          </View>
        )}
      </View>
    </View>
  );
}

function NextRow({ block }) {
  const { Icon, color } = taskLook(block.icon, block.kind);
  return (
    <Row style={styles.next} accessible accessibilityLabel={`${t(lang(), "nextTask")}: ${block.title}${t(lang(), "listComma")}${minutesToTime(block.start % 1440)}`}>
      <Icon size={19} color={color} />
      <View style={styles.nextCopy}>
        <Txt size="meta" color={colors.muted}>{t(lang(), "nextTask")}</Txt>
        <Txt weight={700} style={styles.nextTitle} numberOfLines={2}>{block.title}</Txt>
      </View>
      <Num color={colors.muted} style={styles.small}>{minutesToTime(block.start % 1440)}–{minutesToTime(block.end % 1440)}</Num>
    </Row>
  );
}

// «الآن»'s own primary button (the website's .now-primary): square corners
// and a pressed-down gold edge.
export function NowPrimary({ label, icon, onPress, style }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed, style]}>
      {icon}
      <Txt weight={700} color={colors.dawnInk} style={styles.buttonText}>{label}</Txt>
    </Pressable>
  );
}

const styles = styleSheet(() => ({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, padding: 24 },
  content: { paddingHorizontal: 20, paddingTop: 18 },
  small: { fontSize: 13, lineHeight: 20 },
  period: { paddingBottom: 22, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  periodMeta: { justifyContent: "space-between" },
  qibla: { minHeight: 36, flexDirection: "row-reverse", alignItems: "center", gap: 6, paddingHorizontal: 12, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline },
  periodTitle: { fontSize: 24, lineHeight: 36, marginTop: 10, marginBottom: 14 },
  track: { height: 2, backgroundColor: colors.rail, flexDirection: "row-reverse" },
  trackFill: { height: 2, backgroundColor: colors.sun },
  periodDetails: { justifyContent: "space-between", alignItems: "flex-start", marginTop: 12, gap: 16 },
  dotsWrap: { alignItems: "center", gap: 6, marginTop: 16 },
  dots: { gap: 8, justifyContent: "center" },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: colors.gold },
  dotDone: { backgroundColor: colors.gold },
  empty: { alignItems: "center", paddingVertical: 36, gap: 8, minHeight: 280, justifyContent: "center" },
  emptyTitle: { fontSize: 26, lineHeight: 42, marginTop: 8 },
  emptyBody: { fontSize: 15, lineHeight: 27 },
  planButton: { marginTop: 8, alignSelf: "stretch" },
  primary: { minHeight: 50, borderRadius: 4, backgroundColor: colors.dawnAction, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16, shadowColor: "#b47b20", shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  primaryPressed: { shadowOpacity: 0, elevation: 0, transform: [{ translateY: 1 }] },
  iconButton: { width: 48, minHeight: 48, borderRadius: 4, borderWidth: 1, borderColor: colors.hairline, alignItems: "center", justifyContent: "center" },
  secondary: { minHeight: 48, borderRadius: 4, borderWidth: 1, borderColor: colors.hairline, flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 16 },
  buttonText: { fontSize: 15, lineHeight: 24 },
  action: { flexDirection: "row-reverse", gap: 12, paddingTop: 28, paddingBottom: 30 },
  actionCopy: { flex: 1, gap: 6 },
  actionTitle: { fontSize: 22, lineHeight: 33, marginTop: 6 },
  countdown: { marginTop: 14, marginBottom: 16, gap: 6, minHeight: 82, alignItems: "flex-end" },
  countdownTime: { fontSize: 48, lineHeight: 56 },
  next: { borderTopWidth: 1, borderTopColor: colors.hairline, paddingVertical: 22, gap: 12, alignItems: "center" },
  nextCopy: { flex: 1, gap: 4 },
  nextTitle: { fontSize: 15, lineHeight: 24 },
  streak: { marginTop: 8 },
  harvest: { gap: 12, padding: 16, marginTop: 8, borderRadius: 16, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  harvestTitle: { flex: 1, fontSize: 17, lineHeight: 24 },
  small14: { fontSize: 14, lineHeight: 22 },
  footer: { paddingTop: 12, gap: 8, alignItems: "flex-end" },
  openDay: { flexDirection: "row-reverse", alignItems: "center", gap: 8, minHeight: 48 },
}));
